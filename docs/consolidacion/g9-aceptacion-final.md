# G9 · Aceptación final de la consolidación tecnológica

15 de diciembre de 2026. Rama `codex/g9-aceptacion-final`, desde `main` en `cc67d852af812d7cbf2f71fea7cc405ebedfcc14`. Se evaluó el código integrado en clones limpios, con datos sintéticos. El PR incluye documentación y una corrección del ensayo de reversión. No se desplegó en producción.

**Dictamen de G9 · APROBADO CON OBSERVACIONES.** La consolidación tecnológica puede darse por finalizada. No se observaron regresiones nuevas respecto de la línea base. Persisten las incidencias detalladas al final. La aceptación no autoriza la integración ni el despliegue.

## Verificación de CI y reversión

Los [dos intentos sobre `b8d5003`](https://github.com/emilianoferreira/report-designer/actions/runs/49693967785) restauraron las 14 tablas y fallaron al arrancar la API de `fe9e3f1`. Al extraer el archivo Git como usuario sin privilegios, la máscara privada `0077` dejaba el script de arranque y la plantilla de Nginx en `0600`. Se reprodujo en Linux la denegación de lectura para los usuarios de las imágenes.

[La corrección `cceec79`](https://github.com/emilianoferreira/report-designer/commit/cceec7994825149b1022ee29fa54e5a2f569beeb) aplica `0022` únicamente al proceso que extrae el código versionado. Los archivos quedan en `0644` y el directorio privado conserva `0700`. La [ejecución de GitHub Actions](https://github.com/emilianoferreira/report-designer/actions/runs/49699417256) aprobó `npm run test:release`, incluidos el respaldo cifrado, la restauración, la revocación de permisos y las comprobaciones HTTPS del destino restaurado, la reversión y el origen. Se archivó `release-recovery-isolated-validation`. Las demás suites de este informe corresponden a las ejecuciones locales indicadas en cada sección.

## Alcance y continuidad

El árbol de Git del merge coincide con el del último commit del PR 19 (`85d87d5`). Frente a `42f2b9b`, la revisión de la [preintegración](preintegracion-pr19.md), solo difieren tres documentos. Las pruebas siguientes distinguen las ejecuciones de G9 de la evidencia anterior. Las [incidencias de partida](g1-linea-base.md) se mantienen visibles.

| Criterio | Evidencia de G9 |
| --- | --- |
| Instalación limpia | Node 22.17.0 en Windows y 22.23.4 en WSL. `npm ci --prefer-offline` instaló 973 y 977 paquetes respectivamente. |
| Angular y ASP.NET Core | `npm run build`, restauración bloqueada y compilación Debug y Release de la solución y ProvisionMySqlUser. Pasaron las 161 aserciones de `npm run test:dotnet`. |
| Única API y base de datos | Se revisaron los manifiestos, el bloqueo de npm, los inventarios de `npm ls --all --json` (831 y 832 nombres), los seis proyectos .NET con sus bloqueos y `dotnet list package --include-transitive --no-restore`. Sin dependencias activas de NestJS, TypeORM, PostgreSQL ni Npgsql. La API usa MySql.Data 26.10.0. |
| MySQL, seguridad y diseñador | `npm run test:mysql` terminó con 0. En `mysql-a5-f12b6751-66a4-4a24-9e82-1dc8f0824c6a` pasaron T01–T09, I01–I09, 345 solicitudes de seguridad y las dos comparaciones de renderizado. A6 verificó creación, edición, guardado y duplicación. Lotes Demo verificó permisos, aislamiento, paginación, EAN13, cantidades, cambio de lista, impresión térmica y exportación HTML. |
| Concurrencia | A4 `a4-8904e7a518314cf38eab92cfa0d51737` aprobó 45 controles, incluidos diez 401 y diez 429 entre réplicas. Los 880 intentos de la matriz ampliada sin inyección corresponden a la preintegración. No se inyectaron fallos en G9. |
| UI y paridad | `npm run test:ui` terminó con 0. En `tmp/visual` pasaron 18 controles con referencia fiscal de G7. Editores en 1366×768, 1920×1080, 2560×1440 y 853×480. Angular devolvió 1 con 630/631 por G1-01. Se mantuvo la comparación original. |
| Playwright | `npm run test:e2e` pasó 10/10 en 7,5 s en `mysql-a5-a42eb91a-70af-41b1-8b94-ad72381c821e`. |
| DGI | `npm run test:dgi` terminó con R-08 OK en `run-kyiVNu`. Dos pasadas de exportación, medición de PDF y contrato de API. T-MY-FIX pasó para A4 y ticket de 80 mm con MySQL 8.4.13. |
| Recorridos recuperados | `npm run test:historical` devolvió 1 con 26/28 en 51,3 s en `a4-ad1e532d8ed8456e9e49f6a12d28357c`. Los tres casos HTTPS de G5 elevan el resultado a 29/31. |

En A4 y ticket se comprobaron persistencia, reapertura, visibilidad del texto editado y exportaciones JSON y HTML z-code. Pasó la sesión vencida con 401, borrador visible, fila sin cambios y sin copia local indebida. En ambos formatos fallaron las dos reglas CSS de medios y la comparación de HTML de vista previa. Los SHA-256 completos de los HTML obtenidos coinciden con los de `08ead33` en `a4-719c53077df143ea87bdf194ed3d11e9`, registrados en [R1](r1-cobertura.md). No se modificaron las aserciones, referencias ni tolerancias.

## Arranque, depuración y conservación de datos

Se ensayó el [procedimiento local](../../README.md#desarrollo-local-con-el-laboratorio-de-estudio) en una copia temporal de los archivos de Git. Se sustituyeron exclusivamente el proyecto y volumen asociados a `rdg9-cc67d85`, el puerto MySQL (13379) y la subred (10.215.98.0/28). El primer intento no pudo crear la red por agotamiento de los rangos automáticos de Docker. Se asignó la subred explícita en esa copia, sin modificar la configuración compartida.

Pasaron `npm run study:setup`, la tarea previa `node scripts/study-lab.mjs build` y la comprobación de disponibilidad en el puerto 5080 al ejecutar la DLL Debug con la carpeta y el entorno del perfil de VS Code. Se ejecutó el script de `study:verify` con los diez controles aprobados, incluidos TLS, 18 claves foráneas, sesión y CSRF, persistencia SQL, errores 400/403/409, aislamiento por empresa, reinicio, recreación y revocación de sesión. Se detuvo la copia y se conservó su volumen. La prueba de pausa en el depurador corresponde a [G4](g4-desarrollo-local.md), sin repetir la interacción con VS Code en G9.

También se probó `study:up` sobre la copia ya inicializada. Angular sirvió la aplicación en el puerto 4200 y el proxy local devolvió para `/api/templates` sin sesión el mismo 401 y JSON que la API en el puerto 5080. Se detuvieron los procesos de la prueba y la copia de MySQL.

El laboratorio original permaneció detenido. La huella SHA-256 del inventario ordenado de hashes de archivos del volumen fue `b118f240b674aaec96c4f462e92b01d881d766c8f55ef08a358aa98ae7347554` antes y después. No se accedió a la aplicación con credenciales de estudio ni se modificaron sus moldes, datos, ejercicios o perfiles.

## Docker y recuperación

- [G6](../../deployment/G6.md) pasó con `npm run test:release` en WSL, proyecto `rdg640017720054d` y subred 10.215.97.0/24. Se validaron la composición productiva sin desplegarla, la asistencia fiscal por HTTPS con un proveedor sintético, el aislamiento de MySQL y el modo mantenimiento. El respaldo cifrado conservó el origen. Se comprobaron la identidad de ambos servidores, rechazos de operaciones inválidas, esquema y 14 tablas, revocación de sesiones y permisos temporales, bloqueo de operadores y acceso entre empresas en la restauración.
- El retorno a `fe9e3f1` sustituyó web y API (`ff3dcbec3067` y `5968953f4925` por `53b13ee0ce2a` y `4d8d5a5f6db5`) manteniendo MySQL como origen de datos. Se verificaron las dos API sin DLL de Npgsql y con MySql.Data, y el acceso HTTPS al destino restaurado, al destino tras la reversión y al original. Conservar esa revisión en el historial. El ensayo cubre imágenes compatibles sin cambiar el esquema.
- [G5](../../deployment/G5.md) pasó en `rdg51optnjuw` con las imágenes de G9 construidas durante G6 y `--built`. Los archivos Compose temporales solo asignaron subredes en 10.215.99.0/24. Pasaron los tres casos HTTPS de R1, autenticación, alta A4 y ticket, rechazo de conexión sin TLS y de nombre incorrecto, caída de MySQL y persistencia tras recreación. En desarrollo MySQL es un contenedor. La topología de producción requiere MySQL externo.

## Incidencias pendientes

- **G1-01** sigue fallando al comprobar la superposición de un borde opaco. **G1-02** es intermitente y continúa abierta aunque el alta pasó en esta ejecución.
- **G1-03** mantiene el seguimiento histórico de los tres recorridos. [R1](r1-cobertura.md) comprueba el texto en el lienzo visible. Las diferencias de CSS y HTML de vista previa siguen pendientes de decisión sobre el contrato visual.
- **Concurrencia**. [R2](r2-concurrencia.md) reprodujo ocho HTTP 500 al demorar la entrega del saludo de MySQL en ambas revisiones. La causa de la demora espontánea sigue sin determinarse.
- **Paridad de salida**. La diferencia intermitente de 18 píxeles de [G8](g8-retirada-postgresql.md) sigue abierta. En A5 los hashes PNG coincidieron con las referencias de A4 y ticket (`71254fb26b1d` y `4235f6af40cd`).
- **Dependencias**. npm informó 95 vulnerabilidades (7 bajas, 45 moderadas, 37 altas y 6 críticas), igual que en la preintegración. Requieren evaluación separada. No se actualizaron dependencias.

Los informes completos, respaldos y secretos sintéticos se mantienen fuera de Git. Para repetir los controles, consultar el [README](../../README.md#pruebas), la [guía de A5](../../e2e/mysql-a5/README.md) y las guías de infraestructura enlazadas arriba.
