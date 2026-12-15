# Preintegración de G7 y G8 · PR 19

El 15 de diciembre de 2026 se verificó `42f2b9bd21efa74b483f455623d8a39a42acf9b9` contra la base `08ead330c5716e3a7d21f0d1733f1ad6f2004e89`. El commit posterior solo agrega documentación. Las pruebas usaron datos sintéticos y dos clones limpios. No se ejecutó G9 ni se desplegó en producción.

## Instalación y dependencias

- Windows con Node 22.17.0 y Linux en WSL con Node 22.23.4. `npm ci --prefer-offline` instaló 973 y 977 paquetes respectivamente. El inventario de `npm ls --all --json` incluyó 831 y 832 nombres. Los árboles y el archivo de bloqueo no contienen paquetes activos de NestJS, TypeORM ni PostgreSQL.
- La restauración bloqueada, la compilación Release de la solución y ProvisionMySqlUser y la compilación Debug de la API y la herramienta pasaron. Se revisaron los seis archivos de bloqueo y `dotnet list package --include-transitive --no-restore`. Se usa MySql.Data sin Npgsql. Las referencias al motor retirado en comentarios, pruebas de exclusión y evidencias históricas no son dependencias ejecutables.
- `npm run build` y las 161 aserciones de `npm run test:dotnet` pasaron. npm informó 95 vulnerabilidades, 7 bajas, 45 moderadas, 37 altas y 6 críticas, igual que en [G8](g8-retirada-postgresql.md). No se actualizaron paquetes.

## Controles funcionales

| Control | Resultado y evidencia local |
| --- | --- |
| `test:ui` | 18 controles aprobados en `tmp/acceptance-ui`, incluida la paridad fiscal con la referencia de G7. Angular devolvió 1 con 630/631 por la superposición de borde opaco G1-01. El ejecutor global devolvió 0 al reconocer ese único fallo. |
| `test:dgi` | R-08 OK en `run-ZChCJD`, dos pasadas de PDF, medición de tinta y contrato de API, T-MY-FIX de A4 y 80 mm en MySQL 8.4.13. |
| `test:mysql` | Código 0. En `mysql-a5-59ba5d48-f965-49d7-a161-7354dde7e22e` pasaron los 18 contratos y 345 solicitudes de seguridad. PNG A4 y ticket iguales a la referencia, hashes abreviados `71254fb26b1d` y `4235f6af40cd`. A6 y Lotes Demo verificaron permisos, edición, aislamiento entre empresas, sesión revocada, CSRF, impresión y exportación. |
| `test:e2e` | 10/10 en 6,2 s en `mysql-a5-0d81b5d7-f2a9-48e6-a8a9-d9356ae5478f`. El intento anterior se interrumpió antes de informar resultados. Se repitió completo en el mismo clon. |
| `test:historical` | Código 1. Pasaron 26/28 en 43,6 s en `a4-25769327127c4add80329a8f39e8665e`. Pasaron persistencia, reapertura, visibilidad, descargas JSON y HTML z-code, sesión vencida con 401, borrador visible y ausencia de guardado indebido. Con G5 suman 29/31 casos de [R1](r1-cobertura.md). |

Las dos vistas previas siguen fallando en las comprobaciones de CSS de pantalla e impresión y la comparación del HTML. Se cotejaron nuevamente los archivos obtenidos con los de la ejecución de main `a4-719c53077df143ea87bdf194ed3d11e9`. Coinciden los SHA-256 completos de ambos formatos registrados en R1. Se conservaron las referencias y tolerancias.

## Concurrencia sin inyección

Los ejecutores de [R2](r2-concurrencia.md) se lanzaron desde `42f2b9b`. Compilan los extremos fijos `08ead33` y `620143e`. El código de la API en `backend-dotnet/src` no cambió entre `620143e` y `42f2b9b`. Los ensayos A4 de la matriz también ejecutaron directamente el candidato actual.

- `test:concurrency`, ejecución `r2-262e001b-621c-4c68-abb1-d3adef71d692`. 20/20 lotes de 20, 200 respuestas 401 y 200 respuestas 429.
- `test:concurrency:pressure`, ejecución `r2-a2ebb611-f51e-44ac-83f7-41c3dce16919`. 12/12 lotes de 40, 240 respuestas 401 y 240 respuestas 429.

Los contadores por correo e IP coincidieron. Sin HTTP 500 en 880 solicitudes. El origen de la demora de los ocho 500 de G8 sigue pendiente. No se ejecutó el perfil de inyección.

## Infraestructura aislada

- [G6](../../deployment/G6.md) pasó con `npm run test:release` en el proyecto `rdg65b7b859150d6`, subred privada 10.215.95.0/24. Se verificaron la asistencia fiscal mediante proveedor HTTPS sintético, el aislamiento de MySQL, la identidad de los servidores, el respaldo cifrado, los rechazos de restauraciones inválidas, el esquema y las 14 tablas. Se revocaron sesiones y permisos temporales, se bloquearon las cuentas operadoras y se comprobó la autorización entre empresas tras restaurar.
- Las imágenes de web y API cambiaron de `24883e1ac300` y `2b726fce9d4d` a `073fe29a4e8f` y `45630232f6d6` de `fe9e3f1`. Ambas API contienen MySql.Data y carecen de binarios Npgsql. Pasaron las verificaciones HTTPS del destino restaurado, la reversión de imágenes con MySQL y el servidor original.
- [G5](../../deployment/G5.md) pasó en `rdg5az5btb3d` con las imágenes candidatas anteriores y `--built`. Se añadieron subredes de ensayo en 10.215.96.0/24 mediante archivos Compose temporales por agotamiento de redes automáticas. Pasaron los tres controles HTTPS de R1, alta guiada, TLS de MySQL, indisponibilidad, persistencia y recreación de contenedores.

## Decisión y pendientes

Sin degradación observada frente a la línea base. Se aceptan las diferencias históricas documentadas para la integración de este PR. Continúan abiertas [G1-01, G1-02 y G1-03](g1-linea-base.md), las diferencias de vista previa de R1 y las intermitencias de G8. No se reprodujeron el fallo de alta ni la diferencia de 18 píxeles. No se modificaron controles de seguridad, pruebas ni referencias en esta verificación.

El contenedor de estudio siguió detenido. La huella del inventario ordenado de hashes de los archivos del volumen fue idéntica al inicio y al final, `b118f240b674aaec96c4f462e92b01d881d766c8f55ef08a358aa98ae7347554`. No se tocaron credenciales, moldes, datos ni configuraciones de depuración. Los artefactos completos permanecen locales por contener información de autenticación sintética.
