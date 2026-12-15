# Infraestructura

- [G5](G5.md) explica el arranque de Angular con Nginx, ASP.NET Core y MySQL, las redes, secretos y verificaciones. MySQL corre en Docker en desarrollo y es externo en el perfil productivo.
- [G6](G6.md) describe respaldo, restauración y ensayo de recuperación con MySQL.
- [Laboratorio](../docs/study-lab.md) conserva su proyecto, volumen y configuración de depuración independientes.

## Compatibilidad PostgreSQL hasta G8

[postgres-test.compose.yaml](postgres-test.compose.yaml) solo sirve al [runner aislado](../e2e/support/run-isolated.mjs). Este agrega PostgreSQL con TLS, crea credenciales temporales y ejecuta dos instancias de la misma API .NET para verificar sesiones y permisos. Nginx siempre apunta a api-dotnet.

Desde la raíz en Linux o WSL con Docker local, Compose v2, Node 22, npm ci, OpenSSL y Chromium de Playwright, usar `npm run test:security`, `npm run test:preproduction:legacy` o `npm run test:release:legacy`. Si Docker agotó sus rangos automáticos, PG_TEST_SUBNET admite los tres primeros octetos de una red /24 libre. Estos ensayos no forman parte del despliegue de MySQL.

Las [instrucciones anteriores a G7](https://github.com/emilianoferreira/report-designer/tree/08ead330c5716e3a7d21f0d1733f1ad6f2004e89/deployment) se conservan como referencia histórica de los perfiles retirados.
