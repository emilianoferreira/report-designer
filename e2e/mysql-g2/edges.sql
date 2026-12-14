-- PostgreSQL only, synthetic boundary cases alongside the five demo invoices.
INSERT INTO report_templates(id, company_id, nombre, descripcion, version, estado, tags, template_json, based_on)
SELECT '80000000-0000-4000-8000-000000000001', company_id, 'Copia 🧾', '', 17, 'archived', NULL,
       template_json || '{"extra":[9007199254740993,0.12345678901234567890,null,false]}'::jsonb, id
FROM report_templates WHERE id='90000000-0000-4000-8000-000000000001';

INSERT INTO report_templates(company_id, nombre, template_json)
SELECT 'c1000000-0000-0000-0000-000000000002', nombre, template_json
FROM report_templates WHERE id='90000000-0000-4000-8000-000000000003';

UPDATE invoices SET fecha='2024-02-29 23:59:59.123456-03', cae_fecha_vto='2024-02-29',
    comentario=E'Ñ\n\t'' 🧾  ', tipo_cambio=12345.6789, redondeo=-0.01
WHERE id='f1000000-0000-0000-0000-000000000001';
UPDATE invoice_lines SET cantidad=0.0001
WHERE invoice_id='f1000000-0000-0000-0000-000000000001' AND linea_nro=1;
INSERT INTO articles(company_id,codigo,nombre,precio,precio_neto,activo)
VALUES ('c1000000-0000-0000-0000-000000000002','G2','Límite',9999999999999.99,NULL,false);

INSERT INTO auth_users(id,email,password_salt,password_hash,active)
VALUES ('70000000-0000-4000-8000-000000000001','g2@example.test','synthetic','unusable',true),
       ('70000000-0000-4000-8000-000000000002','inactive@example.test','synthetic','disabled',false);
INSERT INTO auth_memberships
SELECT id, 'c1000000-0000-0000-0000-000000000001', 'editor' FROM auth_users;
INSERT INTO auth_memberships VALUES
('70000000-0000-4000-8000-000000000001','c1000000-0000-0000-0000-000000000002','viewer');
INSERT INTO auth_sessions
SELECT repeat('a',64),user_id,company_id,repeat('b',64),'2001-01-01 00:00:00+00'
FROM auth_memberships WHERE role='viewer';
INSERT INTO auth_login_limits VALUES (repeat('c',64),3,'2026-01-01 00:00:00.000001+00');
