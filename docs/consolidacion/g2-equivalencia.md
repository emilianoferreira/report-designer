# G2 · Equivalencia de datos sobre una copia sintética

14 de diciembre de 2026 · Rama `codex/consolidacion-mysql-pruebas`, a partir de G1 (`ee8209a`, aplicación en `550bf52`).

**Resultado aprobado para el conjunto ensayado.** PostgreSQL 16.16 y MySQL 8.4.13 coincidieron en 14 tablas, 127 columnas, 70 filas y 739 valores, incluidos los nulos. El [informe de ejecución](g2-evidencia.json) contiene los conteos y las dos huellas SHA-256 de cada tabla.

| Datos | Filas | Cobertura |
|---|---:|---|
| Empresas, sucursales y contactos | 11 | Dos empresas, direcciones, parámetros JSON y referencias opcionales |
| Monedas, tipos y artículos | 22 | Tres monedas, cinco tipos y catorce artículos, incluido uno inactivo con precio máximo y neto nulo |
| Comprobantes, líneas e impuestos | 25 | Cinco cabeceras, quince líneas, cinco impuestos, cantidad 0.0001, cambio con cuatro decimales y redondeo negativo |
| Moldes | 5 | A4, ticket 80 mm, etiqueta, copia archivada versión 17 con origen y etiqueta de otra empresa |
| Usuarios, membresías, sesiones y límites | 7 | Usuario activo e inactivo, empresa y rol, sesión ficticia vencida y contador de intentos |

## Protección del laboratorio

El contenedor `report-designer-study-mysql-1` permaneció detenido. Antes y después del ensayo registró el mismo último arranque y la misma huella del volumen `report-designer-study_mysql-data`. Se calculó en lectura, ordenando las rutas relativas de los archivos regulares y aplicando SHA-256 al listado de sus sumas SHA-256. La huella en ambas lecturas fue `d56e26278f2abfaa3381d8e4cc1e448cae450dd1592e5afa2c63f670c603f377`.

Se preservaron los archivos del volumen sin consultar los diseños personales ni montar ese volumen en los contenedores del ensayo. Al terminar se verificó que los contenedores temporales ya no estaban. Esta comprobación acredita conservación de archivos. La apertura de moldes personales queda fuera del ensayo.

## Repetición

Desde la raíz, en Linux o WSL con Python 3.12 y Docker, ejecutar `python3 e2e/mysql-g2/run.py`. Se requieren las imágenes `postgres:16-bookworm` y `mysql:8.4.13`. El [ejecutor](https://github.com/emilianoferreira/report-designer/blob/08ead330c5716e3a7d21f0d1733f1ad6f2004e89/e2e/mysql-g2/run.py) crea dos contenedores sin red externa, con almacenamiento temporal en memoria y credenciales aleatorias. Solo opera contra los identificadores que acaba de crear. No admite conexiones a bases existentes. Imprime el informe en la salida estándar y devuelve un código de error ante cualquier divergencia.

1. Crear el origen con los cuatro scripts PostgreSQL del repositorio, los tres diseños de etapa 0 y los [casos de borde](https://github.com/emilianoferreira/report-designer/blob/08ead330c5716e3a7d21f0d1733f1ad6f2004e89/e2e/mysql-g2/edges.sql). Crear el destino con 001 y 002 de MySQL. Omitir la semilla de estudio porque el destino debe estar vacío.
2. Verificar el inventario de tablas y columnas, el modo estricto, las claves foráneas y la aplicación de las restricciones CHECK. Extraer una instantánea de lectura repetible. Transferir en una transacción respetando las dependencias y enlazando `based_on` después de insertar los moldes.
3. Representar fechas con hora en UTC con seis decimales y conservar fechas civiles. El caso del 29 de febrero a las 23:59:59.123456 en UTC−3 pasa al 1 de marzo a las 02:59:59.123456 UTC. Convertir booleanos a 0/1 y etiquetas TEXT[] a arreglos JSON ordenados. Mantener UUID, decimales y JSONB como texto sin conversión a coma flotante. Distinguir NULL de cadena vacía, arreglo vacío y nulo JSON.
4. Leer de nuevo MySQL, ordenar las filas completas y comparar valor a valor antes de calcular las huellas. Las huellas se comparan dentro del mismo ensayo porque la semilla genera UUID y fechas. Volver a leer el origen para comprobar que sigue intacto.

## Controles y límites

- Una variación de un centésimo en una copia en memoria fue detectada. Se rechazó repetir la carga sobre el destino ocupado.
- Se verificaron tres reversiones completas. Una clave duplicada, un origen de molde inexistente y un rol inválido abortaron sus respectivas transacciones. Tras cada intento se compararon las 14 tablas, incluida la versión de los moldes modificada dentro de la transacción.
- La primera comparación pasó. Una ejecución intermedia al ampliar las guardas falló antes de la transferencia por la variable inexistente `check_constraint_checks` (1193). Se sustituyó la consulta del ensayo por el indicador `ENFORCED` del catálogo de MySQL. El informe corresponde a la nueva ejecución completa desde cero.
- Esta prueba verifica datos persistidos. Los campos de autenticación son ficticios y no se trasladaron sesiones reales. La equivalencia HTTP, el renderizado y la seguridad tienen sus propios controles en [G1](g1-linea-base.md). Siguen abiertas sus tres incidencias. G2 no ensaya recuperación operativa en MySQL ni sustituye la validación de tamaños, fechas o formatos fuera de esta muestra.
