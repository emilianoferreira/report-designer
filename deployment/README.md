# Infraestructura

- [G5](G5.md) explica el arranque de Angular con Nginx, ASP.NET Core y MySQL, las redes, secretos y verificaciones. MySQL corre en Docker en desarrollo y es externo en el perfil productivo.
- [G6](G6.md) describe respaldo, restauración y ensayo de recuperación con MySQL.
- [Laboratorio](../docs/study-lab.md) conserva su proyecto, volumen y configuración de depuración independientes.

## Ensayos

En Linux o WSL con Docker local, ejecutá desde la raíz `npm run test:preproduction` para desarrollo y HTTPS, y `npm run test:release` para respaldo, restauración y retorno a una versión compatible con MySQL. Seguí los requisitos de G5 y G6. El entorno actual no requiere un segundo motor.
