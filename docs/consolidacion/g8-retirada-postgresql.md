# G8 · MySQL como único motor

Rama `codex/retirada-nestjs-postgresql` a partir de [G7](g7-retirada-nestjs.md) en `88fcee5`. Ensayos del 14 y 15 de diciembre de 2026. Esta etapa termina antes de la aceptación G9.

## Alcance y reversión

- Se retiraron el proveedor de EF Core para PostgreSQL, Npgsql, sus implementaciones de consultas, comandos, salud y sesiones, el esquema y la función PL/pgSQL. La API solo admite MySQL y rechaza otra selección explícita. La validación de TLS, el constructor de facturas, las reglas de JSON, las fechas, los errores HTTP y la concurrencia se conservan.
- Se retiraron los scripts de aprovisionamiento y recuperación de PostgreSQL, su Compose, los probes comparativos y sus ejecutores. Se conservan las referencias fijas de A5, los fixtures, las capturas y los informes de [equivalencia](g2-equivalencia.md) y [trazabilidad](../../e2e/mysql-a5/historical-contracts.md). Las menciones al motor anterior en referencias de prueba, comentarios de compatibilidad y el bloqueo de importaciones son intencionales.
- `test:security` usa `test:mysql`, `test:docker` usa `test:preproduction`, `test:production` usa `test:release` y `test:dotnet` ejecuta el proyecto de impresión. La antigua suite de comparación con PostgreSQL queda en Git. Las instrucciones actuales están en [A5](../../e2e/mysql-a5/README.md), [G5](../../deployment/G5.md) y [G6](../../deployment/G6.md).
- Para revertir, recuperar la revisión compatible de la aplicación conservando MySQL y sus datos. Revertir en orden inverso los commits necesarios. No redirigir la aplicación a una base histórica. El ensayo de retorno requiere que Git conserve el objeto `fe9e3f12cb0fec09f90089c91ca68e014d02f26e`.

## Inventario y compilación

Windows con Node 22.17.0, npm 10.9.2 y SDK 10.0.403. Los ensayos funcionales usaron el código de `fe9e3f1`. Los cambios posteriores se limitan al ensayo de recuperación, el alias test:production y la documentación. Linux en WSL con Node 22.23.4 y npm 10.9.9. Instalaciones desde la raíz. Los registros completos y las bases sintéticas se conservan solo en las ubicaciones de prueba.

| Verificación | Resultado |
|---|---|
| `npm ci` | 973 paquetes en Windows, 977 en Linux. Se eliminaron 24 entradas del lock sin actualizar versiones conservadas. |
| Dependencias | Sin pg, pgpass, embedded-postgres, NestJS ni TypeORM en el lock o los árboles instalados. `npm ls --all --json` pasó en Linux (832 nombres). En Windows informó ELSPROBLEMS para nice-napi, dependencia opcional de piscina excluida en win32. Se inspeccionó también el árbol devuelto (831 nombres). No se cambió ese paquete. |
| Restauración y compilación .NET | `dotnet restore --locked-mode --force`, `dotnet build -c Release --no-restore` y `dotnet list package --include-transitive --no-restore` sobre la solución y ProvisionMySqlUser. Sin Npgsql en los seis locks ni en el inventario transitivo. Se corrigió una llamada antigua al constructor de sesiones detectada al compilar la herramienta por separado. |
| Impresión | `npm run test:dotnet` aprobó 161 aserciones. |
| Frontend | Compilación Angular aprobada. `test:ui` en tmp/g8-ui con la referencia fiscal de G7 registró 18 controles aprobados y G1-01. El ejecutor terminó con 0 y Angular con 1 (630/631). |

La instalación Linux informó 95 vulnerabilidades (7 bajas, 45 moderadas, 37 altas y 6 críticas), la misma cantidad que G7. Sin actualizaciones generales ni audit fix.

## Verificación funcional

