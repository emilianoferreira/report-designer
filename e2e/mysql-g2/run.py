"""G2: isolated synthetic PostgreSQL -> MySQL rehearsal. Python 3, Docker. Run at repo root."""
import hashlib
import json
import os
from pathlib import Path
import secrets
import subprocess
import time
from contextlib import ExitStack

TABLES = """companies currencies branches contacts invoice_types articles invoices
invoice_lines invoice_taxes report_templates auth_users auth_memberships
auth_sessions auth_login_limits""".split()


def run(*args, sql="", env=None):
    p = subprocess.run(["docker", *args], input=sql, text=True, encoding="utf8",
                       capture_output=True, env=env, timeout=120)
    if p.returncode:
        raise RuntimeError(p.stderr.strip())
    return p.stdout.splitlines()


def start(stack, image, path, prefix):
    password = prefix + "_PASSWORD"
    cid, = run("run", "--rm", "-d", "--network=none", "--tmpfs", path,
               "-e", password, "-e", ("POSTGRES_DB=g2" if prefix == "POSTGRES" else "MYSQL_DATABASE=g2"),
               image, env={**os.environ, password: secrets.token_hex(24)})
    stack.callback(run, "stop", cid)
    return cid


def wait(query):
    for _ in range(100):
        try:
            if query("SELECT 1;") == ["1"]:
                return
        except RuntimeError:
            pass
        time.sleep(1)
    raise TimeoutError("Database startup failed")


def fixtures():
    for i, name in enumerate(["report-a4", "report-ticket-80", "price-label"], 1):
        f = json.loads(Path(f"e2e/stage0/fixtures/{name}.json").read_text(encoding="utf8"))
        body = json.dumps(f["template_json"], ensure_ascii=False)
        yield f"""INSERT INTO report_templates
        (id,company_id,nombre,descripcion,template_json,version,tags,estado,autor)
        VALUES ('90000000-0000-4000-8000-00000000000{i}','{f["company_id"]}',
        $g2${f["nombre"]}$g2$, $g2${f["descripcion"]}$g2$, $g2${body}$g2$,
        {i}, ARRAY['ñ','a,b','"','🧾','ñ'], 'published','G2');"""
    yield Path("e2e/mysql-g2/edges.sql").read_text(encoding="utf8")


def columns(query, schema):
    result = {}
    for line in query(f"""SELECT table_name,column_name,data_type FROM information_schema.columns
            WHERE table_schema='{schema}' AND table_name IN (
                SELECT table_name FROM information_schema.tables
                WHERE table_schema='{schema}' AND table_type='BASE TABLE'
            ) ORDER BY table_name,ordinal_position;"""):
        table, col, kind = line.split("\t")
        result.setdefault(table, {})[col] = kind
    if set(result) != set(TABLES):
        raise ValueError(f"Unexpected inventory: {set(result) ^ set(TABLES)}")
    return result


def projection(col, kind):
    if kind == "timestamp with time zone":
        return f"""to_char({col} AT TIME ZONE 'UTC','YYYY-MM-DD HH24:MI:SS.US')"""
    if kind == "boolean":
        return f"{col}::int::text"
    if kind == "ARRAY":
        return f"to_json({col})::text"
    return f"{col}::text"


def extract(pg, schema):
    # Encode the entire array to keep embedded newlines and Unicode separators intact.
    queries = []
    for table in TABLES:
        expr = ",".join(projection(c, k) for c, k in schema[table].items())
        queries.append(f"""SELECT '{table}',encode(convert_to(json_build_array({expr})::text,
                            'UTF8'),'hex') FROM {table};""")
    rows = {t: [] for t in TABLES}
    for line in pg("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;\n" +
                   "\n".join(queries) + "\nCOMMIT;"):
        table, data = line.split("\t")
        rows[table].append(json.loads(bytes.fromhex(data)))
    for table, values in rows.items():
        if not values:
            raise ValueError(f"Missing fixture: {table}")
        values.sort(key=json.dumps)
    return rows


def literal(v):
    return "NULL" if v is None else f"CONVERT(X'{v.encode().hex()}' USING utf8mb4)"


def transfer(mysql, schema, rows):
    # Only a fresh destination. Link parents after all templates exist.
    if any(int(n) for n in mysql("\n".join(f"SELECT COUNT(*) FROM {t};" for t in TABLES))):
        raise ValueError("Nonempty destination")
    sql = ["START TRANSACTION;"]
    links = []
    for table in TABLES:
        cols = list(schema[table])
        names = ",".join(f"`{c}`" for c in cols)
        for row in rows[table]:
            fields = dict(zip(cols, row, strict=True))
            if fields.get("based_on"):
                links.append(f"""UPDATE report_templates SET based_on={literal(fields['based_on'])}
                                 WHERE id={literal(fields['id'])};""")
                fields["based_on"] = None
            values = ",".join(map(literal, fields.values()))
            sql.append(f"INSERT INTO {table} ({names}) VALUES ({values});")
    mysql("\n".join(sql + links + ["COMMIT;"]))


