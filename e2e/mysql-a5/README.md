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
