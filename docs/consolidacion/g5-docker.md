# G5 · Docker y verificación funcional

14 de diciembre de 2026. Rama `codex/infraestructura-docker-recuperacion` desde `34584bd320922f96df167ca267dcc2b347ec8aa8`. [Instrucciones](../../deployment/G5.md) y [ensayo](../../e2e/docker-g5/run.sh). Alcance exclusivo de infraestructura. G6 queda pendiente.

## Ensayo local

Docker Engine 29.1.3, Compose 2.40.3 y MySQL 8.4.13 en WSL. Compilación individual sin caché mediante `docker build --no-cache` para web, API y el target provision. Se confirmó también `docker compose --profile tools build` con otro prefijo. IDs locales abreviados de las imágenes ensayadas con `IMAGE_PREFIX=rd-g5 RELEASE_TAG=g5 bash e2e/docker-g5/run.sh --built` y salida 0.

| Imagen | ID | UID |
| --- | --- | --- |
| web | ddc7676f3fc7 | 101 |
| api-dotnet | fecd22aa71bb | 1654 |
| provision | a8cacc7181b5 | 1654 |

El proyecto `rdg5w2doaquk` arrancó sobre un volumen nuevo. El proyecto `rdg5w2doaquktls` conectó su API a la misma instancia sintética como base externa. Ambos quedaron detenidos con código 0. Se conservaron los volúmenes `rdg5w2doaquk_dev-data` y `rdg53458a_dev-data` (ensayo preliminar), y los directorios privados Linux `/root/rdg5w2DoAqUk/private` y `/root/rdg53458a`. Los logs temporales de Docker en /tmp de WSL no son persistentes.

| Comprobación | Resultado observado |
| --- | --- |
| Arranque | Tres servicios sanos por proyecto. Desarrollo en 127.0.0.1:18651 y gateway en 18652/18653. Sin puertos de host para API o MySQL. Sin dependencias de NestJS o PostgreSQL. |
| TLS | HTTPS con CA de prueba confiable y HSTS, redirección 308, POST HTTP rechazado con 426. MySQL con identidad verificada, acceso sin TLS rechazado (1045) y nombre incorrecto rechazado (2026). |
| Autenticación | Login, HttpOnly, SameSite Strict, Secure en HTTPS, 401 anónimo, 403 sin CSRF y 403 al intentar crear en la segunda empresa con rol de lectura. |
| Datos | Lectura del comprobante, dos listas Demo en desarrollo y 503 del proveedor deshabilitado en el perfil HTTPS. Creación A4, ticket 80 y etiqueta, guardado Unicode con versión 2 y 409 para versión obsoleta. |
| Angular real | Chromium en 1366×768, ruta directa, login y recorridos guiados A4 y ticket con las aserciones existentes, incluido conflicto entre pestañas. |
| Interrupción | Tras detener MySQL, live 200 y ready 503 por HTTP y HTTPS. Tras arrancar, ambas rutas 200. |
| Persistencia | La cookie original recuperó los tres ID, versiones y JSON tras reiniciar MySQL, recrear API y web por separado y recrear ambos proyectos completos. Se verificó cambio de ID del contenedor MySQL. |
| Producción | `python3 e2e/docker-g5/production.py` pasó con datos ficticios. Solo gateway, web y API, sin builds ni volumen de base, mantenimiento activo y puertos 80/443 en loopback. Sin despliegue ni conexión real. |

En el primer intento la API no confiaba en la CA pese a la comprobación positiva del cliente MySQL. La configuración final monta la CA y define `SSL_CERT_FILE` para los dos procesos .NET con VerifyFull. El primer arnés Playwright no permitía una segunda página. La repetición sobre el mismo catálogo tampoco completó la duplicación. El ensayo final usó un contexto compartido y un proyecto limpio. Sin cambios en las expectativas de los recorridos.

## Regresiones y límites

Se conservan [las tres incidencias de G1](g1-linea-base.md).

- **G1-01.** `npm run test:ui -- tmp/g5-ui-34584bd-a tmp/dgi-r08/run-xXfj77/baseline` devolvió 0 con 18/19 controles. Angular registró 630/631 en Chrome Headless 159, con el fallo conocido de superposición de la caja opaca visible. Referencia fiscal 21136e4. Evidencia local en `tmp/g5-ui-34584bd-a/resultados.json` y `angular.log`.
- **G1-02.** `npm run test:dgi` en Windows con Node 22.17.0 devolvió 1 en `tmp/dgi-r08/run-fapLjT/T-MY-FIX.log`. Pasaron los pasos previos, incluidas ambas pasadas de PDF, tinta y contrato de servidor. En `e2e/test-results/a4-cd52129799ee44a3921c065e387f90c4/api-1.log` comenzaron dos GET del catálogo antes del POST. Ambos GET terminaron con 200, el POST con 201 y otro GET con 200. Tras 5 s se observó /templates en lugar de /designer/3e6813ec-8cc7-41be-bb3c-6ef9e6bd7781. Solo se repitió `node e2e/fiscal-profile/mysql-guided.mjs`, sin cambios, sobre otra base. Pasó A4 y ticket 80 con salida 0 en `tmp/g5-T-MY-FIX-b.log` y `e2e/test-results/a4-5a81f53b24c34e099ca559689d93d2d6`. El resultado original se conserva como fallo.
- **G1-03.** Los tres fallos históricos de visibilidad en la copia restaurada siguen abiertos. Solo se validó la composición de los perfiles históricos con `config --services`. No se ensayó restauración.

El contenedor de estudio permaneció detenido con idéntico inicio registrado (2026-12-14T07:27:58.910979222Z). La huella SHA-256 del listado ordenado de hashes de todos los archivos de `report-designer-study_mysql-data` coincidió antes y después, `b118f240b674aaec96c4f462e92b01d881d766c8f55ef08a358aa98ae7347554`. No se abrió la base de estudio. Sin cambios en el Compose de estudio, ejercicios Docker, depuración, esquemas ni código funcional.
