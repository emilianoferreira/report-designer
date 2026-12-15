# G7 · Retirada de NestJS y TypeORM

14 de diciembre de 2026. Rama `codex/retirada-nestjs-postgresql` desde `main` en `08ead330c5716e3a7d21f0d1733f1ad6f2004e89`. Los ensayos de Docker y el clon de compatibilidad usaron `3db00bf`. Los cambios posteriores son documentales, incluidos el título y las descripciones de OpenAPI. Se compararon ambos JSON con la base excluyendo esos metadatos.

## Decisión de retirada

Antes de borrar los 30 archivos de server, se compararon las pruebas originales con `e17c8fe` mediante Git. No había diferencias en server/test. La [matriz de G3](../../e2e/mysql-a5/historical-contracts.md) conserva los enlaces a esa revisión. Cada uno de T01–T09 e I01–I09 figura como `passed` en ambos report.json bajo e2e/test-results.

| npm run test:mysql | Informe A5 | Seguridad | A6 y Lotes Demo |
|---|---|---|---|
| Antes de eliminar server | mysql-a5-b01df479-ccab-4057-aec9-70e781c0226e | 345 solicitudes | Pasaron |
| Después de eliminar server y reinstalar | mysql-a5-5609b872-d05b-48b7-b000-89d3cc284378 | 345 solicitudes | Pasaron |

Se revisaron scripts, imports, resolución indirecta de módulos, perfiles de Angular, proxy, Compose, Dockerfiles, Nginx, pruebas, recuperación y workflows. Desaparecieron la instalación secundaria, el selector de backend, el proxy alternativo y el cambio entre tecnologías. Las menciones históricas y la prohibición de importar esos módulos en [mysql-only.cjs](../../e2e/support/mysql-only.cjs) son intencionales. La recuperación de la versión anterior extrae únicamente las entradas de compilación web y .NET de `54cf402`.

Hasta G8 siguen disponibles PostgreSQL, SQL, Npgsql y el [perfil de pruebas aisladas](https://github.com/emilianoferreira/report-designer/blob/88fcee58d30921dbfb9da995b24a6fc65e48c164/deployment/postgres-test.compose.yaml). Las pruebas que requerían dos servidores usan dos procesos .NET. Se trasladaron a desarrollo las versiones fijadas de embedded-postgres, pg y pgpass. El lock raíz incorpora 24 entradas sin quitar ni cambiar versiones previas. No contiene NestJS, TypeORM, Jest ni Supertest como paquetes.

## Verificación local con datos sintéticos

- Windows, Node 22.17.0, npm 10.9.2 y SDK 10.0.403. `npm ci --no-audit --no-fund` instaló 990 paquetes. Compilaciones bloqueadas de API y ProvisionMySqlUser sin errores ni advertencias. Angular compiló. Ver [preparación](../../e2e/mysql-a5/README.md).
- `npm run test:e2e` aprobó 10/10 sin reintentos. Login de Angular, cookies y CSRF reales, alta, apertura, herramientas, vista previa, guardado y recarga, facturas y CRUD. Informe mysql-a5-9de0c9b6-23fa-4212-a341-326078f90e2f.
- `npm run test:dgi` terminó con R-08 OK en tmp/dgi-r08/run-9g88tG, incluidas las dos pasadas de PDF y T-MY-FIX (A4 y 80 mm con MySQL 8.4.13).
- `npm run test:ui -- tmp/g7-ui-first tmp/dgi-r08/run-9g88tG/baseline` registró 18 controles aprobados de 19 en resultados.json, incluidos etiquetas, impresión por lotes, reportes y paridad fiscal. El ejecutor reconoce G1-01 y termina con 0. La prueba Angular subyacente terminó con 1.
- `node e2e/price-labels/concurrency-api.mjs` aprobó concurrencia y seguridad con PostgreSQL temporal.
- A1 rechazó inicialmente la rama de G7 antes de ejecutar casos. Se mantuvo el control de rama y se usó un clon aislado de la misma revisión con main local y la rama local codex/mysql-migration. Pasaron [A1](../../e2e/mysql-a1/README.md) con renderizado y PDF en ambas instancias y [A2](../../e2e/mysql-a2/README.md) con 17 comparaciones. Informes mysql-a1-c1716b0f-24df-4759-b981-1d7269acccce y mysql-a2-47f2df8a-d89e-4852-9210-5cf4a7a2a9d5.

## Docker y recuperación

Linux en WSL, clon limpio, Node 22.23.4 y npm 10.9.9. `npm ci` instaló 994 paquetes y comunicó 95 vulnerabilidades (7 bajas, 45 moderadas, 37 altas y 6 críticas). Sin actualización general ni audit fix. Ante el agotamiento de rangos automáticos de Docker se reservaron subredes de prueba distintas, sin purgar redes ni volúmenes.

| Ensayo | Resultado |
|---|---|
| G6, `G6_TEST_SUBNET=10.215.74.0/24 npm run test:release` | PASS G6, rdg6ecf0e3c2f8ed. Composición productiva sin conexión, HTTPS, asistencia fiscal con proveedor sintético, aislamiento de MySQL, mantenimiento, respaldo cifrado, rechazo de servidores y archivos incorrectos, esquema y 14 tablas, sesiones invalidadas, permisos temporales revocados, acceso entre empresas, retorno de versión y origen intacto. |
| G5, `bash e2e/docker-g5/run.sh --built` con imágenes candidate de G6 | PASS G5, rdg5jkfesvhh. Se añadió solo la asignación de redes mediante archivos Compose temporales en 10.215.76.0/24. HTTP y HTTPS, autenticación, A4 y ticket, rechazo de conexión sin TLS y nombre incorrecto, caída y recuperación de MySQL, persistencia y recreación. |
| `PG_TEST_SUBNET=10.215.75 npm run test:release:legacy` | stage10-9aa7395e30f8466f. Pasaron 345 solicitudes y la restauración PostgreSQL. Playwright terminó con 1, 28/31 por G1-03. El ejecutor se detuvo en ese punto. |

## Pendientes y límites

Se mantienen las [tres incidencias de G1](g1-linea-base.md). G1-01 volvió a fallar en la superposición del borde opaco (630/631). G1-02 no se reprodujo en esta ejecución y sigue abierta por intermitencia del alta. G1-03 repitió exactamente los tres fallos de visibilidad de texto en A4, ticket de 80 mm y borrador con sesión vencida. Sin cambios en esos casos, snapshots, tiempos de espera ni interfaz.

El contenedor de estudio permaneció detenido con el mismo StartedAt. La huella SHA-256 del listado ordenado de hashes del volumen antes y después fue `b118f240b674aaec96c4f462e92b01d881d766c8f55ef08a358aa98ae7347554`. Sin cambios en .vscode, scripts de estudio, Compose de estudio ni database. Se conservaron credenciales, moldes y ejercicios. Las evidencias completas quedan locales. No hubo despliegue, integración ni inicio de G8.
