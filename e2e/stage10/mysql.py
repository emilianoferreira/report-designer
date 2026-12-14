"""Local-only G6 rehearsal. All projects, networks and credentials are freshly generated."""
import json
import os
from pathlib import Path
import secrets
import shutil
import subprocess as sp
import tempfile
from uuid import uuid4

os.umask(0o077)
work = Path(tempfile.mkdtemp(prefix="rdg6-", dir=Path.home()))
project = "rdg6" + uuid4().hex[:12]
evidence = Path("e2e/test-results") / project
evidence.mkdir(parents=True)
print("Private workspace", work, "evidence", evidence, flush=True)
source, target = work / "source", work / "target"
database = "restorecheck_" + uuid4().hex
tool = "deployment/operations/mysql_recovery.py"
env = dict(os.environ, IMAGE_PREFIX=project, RELEASE_TAG="candidate", PUBLIC_HOST="localhost",
           PREPRODUCTION_BIND="127.0.0.1", MAINTENANCE_MODE="0")
env["G6_PORT"] = "18861"


def run(*cmd, **kwargs):
    return sp.run(cmd, check=True, text=True, stdout=sp.PIPE, **kwargs).stdout.strip()


def passed(message):
    print("PASS", message, flush=True)
    with (evidence / "checks.txt").open("a") as out:
        print(message, file=out)


def compose(side, *args, web=False, **kwargs):
    name = project + side.name
    files = ["-f", "deployment/compose.yaml"]
    if web:
        files += ["-f", "deployment/preproduction.compose.yaml", "-f", side / "external.yaml"]
        name += "web"
    else:
        files += ["-f", "deployment/development.compose.yaml"]
    offset = 0 if side == source else 2
    variables = dict(env, SECRETS_DIR=str(side), TLS_KEY_FILE=str(side / "localhost.key"),
                     TLS_CERT_FILE=str(side / "localhost.pem"), HTTPS_PORT=str(18861 + offset),
                     REDIRECT_PORT=str(18862 + offset))
    return run("docker", "compose", "--env-file", "/dev/null", "-p", name, *files, *args,
               env=variables, **kwargs)


def admin(side, sql):
    return compose(side, "exec", "-T", "mysql", "sh", "-ec",
                   'export MYSQL_PWD="$(cat /run/secrets/root_password)"; exec mysql -uroot -BN',
                   input=sql, stderr=sp.DEVNULL)


def initialize(side):
    run("python3", "deployment/init-dev.py", side)
    network = project + side.name + "_data"
    (side / "external.yaml").write_text("networks: { data: { external: true, name: " + network + " } }\n")
    compose(side, *up, "mysql")
    password = secrets.token_hex(32)
    privileges = "SELECT" if side == source else "SELECT, CREATE, INSERT, REFERENCES, DELETE"
    schema = ("designer_dev" if side == source else database).replace("_", "\\_")
    admin(side, f"CREATE USER 'operator'@'%' IDENTIFIED BY '{password}' REQUIRE SSL;\n"
                f"GRANT {privileges} ON `{schema}`.* TO 'operator'@'%';")
    (side / "operator.cnf").write_text(f"[client]\nhost=mysql\nuser=operator\npassword={password}\n")
    return dict(network=network, passfile=str(side / "operator.cnf"), caFile=str(side / "mysql-ca.pem"))


def probe(mode):
    run("node", "--dns-result-order=ipv4first", "e2e/stage10/mysql-https.mjs", mode, work,
        env=dict(env, NODE_EXTRA_CA_CERTS=str((source if mode in ("seed", "maintenance", "original")
                                             else target) / "mysql-ca.pem")))
    passed("HTTPS " + mode)


def operation(action, config, reject=None):
    file = work / "operations.json"
    file.write_text(json.dumps(config))
    command = ["python3", tool, action, file]
    assert json.loads(run(*command))["mode"] == "plan-only"
    result = sp.run([*command, "--execute"], text=True, capture_output=True)
    if reject:
        assert result.returncode and result.stderr.strip() == reject, result.stderr
        passed("rejected: " + reject)
        return
    assert result.returncode == 0, result.stderr
    return json.loads(result.stdout)


def grant_application():
    key = secrets.token_hex(32)
    grants = [line.replace("designer_dev.", database + ".").replace("'designer'", "'recovered'")
              for line in (target / "grants.sql").read_text().splitlines()
              if line.startswith("GRANT ") and "'designer'" in line]
    admin(target, f"CREATE USER 'recovered'@'%' IDENTIFIED BY '{key}' REQUIRE SSL;\n" + "\n".join(grants))
    connection = target / "ConnectionStrings__MySql"
    replacement = target / "recovered"
    replacement.write_text(f"Server=mysql;Database={database};User ID=recovered;Password={key};"
                           "SslMode=VerifyFull;SslCa=/run/secrets/mysql-ca.pem;Connection Timeout=3")
    replacement.chmod(0o444)
    replacement.replace(connection)


