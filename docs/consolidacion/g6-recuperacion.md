# G6 · Evidencia de respaldo y recuperación MySQL

14 de diciembre de 2026. Rama `codex/infraestructura-docker-recuperacion`, continuación de G5 en `54cf40202340cc18038e6215eae32bd8b973b263`. [Procedimiento](../../deployment/G6.md).

## Resultado local

Se ejecutaron los tres pasos de `test:release` por separado en Linux/WSL. Pasaron el [control de revisión y modo plan](../../e2e/stage10/check-mysql-plan.mjs), la [composición de producción sin arranque](../../e2e/docker-g5/production.py) y el [ensayo completo](../../e2e/stage10/mysql.py), con salida 0. La ficha pendiente devuelve 2 como corresponde. Se usaron Python 3.12.3, age 1.1.1, MySQL 8.4.13, Chromium y Node 18.19.1 para los scripts de WSL. Angular se compiló en su imagen Node 22. El workflow remoto con Node 22 no se ejecutó.

El directorio local `e2e/test-results/rdg6c8ea9bda7999/` contiene checks.txt, manifest.json, manifest.sha256, verification.json e images.json. Archivos privados en WSL bajo `/root/rdg6-4id9k1f4`. El cifrado, la identidad y las credenciales no se subieron al repositorio. Los proyectos de ensayo terminaron detenidos, con sus volúmenes y archivos conservados.

| Control | Observación |
| --- | --- |
| Origen | Dos empresas, un artículo, una factura con línea e impuesto, un usuario con dos membresías, una sesión y tres moldes de versión 2 con Unicode. Dos servidores independientes, redes y certificados propios. |
| Mantenimiento | POST devolvió 503 con Retry-After de 30 segundos. Lecturas HTTPS disponibles. El respaldo sin confirmación de drenaje fue rechazado. |
| Respaldo | age por tubería, 41 235 bytes cifrados. Dos volcados del origen coincidieron. El hash del SQL descifrado se verificó antes de crear el destino. |
| Validación negativa | Se rechazaron configuración sin revisar, hash de manifiesto falso, cambio de un byte del cifrado, clave incorrecta, nombre del origen, nombre fuera del prefijo, servidor de origen y base ya existente. El ensayo del nombre de estudio usó solo la cadena de texto contra la configuración sintética. |
| Restauración | Nueva base `restorecheck_87c61706f16649968ddfb0ead15a6f35`. Coincidieron el esquema normalizado, los recuentos y los hashes de filas de las 14 tablas (19 filas). Se revocó una sesión. Quedaron cero y se verificaron de nuevo el esquema y las otras 13 tablas. |
| HTTPS en la copia | Permisos por tabla para otra cuenta de aplicación. Cookie anterior rechazada con 401. Login nuevo, factura, A4, ticket y etiqueta recuperados. Chromium validó TLS, cookie Secure/HttpOnly/Strict y apertura del editor. |
| Retorno | Se duplicó un molde después de recuperar. En mantenimiento se sustituyeron web y API candidatas (b09c83476d6f, 36c7d842362e) por las reconstruidas de G5 (d14dc356595c, 390d85194637). La sesión nueva, los originales y el duplicado siguieron disponibles. La sesión de origen seguía funcionando allí y el duplicado devolvió 404 en origen. Ambas versiones comparten código funcional y esquema. |

### Huellas SHA-256

- Cifrado `0edad034659d0d4324a758548c85fad16f587497bfc4741e41307d830b454ebe`
- Manifiesto `8a10b236884bf09844e38ba9a48923eaf731b2afd1d26d5f88ef1f47079f832b`
- Esquema `abc4a37aa53703fda8f78c192c238476666243b22854890ba48e5849ac21a739`
- Volumen de estudio antes y después `b118f240b674aaec96c4f462e92b01d881d766c8f55ef08a358aa98ae7347554`. Se comparó el listado ordenado de hashes de archivos. El contenedor permaneció detenido con el mismo inicio registrado, 2026-12-14T07:27:58.910979222Z.

## Incidencias y alcance

El primer ensayo falló por una opción de timeout exclusiva de mysql que se pasó a mysqldump. Se separaron los argumentos. En el diagnóstico las filas coincidieron, pero SHOW CREATE explicitó CHARACTER SET utf8mb4 en columnas que ya tenían COLLATE utf8mb4_*. Otro ensayo conservaba una comparación del hash bruto del SQL regenerado y falló. La comparación final normaliza únicamente esa redundancia en las definiciones de columna. Conserva el hash bruto para comprobar el archivo original y verifica todas las filas sin normalización. Se repitió el ensayo completo en proyectos nuevos.

No se usó producción, no hubo promoción, copia externa real ni medición de RPO/RTO de un proveedor. Se preservaron los ensayos PostgreSQL y NestJS. [G1-01, G1-02 y G1-03](g1-linea-base.md) permanecen abiertas. El recorrido de recuperación no sustituye la suite visual, DGI ni las pruebas históricas de visibilidad sobre PostgreSQL. G7 no iniciado.