def readback(mysql, schema):
    queries = []
    for table in TABLES:
        expr = ",".join(f"IFNULL(HEX(CAST(`{c}` AS BINARY)), '-')" for c in schema[table])
        queries.append(f"SELECT '{table}',{expr} FROM {table};")
    rows = {t: [] for t in TABLES}
    for line in mysql("\n".join(queries)):
        table, *values = line.split("\t")
        rows[table].append([None if v == "-" else bytes.fromhex(v).decode() for v in values])
    for values in rows.values():
        values.sort(key=json.dumps)
    return rows


def compare(a, b):
    for table in TABLES:
        if a[table] != b[table]:
            raise ValueError(f"Difference in {table}")


def digest(rows):
    return hashlib.sha256(json.dumps(rows, separators=(",", ":")).encode()).hexdigest()

def main(stack):
    source = start(stack, "postgres:16-bookworm", "/var/lib/postgresql/data", "POSTGRES")
    target = start(stack, "mysql:8.4.13", "/var/lib/mysql", "MYSQL_ROOT")

    def pg(sql):
        return run("exec", "-i", source, "sh", "-c",
                   'PGPASSWORD="$POSTGRES_PASSWORD" psql -h 127.0.0.1 -U postgres '
                   '-XqAt -F "$(printf \'\\t\')" -v ON_ERROR_STOP=1 g2',
                   sql="SET TIME ZONE 'UTC';\n" + sql)

    def mysql(sql):
        return run("exec", "-i", target, "sh", "-c",
                   'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -h 127.0.0.1 -uroot '
                   '--default-character-set=utf8mb4 -BNr g2',
                   sql="SET time_zone='+00:00';\n" + sql)

    wait(pg)
    wait(mysql)
    for file in ["001-schema", "002-seed", "003-view-invoice-data", "004-auth"]:
        pg(Path(f"database/{file}.sql").read_text(encoding="utf8"))
    pg("\n".join(fixtures()))
    for file in ["001-schema", "002-json-precision"]:
        mysql(Path(f"database/mysql/{file}.sql").read_text(encoding="utf8"))
    schema = columns(pg, "public")
    dest = columns(mysql, "g2")
    for table in TABLES:
        if schema[table].keys() != dest[table].keys():
            raise ValueError(f"Different columns in {table}")
    rows = extract(pg, schema)
    if pg("""SELECT
        (SELECT count(*) FROM report_templates),
        (SELECT count(*) FROM report_templates WHERE based_on IS NOT NULL AND version=17
            AND template_json->'extra'->>0='9007199254740993'),
        (SELECT count(*) FROM invoices),
        (SELECT count(*) FROM invoices WHERE fecha='2024-03-01 02:59:59.123456+00'),
        (SELECT count(*) FROM invoice_lines WHERE cantidad=0.0001),
        (SELECT count(*) FROM articles WHERE precio=9999999999999.99 AND NOT activo);""") != [
            "5\t1\t5\t1\t1\t1"]:
        raise ValueError("Incomplete synthetic dataset")
    if mysql("SELECT @@foreign_key_checks, (SELECT COUNT(*)>0 AND MIN(enforced='YES') "
             "FROM information_schema.table_constraints WHERE table_schema=DATABASE() "
             "AND constraint_type='CHECK'), "
             "@@sql_mode LIKE '%STRICT%';") != ["1\t1\t1"]:
        raise ValueError("MySQL integrity checks required")
    transfer(mysql, schema, rows)
    copied = readback(mysql, schema)
    compare(rows, copied)
    # A one-cent difference must fail comparison even with identical row counts.
    altered = [row.copy() for row in copied["articles"]]
    price = list(schema["articles"]).index("precio")
    next(row for row in altered if row[price] == "9999999999999.99")[price] = "9999999999999.98"
    try:
        compare(rows, {**copied, "articles": altered})
    except ValueError as exc:
        if str(exc) != "Difference in articles":
            raise
    else:
        raise AssertionError("Missed price difference")
    try:
        transfer(mysql, schema, rows)
    except ValueError as exc:
        if str(exc) != "Nonempty destination":
            raise
    else:
        raise AssertionError("Accepted occupied destination")
    for statement, code in [
        ("INSERT INTO articles SELECT * FROM articles LIMIT 1", "1062"),
        ("UPDATE report_templates SET based_on='00000000-0000-0000-0000-000000000000'", "1452"),
        ("UPDATE auth_memberships SET role='invalid'", "3819"),
    ]:
        try:
            mysql(f"START TRANSACTION; UPDATE report_templates SET version=99; {statement}; COMMIT;")
        except RuntimeError as exc:
            if f"ERROR {code}" not in str(exc):
                raise
        else:
            raise AssertionError("Constraint failed")
        compare(rows, readback(mysql, schema))
    compare(rows, extract(pg, schema))
    print(json.dumps({
        "postgres": pg("SHOW server_version;")[0], "mysql": mysql("SELECT VERSION();")[0],
        "sourceUnchanged": True, "occupiedRejected": True, "rollbackChecks": 3,
        "oneCentDifferenceDetected": True,
        "tables": {t: {"rows": len(rows[t]), "columns": len(schema[t]),
                       "postgresSha256": digest(rows[t]), "mysqlSha256": digest(copied[t])}
                   for t in TABLES}
    }, indent=2))


if __name__ == "__main__":
    with ExitStack() as resources:
        main(resources)