- `npm run test:e2e` aprobó 10/10 sin reintentos. En mysql-a5-0051ea90-9d57-43d7-85e8-773af21f8394 pasaron también T01–T09, I01–I09, las 345 solicitudes de seguridad y las dos comparaciones de renderizado.
- `npm run test:mysql` terminó con 0 al ejecutarse en solitario. Informe mysql-a5-4e829d97-feee-4ba7-b9fa-b156c49bf8d8 con los 18 casos, 345 solicitudes y los hashes A4 y ticket de referencia. A4 (a4-d87fa3ee274448f9a403bc64a924d1d6) verificó 10 respuestas 401 y 10 respuestas 429 en el lote simultáneo. A6 y Lotes Demo pasaron con la API real, roles, CSRF, aislamiento por empresa, persistencia e impresión.
- `npm run test:dgi` completo terminó con R-08 OK en tmp/g8-dgi-clean/tmp/dgi-r08/run-4FbZRj. Dos pasadas de exportación y medición de PDF, T-MY-FIX con Angular, ASP.NET Core y MySQL 8.4.13 en A4 y 80 mm. G1-02 no se reprodujo.
- Docker G5 en rdg5obcg2xr6 con imágenes de `fe9e3f1`, opción --built y redes de prueba temporales en 10.215.82.0/24. Pasaron HTTP y HTTPS, autenticación, alta guiada A4 y ticket, rechazo de conexión sin TLS y nombre incorrecto, indisponibilidad, persistencia y recreación.
- `npm run test:release` pasó en dos clones limpios. El primero (rdg63785717059c8, `fe9e3f1`) reconstruía G5 para la vuelta de versión, lo que introducía Npgsql indirectamente en la imagen anterior. Se fijó como retorno la primera revisión sin esa dependencia y se agregaron controles de binarios para ambas imágenes.
- El segundo (rdg6320f702adaa5, `fdb9719`, G6_TEST_SUBNET=10.215.83.0/24) comprobó MySql.Data sin DLL de Npgsql en ambas API, imágenes distintas, asistencia fiscal HTTPS sintética y aislamiento de MySQL, identidad de origen y destino, respaldo cifrado, controles negativos, esquema y 14 tablas, revocaciones, aislamiento entre empresas y retorno HTTPS. Es un ensayo de sustitución de imágenes con código funcional compatible, sin migrar el esquema.

## Intentos fallidos y pendientes

1. En mysql-a5-cc208385-f71a-4843-919d-322162d90fa5 falló la comparación de PNG A4. HTML idéntico, una página PDF en ambos casos, 18 píxeles distintos en la fila y=255. El mismo HTML capturado 24 veces produjo el hash de referencia 71254fb26b1d en todos los casos. No se cambió la tolerancia ni la referencia.
2. En mysql-a5-44f8ba82-ab6e-4f1f-b290-7283ece81a70 falló el límite concurrente. Los registros de las dos API en a4-704eb7eac4784c2cb0987223ff4e6b58 muestran 10 respuestas 401, dos 429 y ocho 500 con TimeoutException al abrir conexiones MySQL. Había varios ensayos simultáneos. No se atribuye causalidad a la carga ni se da por corregida la intermitencia.
3. En run-ArL9HG, T-MY-FIX se detuvo al ejecutar `git rev-parse main` en el clon de una sola rama. Se creó en ese clon la referencia local al mismo `08ead33` del repositorio y se repitió la suite completa.
4. Siguen abiertas [G1-01, G1-02 y G1-03](g1-linea-base.md). La retirada del entorno PostgreSQL de G1-03 no implica que se haya corregido la visibilidad de los tres casos.

## Laboratorio

El contenedor de estudio siguió detenido con StartedAt 2026-12-14T07:27:58.910979222Z. La huella SHA-256 del listado ordenado de hashes del volumen fue `b118f240b674aaec96c4f462e92b01d881d766c8f55ef08a358aa98ae7347554` antes y después. No se tocaron las credenciales, datos, moldes, SQL de MySQL, configuraciones de VS Code, ejercicios Docker, Compose ni scripts de estudio. Sin despliegue ni inicio de G9.
