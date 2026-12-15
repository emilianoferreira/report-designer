# A5 — persistencia MySQL y comparación con referencias fijas

Ver la [trazabilidad de los 18 casos de NestJS](historical-contracts.md) y sus resultados individuales en el campo `historical` de cada informe.

Ejecutar desde la raíz del checkout. Requiere los prerrequisitos
A4 (Docker por WSL, Chrome, .NET 10 y dependencias Node de la raíz).

```powershell
dotnet restore backend-dotnet/src/ReportDesigner.Api --locked-mode
dotnet build backend-dotnet/src/ReportDesigner.Api --no-restore
dotnet restore backend-dotnet/tools/ProvisionMySqlUser --locked-mode
dotnet build backend-dotnet/tools/ProvisionMySqlUser --no-restore
npm run build
node e2e/mysql-a5/run.mjs
node e2e/price-labels/regression.cjs
node e2e/fiscal-profile/regression.cjs
```

Para ejecutar A4–A6 y Lotes Demo después de compilar, usar `npm run test:mysql`
con Node 22 desde 22.15.0 (verificado en 22.17.0). No compilar mientras las pruebas usan las DLL. A5 usa el
contenedor temporal A4, autenticación real y dos instancias .NET. Carga las
diez tablas sintéticas de `reference.json`, con números como texto y fechas UTC
con seis decimales. Ejecuta las 345 solicitudes de seguridad contra esas instancias.

## Controles complementarios de G7 y G8

Después de las compilaciones anteriores, ejecutar cada comando por separado desde la raíz.

| Comando | Verificación |
| --- | --- |
| `npm run test:historical` | [R1](../../docs/consolidacion/r1-cobertura.md) compara las 19 referencias originales y comprueba el estado de MySQL. Conservar el código de salida y revisar cada fallo de `e2e/test-results/a4-*/historical/results.json`. |
| `npm run test:preproduction` | [G5](../../deployment/G5.md) incluye los tres controles de navegador HTTPS restantes en Linux con Chromium y NSS. |
| `npm run test:concurrency` | [R2](../../docs/consolidacion/r2-concurrencia.md) compila las revisiones fijas `08ead33` y `620143e` desde Git y compara conexiones nuevas y reutilizadas. |
| `npm run test:concurrency:pressure` | Compara dos grupos simultáneos de 20 solicitudes. Se conservan los resultados por lote en `e2e/test-results/r2-*/results.json`. |

Los dos controles de concurrencia requieren que ambas revisiones estén disponibles localmente. No usan la API en ejecución del desarrollador. Reservar `npm run test:concurrency:fault` exclusivamente para el diagnóstico deliberado de R2. Su salida es fallida por diseño. No publicar los directorios completos de prueba porque pueden contener credenciales sintéticas.

En Windows, A5 y A6 requieren también `python3` en WSL. El reenvío automático
de localhost produjo cortes al guardar diseños (fin de flujo y Winsock 10053)
en la revisión de `6773011`. Se usa el [transporte local de R-09](../../docs/auditoria-dgi/ETAPA_5_R09.md)
que mantiene TLS entre el cliente y MySQL con verificación de CA. En Linux se usa TCP directo.
El navegador comprueba la llegada a `/templates` tras el login antes de iniciar
el recorrido para evitar dos navegaciones simultáneas. Esta comprobación ocurre
antes del alta y mantiene abierta la incidencia G1-02.

Comprueba CRUD, If-Match, clientes legacy, eliminación protegida, aislamiento,
JSON exacto (incluido 1e400), nulos, metadatos y contratos de error. Compara cinco
comprobantes y un caso con offset, microsegundos y vencimiento bisiesto contra
las respuestas históricas de `evidence/`. Renderiza A4 y ticket con la respuesta
de referencia y la respuesta HTTP actual. Compara HTML, capturas y cantidad de páginas.

La regresión de etiquetas y fiscal usa el build Angular con HTTP simulado; no se
presenta como sustituto del recorrido API real anterior. No cambia snapshots.

Resultados completos en `e2e/test-results/mysql-a5-*` y el directorio MySQL que
indica su report.json. Los backups y logs completos quedan locales; no publicar
credenciales, cookies, dumps ni certificados. `evidence/` conserva sólo resultados
sanitizados y documentos sintéticos. Limpieza limitada a los procesos y contenedor
propios, con comprobación de etiqueta. No ejecutar prune.

Ver [informe A5](../../docs/mysql-a5-report.md) y
[configuración y permisos](../../database/mysql/README.md).