def images():
    return [run("docker", "inspect", "-f", "{{.Image}}", compose(target, "ps", "-q", service, web=True))
            for service in ("web", "api-dotnet")]


up = ["up", "-d", "--no-build", "--wait", "--wait-timeout", "120"]
try:
    origin = initialize(source)
    destination = initialize(target)
    compose(source, "--profile", "tools", "build")
    # Build a compatible prior revision independently of the candidate.
    revision = "54cf40202340cc18038e6215eae32bd8b973b263"
    previous_root = work / "previous"
    previous_root.mkdir()
    run("git", "-c", f"safe.directory={Path.cwd()}", "archive", "--output", work / "previous.tar", revision)
    run("tar", "-xf", work / "previous.tar", "-C", previous_root)
    build = work / "previous.json"
    build.write_text(json.dumps({"services": {
        service: {"image": f"{project}/{service}:previous", "build": {
            "context": str(previous_root), "dockerfile": f"deployment/{service}.Dockerfile",
            "labels": {"org.opencontainers.image.revision": revision}}}
        for service in ("web", "api-dotnet")}}))
    run("docker", "compose", "--env-file", "/dev/null", "-p", project, "-f", build, "build")
    compose(source, "run", "--rm", "-T", "--no-deps", "provision", input=(source / "user.json").read_text())
    compose(source, *up, web=True)
    probe("seed")
    env["MAINTENANCE_MODE"] = "1"
    compose(source, *up, "--no-deps", "gateway", web=True)
    probe("maintenance")
    vault = work / "archives"
    vault.mkdir()
    for key in ("identity", "wrong"):
        run("age-keygen", "-o", work / key, stderr=sp.DEVNULL)
    recipient = run("age-keygen", "-y", work / "identity")
    config = dict(reviewed=True, source=dict(origin, database="designer_dev"),
                  backupDirectory=str(vault), recipient=recipient, writersDrained=True)
    operation("backup", dict(config, writersDrained=False), "drain writers and freeze DDL first")
    backup = operation("backup", config)
    passed("encrypted backup and unchanged source")
    archive = Path(backup["archive"])
    manifest = Path(backup["manifestFile"])
    shutil.copyfile(manifest, evidence / "manifest.json")
    (evidence / "manifest.sha256").write_text(backup["manifestSha256"] + "  manifest.json\n")
    restore = dict(backup, reviewed=True, restore=destination, restoreDatabase=database,
                   identityFile=str(work / "identity"))
    corrupt = vault / "damaged.dump.age"
    shutil.copyfile(archive, corrupt)
    with corrupt.open("r+b") as f:
        first = f.read(1)
        f.seek(0)
        f.write(bytes([first[0] ^ 1]))
    for override, reason in [
        (dict(reviewed=False), "configuration not reviewed"),
        (dict(manifestSha256="0"*64), "manifest checksum mismatch"),
        (dict(archive=str(corrupt)), "archive checksum mismatch"),
        (dict(identityFile=str(work / "wrong")), "decryption failed"),
        (dict(restoreDatabase="designer_dev"), "protected source"),
        (dict(restoreDatabase="report_designer_study"), "invalid target"),
        (dict(restore=origin), "protected source server"),
    ]:
        operation("restore-check", {**restore, **override}, reason)
    assert not admin(target, f"SHOW DATABASES LIKE '{database}'")
    result = operation("restore-check", restore)
    assert result["sessionsRevoked"] > 0
    for field in ("schemaSha256", "tables"):
        assert result["verified"][field] == json.loads(manifest.read_text())["contents"][field]
    (evidence / "verification.json").write_text(json.dumps(result, indent=2))
    passed("schema, all 14 tables, session revocation")
    operation("restore-check", restore, "target exists")
    grant_application()
    env["MAINTENANCE_MODE"] = "0"
    compose(target, *up, web=True)
    trust = work / "browser/.pki/nssdb"
    trust.mkdir(parents=True)
    run("certutil", "-N", "--empty-password", "-d", "sql:" + str(trust))
    run("certutil", "-A", "-d", "sql:" + str(trust), "-n", "g6", "-t", "C,,",
        "-i", target / "mysql-ca.pem")
    probe("restored")
    current = images()
    env["MAINTENANCE_MODE"] = "1"
    compose(target, *up, "--no-deps", "gateway", web=True)
    env["RELEASE_TAG"] = "previous"
    compose(target, *up, "api-dotnet", "web", web=True)
    previous = images()
    assert all(a != b for a, b in zip(previous, current))
    env["MAINTENANCE_MODE"] = "0"
    compose(target, *up, "--no-deps", "gateway", web=True)
    probe("rollback")
    probe("original")
    (evidence / "images.json").write_text(json.dumps(dict(candidate=current, previous=previous), indent=2))
    passed("G6")
finally:
    for side in (target, source):
        if (side / "external.yaml").exists():
            for web in (True, False):
                compose(side, "stop", web=web)
