"""Logical MySQL 8.4 backup and isolated validation. No traffic or release changes."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess as sp
import sys
from datetime import datetime, timezone
from uuid import UUID, uuid4

IMAGE = "mysql:8.4.13@sha256:a81d043930e51745522bd5c430961cf8286f0a23f0a9a2a6e0108f7ea71b0902"
TABLES = set(("companies branches contacts currencies invoice_types articles invoices invoice_lines "
              "invoice_taxes report_templates auth_users auth_memberships auth_sessions auth_login_limits").split())


class Rejected(Exception):
    pass


def require(condition, reason):
    if not condition:
        raise Rejected(reason)


def private(path):
    p = Path(path)
    require(p.is_absolute() and not p.is_symlink() and p.is_file()
            and not p.stat().st_mode & 0o077, "private file required")
    return p


def sha(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def expected_uuid(endpoint):
    value = endpoint.get("serverUuid", "")
    require(isinstance(value, str) and re.fullmatch(
        "[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}", value)
        and UUID(value).int != 0, "expected server UUID required")
    return value


def client(endpoint, binary):
    cnf = private(endpoint["passfile"])
    ca = Path(endpoint["caFile"])
    require(ca.is_absolute() and ca.is_file(), "missing CA")
    network = endpoint.get("network", "bridge")
    require(re.fullmatch(r"[a-zA-Z0-9_.-]+", network) and "study" not in network.lower(),
            "protected network")
    # Each mysql/mysqldump invocation opens a separate connection. Fail the
    # handshake with a multi-row scalar subquery on any unexpected backend.
    guard = ("SET @rd_guard=(SELECT n FROM (SELECT 1 n UNION ALL SELECT 2) AS ids "
             f"WHERE @@server_uuid <> '{expected_uuid(endpoint)}')")
    return ["docker", "run", "--rm", "-i", "--read-only", "--user", str(os.getuid()), "--cap-drop=ALL",
            "--security-opt=no-new-privileges", "--network", network,
            "-v", f"{cnf}:/client.cnf:ro", "-v", f"{ca}:/ca.pem:ro",
            "--entrypoint", binary, IMAGE, "--defaults-file=/client.cnf",
            "--init-command=" + guard,
            "--protocol=TCP", "--ssl-mode=VERIFY_IDENTITY", "--ssl-ca=/ca.pem",
            "--default-character-set=utf8mb4", "--max-allowed-packet=512M"]


def sql(endpoint, query):
    return sp.check_output(client(endpoint, "mysql") + ["--connect-timeout=8", "--batch", "--skip-column-names",
                           "--execute", query], stderr=sp.DEVNULL, timeout=90).decode().strip()


def server(endpoint):
    expected = expected_uuid(endpoint)
    try:
        version, identifier = sql(endpoint, "SELECT VERSION(),@@server_uuid").split("\t")
    except sp.CalledProcessError:
        raise Rejected("server identity or connection failed") from None
    require(identifier == expected, "server identity or connection failed")
    require(version.startswith("8.4."), "MySQL 8.4 required")
    return {"version": version, "uuid": identifier}


def snapshot(endpoint, database, sink=None):
    # One consistent stream supplies both the archive and the comparison hashes.
    args = client(endpoint, "mysqldump") + [
        "--single-transaction", "--quick", "--skip-lock-tables", "--no-tablespaces",
        "--set-gtid-purged=OFF", "--skip-comments", "--skip-add-drop-table",
        "--skip-add-locks", "--skip-disable-keys", "--skip-triggers", "--hex-blob",
        "--order-by-primary", "--skip-extended-insert", "--complete-insert", database]
    schema, full = hashlib.sha256(), hashlib.sha256()
    hashes = {name: hashlib.sha256() for name in TABLES}
    counts = dict.fromkeys(TABLES, 0)
    seen = set()
    with sp.Popen(args, stdout=sp.PIPE, stderr=sp.DEVNULL) as process:
        try:
            for line in process.stdout:
                full.update(line)
                if sink:
                    sink.write(line)
                if line.startswith(b"INSERT INTO "):
                    name = line.split(b"\x60", 2)[1].decode()
                    hashes[name].update(line)
                    counts[name] += 1
                else:
                    # SHOW CREATE adds an explicit redundant charset after a round trip.
                    # The collation still fixes the charset. Never rewrite SQL or values.
                    schema.update(re.sub(
                        rb"^(  `[a-z0-9_]+` [a-z]+(?:\([0-9]+\))?) CHARACTER SET utf8mb4 COLLATE utf8mb4_",
                        rb"\1 COLLATE utf8mb4_", line))
                    if line.startswith(b"CREATE TABLE "):
                        seen.add(line.split(b"\x60", 2)[1].decode())
        finally:
            process.stdout.close()
        require(process.wait() == 0, "dump failed")
    require(seen == TABLES, "unexpected table inventory")
    return {"sqlSha256": full.hexdigest(), "schemaSha256": schema.hexdigest(),
            "tables": {k: {"rows": counts[k], "sha256": hashes[k].hexdigest()} for k in sorted(TABLES)}}


def backup(config):
    source = config["source"]
    db = source["database"]
    require(re.fullmatch("[a-zA-Z][a-zA-Z0-9_]{0,63}", db) and "study" not in db.lower(),
            "invalid or protected source")
    require(config["writersDrained"] is True, "drain writers and freeze DDL first")
    folder = Path(config["backupDirectory"])
    require(folder.is_absolute() and folder.is_dir() and not folder.is_symlink()
            and not folder.stat().st_mode & 0o077, "private backup directory required")
    recipient = config["recipient"]
    require(re.fullmatch("age1[a-z0-9]{58}", recipient), "public age recipient required")
    origin = server(source)
    inventory = sql(source, f"SELECT TABLE_NAME FROM information_schema.tables "
                    f"WHERE TABLE_SCHEMA='{db}' AND ENGINE='InnoDB'")
    require(set(inventory.splitlines()) == TABLES, "expected 14 InnoDB tables")
    archive = folder / f"{uuid4().hex}.dump.age"
    partial = Path(str(archive) + ".partial")
    manifest = Path(str(archive) + ".json")
    started = datetime.now(timezone.utc).isoformat()
    with partial.open("xb") as output, sp.Popen(
            ["age", "-r", recipient], stdin=sp.PIPE, stdout=output, stderr=sp.DEVNULL) as encoder:
        try:
            contents = snapshot(source, db, encoder.stdin)
        finally:
            encoder.stdin.close()
        require(encoder.wait() == 0, "encryption failed")
        os.fsync(output.fileno())
    require(snapshot(source, db) == contents, "source changed during backup")
    collation = sql(source, f"SELECT DEFAULT_COLLATION_NAME FROM information_schema.schemata "
                     f"WHERE SCHEMA_NAME='{db}'")
    require(re.fullmatch("utf8mb4_[a-z0-9_]+", collation), "unsupported database collation")
    metadata = dict(format=1, started=started, source={**origin, "database": db, "collation": collation}, client=IMAGE,
                    contents=contents, bytes=partial.stat().st_size, sha256=sha(partial))
    os.link(partial, archive)
    partial.unlink()
    with manifest.open("x") as f:
        json.dump(metadata, f, indent=2)
        f.flush()
        os.fsync(f.fileno())
    return {"archive": str(archive), "manifestFile": str(manifest), "manifestSha256": sha(manifest),
            "sha256": metadata["sha256"], "bytes": metadata["bytes"]}


def restore(config):
    path = private(config["manifestFile"])
    require(sha(path) == config["manifestSha256"], "manifest checksum mismatch")
    meta = json.loads(path.read_text())
    require(meta["format"] == 1 and meta["client"] == IMAGE, "unsupported format")
    require(meta["source"]["uuid"] == expected_uuid(config["source"]), "unexpected archive source")
    db = config["restoreDatabase"]
    require(db.lower() != meta["source"]["database"].lower(), "protected source")
    require(re.fullmatch("restorecheck_[0-9a-f]{32}", db), "invalid target")
    archive = private(config["archive"])
    require(archive.stat().st_size == meta["bytes"] and sha(archive) == meta["sha256"],
            "archive checksum mismatch")
    decode = ["age", "-d", "-i", str(private(config["identityFile"])), str(archive)]
    with sp.Popen(decode, stdout=sp.PIPE, stderr=sp.DEVNULL) as reader:
        digest = hashlib.file_digest(reader.stdout, "sha256").hexdigest()
        require(reader.wait() == 0 and digest == meta["contents"]["sqlSha256"], "decryption failed")
    target = config["restore"]
    instance = server(target)
    require(instance["uuid"] != meta["source"]["uuid"], "protected source server")
    require(not sql(target, f"SELECT 1 FROM information_schema.schemata WHERE schema_name='{db}'"),
            "target exists")
    # CREATE without IF NOT EXISTS also closes the check/create race. Never drop on failure.
    collation = meta["source"]["collation"]
    require(re.fullmatch("utf8mb4_[a-z0-9_]+", collation), "unsupported database collation")
    sql(target, f"CREATE DATABASE {db} CHARACTER SET utf8mb4 COLLATE {collation}")
    with sp.Popen(decode, stdout=sp.PIPE, stderr=sp.DEVNULL) as reader:
        result = sp.run(client(target, "mysql") + ["--binary-mode", "--local-infile=0", db],
                        stdin=reader.stdout, stderr=sp.DEVNULL, stdout=sp.DEVNULL)
        reader.stdout.close()
        require(result.returncode == 0 and reader.wait() == 0, "import failed; isolate target")
    before = snapshot(target, db)
    require(before["schemaSha256"] == meta["contents"]["schemaSha256"]
            and before["tables"] == meta["contents"]["tables"],
            "restored schema or data mismatch; isolate target")
    require(sql(target, f"DELETE FROM {db}.auth_sessions; SELECT COUNT(*) FROM {db}.auth_sessions") == "0",
            "session revocation failed")
    after = snapshot(target, db)
    require(after["schemaSha256"] == before["schemaSha256"] and all(
        after["tables"][t] == before["tables"][t] for t in TABLES - {"auth_sessions"}),
        "unexpected change after revocation")
    return {"database": db, "source": meta["source"], "target": instance,
            "verified": before, "sessionsRevoked": before["tables"]["auth_sessions"]["rows"],
            "automaticPromotion": False}


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser()
    parser.add_argument("operation", choices=["backup", "restore-check"])
    parser.add_argument("config")
    parser.add_argument("--execute", action="store_true")
    args = parser.parse_args()
    config = json.loads(Path(args.config).read_text())
    if not args.execute:
        print(json.dumps({"mode": "plan-only", "operation": args.operation, "automaticPromotion": False}))
        return
    require(config.get("reviewed") is True, "configuration not reviewed")
    print(json.dumps((backup if args.operation == "backup" else restore)(config)))


if __name__ == "__main__":
    try:
        main()
    except Rejected as error:
        sys.exit(str(error))
    except (OSError, ValueError, KeyError, TypeError, sp.SubprocessError):
        sys.exit("Operation failed. Check configuration and connectivity. Keep any partial target isolated.")
