import assert from 'node:assert/strict';

// The shared checks only bind UUIDs or nullable foreign keys.
function uuid(value) {
  if (value === null) return 'NULL';
  assert.match(value, /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i);
  return "'" + value + "'";
}

export function securityStore(sql, invoice) {
  return {
    invoice,
    async query(statement, args = []) {
      const command = statement.replace(/\$(\d+)/g, (_, n) => uuid(args[n - 1]));
      const fields = /^SELECT ([a-z_,]+) FROM /.exec(statement);
      const result = await sql(command);
      if (!fields) return;
      const names = fields[1].split(',');
      const rows = result ? result.split('\n').map(line => {
        const values = line.split('\t');
        assert.equal(values.length, names.length);
        return Object.fromEntries(names.map((name, i) => [name, values[i] === 'NULL' ? null : values[i]]));
      }) : [];
      return { rows };
    },
    async snapshot(table) {
      assert.match(table, /^[a-z_]+$/);
      const names = await sql(`SELECT column_name FROM information_schema.columns
        WHERE table_schema=DATABASE() AND table_name='${table}' ORDER BY ordinal_position`);
      assert.ok(names);
      const columns = names.split('\n').map(c => `IFNULL(HEX(CAST(\`${c}\` AS BINARY)), '-')`);
      return sql(`SELECT ${columns.join(',')} FROM ${table} ORDER BY id`);
    },
    design: async id => JSON.parse(await sql(`SELECT template_json FROM report_templates WHERE id=${uuid(id)}`)),
    expire: id => sql(`UPDATE auth_sessions SET expires_at=UTC_TIMESTAMP(6)-INTERVAL 1 SECOND WHERE user_id=${uuid(id)}`),
    cleanup: ids => sql(`DELETE FROM report_templates WHERE id IN (${ids.map(uuid).join(',')})`)
  };
}
