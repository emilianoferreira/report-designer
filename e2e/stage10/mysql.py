"""Local-only G6 rehearsal. All projects, networks and credentials are freshly generated."""
import ipaddress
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

# Optional isolated range for hosts with exhausted Docker address pools.
pool = os.getenv("G6_TEST_SUBNET")
if pool:
    network = ipaddress.IPv4Network(pool)
    if not network.is_private or network.prefixlen != 24:
        raise ValueError("G6_TEST_SUBNET requires an unused private /24")
    ranges = network.subnets(new_prefix=28)
    for side in (source, target):
        for suffix, names in [("", ["data"]), ("web", ["front", "application"] +
                              (["advice"] if side == source else []))]:
            (work / (side.name + suffix + ".json")).write_text(json.dumps({"networks": {
                name: {"ipam": {"config": [{"subnet": str(next(ranges))}]}} for name in names}}))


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
        if side == source and (work / "stub.json").exists():
            files += ["-f", "deployment/fiscal-advice.compose.yaml", "-f", work / "stub.json"]
        name += "web"
    else:
        files += ["-f", "deployment/development.compose.yaml"]
    if pool:
        files += ["-f", work / (side.name + ("web" if web else "") + ".json")]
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


temporary = set()


def revoke():
    for side in tuple(temporary):
        admin(side, "REVOKE ALL PRIVILEGES, GRANT OPTION FROM 'operator'@'%'; "
                    "ALTER USER 'operator'@'%' ACCOUNT LOCK;")
        remaining = admin(side, "SHOW GRANTS FOR 'operator'@'%'")
        assert remaining.startswith("GRANT USAGE ON *.* TO ") and "\n" not in remaining
        assert admin(side, "SELECT account_locked FROM mysql.user WHERE user='operator' AND host='%'") == "Y"
        temporary.remove(side)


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
    temporary.add(side)
    (side / "operator.cnf").write_text(f"[client]\nhost=mysql\nuser=operator\npassword={password}\n")
    return dict(serverUuid=admin(side, "SELECT @@server_uuid"), network=network, passfile=str(side / "operator.cnf"), caFile=str(side / "mysql-ca.pem"))


def prepare_advice():
    key = source / "synthetic-key"
    key.write_text("synthetic-only")
    key.chmod(0o444)
    env.update(FISCAL_ADVICE_KEY_FILE=str(key), FISCAL_ADVICE_MODEL="test-model")
    # Trust only within the synthetic environment. No external model or data.
    (source / "advice.ext").write_text("subjectAltName=DNS:api.openai.com\nextendedKeyUsage=serverAuth\n")
    run("openssl", "req", "-newkey", "rsa:2048", "-nodes", "-subj", "/CN=api.openai.com",
        "-keyout", "advice.key", "-out", "advice.csr", cwd=source, stderr=sp.DEVNULL)
    run("openssl", "x509", "-req", "-in", "advice.csr", "-CA", "mysql-ca.pem", "-CAkey",
        "ca.key", "-CAcreateserial", "-days", "1", "-extfile", "advice.ext",
        "-out", "advice.pem", cwd=source, stderr=sp.DEVNULL)
    stub = {"image": "node:22-bookworm-slim", "command": ["node", "/stub.mjs"],
            "networks": {"advice": {"aliases": ["api.openai.com"]}},
            "volumes": [f"{source}/advice.key:/tls/key:ro", f"{source}/advice.pem:/tls/cert:ro",
                        f"{Path.cwd()}/e2e/stage10/advice-stub.mjs:/stub.mjs:ro"]}
    (work / "stub.json").write_text(json.dumps({"services": {"provider": stub}}))
    model = json.loads(compose(source, "-f", "deployment/fiscal-advice.compose.yaml",
                               "config", "--format", "json"))
    assert model["networks"]["data"]["internal"] and not model["networks"]["advice"].get("internal")
    assert set(model["services"]["mysql"]["networks"]) == {"data"}
    assert set(model["services"]["api-dotnet"]["networks"]) == {"advice", "application", "data"}
    assert not model["services"]["mysql"].get("ports")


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
    prepare_advice()
    destination = initialize(target)
    compose(source, "--profile", "tools", "build")
    # Build a compatible prior revision independently of the candidate.
    revision = "fe9e3f12cb0fec09f90089c91ca68e014d02f26e"
    previous_root = work / "previous"
    previous_root.mkdir()
    run("git", "-c", f"safe.directory={Path.cwd()}", "archive", "--output", work / "previous.tar", revision, "--",
        "deployment/web.Dockerfile", "deployment/api-dotnet.Dockerfile",
        "deployment/nginx/default.conf.template", "deployment/dotnet-entrypoint.sh",
        "backend-dotnet", "contracts", "src", "public", "package.json",
        "package-lock.json", "angular.json", "tsconfig*.json", ".dockerignore")
    # Only the Git archive needs checkout-like modes for the non-root API and Nginx users.
    run("tar", "-xf", work / "previous.tar", "-C", previous_root, umask=0o022)
    build = work / "previous.json"
    build.write_text(json.dumps({"services": {
        service: {"image": f"{project}/{service}:previous", "build": {
            "context": str(previous_root), "dockerfile": f"deployment/{service}.Dockerfile",
            "labels": {"org.opencontainers.image.revision": revision}}}
        for service in ("web", "api-dotnet")}}))
    run("docker", "compose", "--env-file", "/dev/null", "-p", project, "-f", build, "build")
    for tag in ("candidate", "previous"):
        run("docker", "run", "--rm", "--network", "none", "--entrypoint", "/bin/sh",
            f"{project}/api-dotnet:{tag}", "-ec",
            'test -f /app/MySql.Data.dll; for file in /app/Npgsql*.dll; do test ! -e "$file"; done')
        passed(f"{tag} API image contains MySql.Data and no Npgsql binaries")
    compose(source, "run", "--rm", "-T", "--no-deps", "provision", input=(source / "user.json").read_text())
    compose(source, *up, web=True)
    probe("seed")
    passed("fiscal advice via synthetic HTTPS provider and isolated MySQL network")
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
    operation("backup", dict(config, source=dict(config["source"], serverUuid=destination["serverUuid"])),
              "server identity or connection failed")
    backup = operation("backup", config)
    passed("encrypted backup and unchanged source")
    archive = Path(backup["archive"])
    manifest = Path(backup["manifestFile"])
    shutil.copyfile(manifest, evidence / "manifest.json")
    (evidence / "manifest.sha256").write_text(backup["manifestSha256"] + "  manifest.json\n")
    restore = dict(backup, reviewed=True, source={"serverUuid": origin["serverUuid"]}, restore=destination, restoreDatabase=database,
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
        (dict(source=destination), "unexpected archive source"),
        (dict(restore=dict(destination, serverUuid=origin["serverUuid"])), "server identity or connection failed"),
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
    assert result["target"]["uuid"] == destination["serverUuid"]
    assert result["source"]["uuid"] == origin["serverUuid"]
    revoke()
    passed("temporary grants revoked and operator accounts locked on both servers")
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
    try:
        revoke()
    finally:
        for side in (target, source):
            if (side / "external.yaml").exists():
                for web in (True, False):
                    compose(side, "stop", web=web)
