import assert from 'node:assert/strict';

const literal=value=>value===null?'NULL':value===''?"''":`CONVERT(0x${Buffer.from(String(value),'utf8').toString('hex')} USING utf8mb4)`;

export async function seedReference(my, reference, check = assert.ok) {
    // Frozen synthetic rows from the G1 reference. Keep decimal and timestamp text intact.
    const tables=['companies','branches','contacts','currencies','invoice_types','articles','invoices','invoice_lines','invoice_taxes','report_templates'];
    await my.sql('DELETE FROM report_templates');
    for(const table of tables) {
        const rows=reference.tables[table];
        if (rows.length) {
            const columns=Object.keys(rows[0]);
            for (const key of columns) assert.match(key,/^[a-z0-9_]+$/);
            const names=columns.map(key=>'`'+key+'`');
            const values=rows.map(row=>{
                assert.deepEqual(Object.keys(row),columns);
                return '('+columns.map(key=>literal(row[key])).join(',')+')';
            });
            // A4 has already created the companies referenced by the test identities.
            const update=names.filter(key=>key!=='`id`').map(key=>key+'=VALUES('+key+')');
            await my.sql(`INSERT INTO ${table} (${names.join(',')}) VALUES ${values.join(',')}
                ON DUPLICATE KEY UPDATE ${update.join(',')}`);
        }
        check(Number(await my.sql(`SELECT COUNT(*) FROM ${table}`))===rows.length,'fixture transfer '+table);
    }
    await my.sql('DELETE FROM auth_login_limits');
}
