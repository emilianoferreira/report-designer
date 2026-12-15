# Ensayo de recuperación

El comando vigente es `npm run test:release`. Ver [G6](../../deployment/G6.md) para los requisitos, las comprobaciones y los límites del ensayo MySQL.

Hasta G8, `npm run test:release:legacy` usa el [entorno PostgreSQL aislado](../../deployment/README.md) con TLS, gateway, mantenimiento, respaldo y restauración. Requiere también age y age-keygen. Verificar los contratos y el editor contra la base restaurada. La incidencia G1-03 permanece documentada en la [línea base](../../docs/consolidacion/g1-linea-base.md).
