"""Generate private, disposable development credentials on a Linux filesystem."""
import json
import os
from pathlib import Path
import secrets
import subprocess
import sys


def password():
    return secrets.token_hex(24)


def write(name, content, mounted=True):
    file = Path(name)
    file.write_text(content + "\n", encoding="utf8")
    # Compose uses bind mounts. Only the owning user can traverse the directory.
    file.chmod(0o444 if mounted else 0o600)


def openssl(*args):
    subprocess.run(["openssl", *args], check=True, stderr=subprocess.DEVNULL)


os.umask(0o077)
directory = Path(sys.argv[1]).resolve()
directory.mkdir(mode=0o700, exist_ok=False)
os.chdir(directory)
if directory.stat().st_mode & 0o077:
    sys.exit("Use a private Linux filesystem with POSIX permissions")

openssl("req", "-x509", "-newkey", "rsa:3072", "-nodes", "-days", "365",
        "-subj", "/CN=Designer development", "-keyout", "ca.key", "-out", "mysql-ca.pem")
Path("mysql-ca.pem").chmod(0o444)
for host in ("mysql", "localhost"):
    write(host + ".ext", f"subjectAltName=DNS:{host}\nextendedKeyUsage=serverAuth", False)
    openssl("req", "-newkey", "rsa:2048", "-nodes", "-subj", f"/CN={host}",
            "-keyout", host + ".key", "-out", host + ".csr")
    openssl("x509", "-req", "-in", host + ".csr", "-CA", "mysql-ca.pem", "-CAkey",
            "ca.key", "-CAcreateserial", "-days", "180", "-extfile", host + ".ext",
            "-out", host + ".pem")
    for extension in (".key", ".pem"):
        Path(host + extension).chmod(0o444)

write("root", password())
grants = []
for user, file in (("designer", "ConnectionStrings__MySql"), ("manager", "provision")):
    key = password()
    grants.append(f"CREATE USER '{user}'@'%' IDENTIFIED BY '{key}' REQUIRE SSL;")
    write(file, f"Server=mysql;Database=designer_dev;User ID={user};Password={key};"
          "SslMode=VerifyFull;SslCa=/run/secrets/mysql-ca.pem;Connection Timeout=3")
    if user == "designer":
        write("client.cnf", f"[client]\nhost=mysql\nuser={user}\npassword={key}\n"
              "ssl-mode=VERIFY_IDENTITY\nssl-ca=/run/secrets/mysql-ca.pem")

for table in ("companies invoices invoice_types invoice_lines invoice_taxes contacts "
              "branches currencies report_templates auth_users auth_memberships").split():
    grants.append(f"GRANT SELECT ON designer_dev.{table} TO 'designer'@'%';")
grants.extend([
    "GRANT SELECT,INSERT,DELETE ON designer_dev.auth_sessions TO 'designer'@'%';",
    "GRANT SELECT,INSERT,UPDATE ON designer_dev.auth_login_limits TO 'designer'@'%';",
    "GRANT INSERT,UPDATE,DELETE ON designer_dev.report_templates TO 'designer'@'%';",
    "GRANT SELECT ON designer_dev.companies TO 'manager'@'%';",
])
for table in ("auth_users", "auth_memberships", "auth_sessions"):
    grants.append(f"GRANT SELECT,INSERT,UPDATE,DELETE ON designer_dev.{table} TO 'manager'@'%';")
write("grants.sql", "\n".join(grants))
write("user.json", json.dumps({
    "email": "editor@example.test", "password": password(),
    "companies": [
        {"id": "c1000000-0000-0000-0000-000000000001", "role": "editor"},
        {"id": "c1000000-0000-0000-0000-000000000002", "role": "viewer"},
    ],
}), False)
