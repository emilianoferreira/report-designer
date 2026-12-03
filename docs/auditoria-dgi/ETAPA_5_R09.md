# Etapa 5 · Demostración operativa DGI (R-09)

**1 de diciembre de 2026 · PR #12.** Alcance de la demostración digital en navegador con datos sintéticos, Angular y ASP.NET Core sobre MySQL 8.4.13, con TLS verificado y una base aislada. Perfiles e-Factura 111 A4 y e-Ticket 101 de 80 mm. Base de comparación `36019d8249b55b98af5e7ba026d5ba7b9cf27a39`. Se usó el código de aplicación de `e6dc712` y el Formato CFE 25.2, SHA-256 `4624de44791edb7c7f687210958db3e2afe7b230f995e575588a78cc23f381c6`. [Auditoría original](AUDITORIA_DGI.md) · [Formato auditado](evidencia/formato.pdf)

## Demostración

Se dieron de alta los dos moldes desde la guía. Para cada perfil se cambiaron dos veces seguidas los valores de altura del encabezado antes de guardar. La segunda edición se confirmó en el PUT y se vio al reabrir. Se restauró el valor original, se guardó y se volvió a leer el diseño por la API. El recorrido A4 también provocó un conflicto real 409 entre dos pestañas y verificó que se conservara el borrador, que se pudiera guardar como copia y que la revisión vigente se pudiera recargar y editar.

En ambos perfiles se inyectó un HTTP 503 del dictamen. La validación local siguió disponible. Al volver a consultar la API real se comprobó la dimensión declarada de cada soporte y el estado «Pendiente de verificar» para la representación final. Para medir se entregó al renderer el molde leído por la API tras el último guardado. Se usaron los mismos escenarios sintéticos cortos y largos, la misma preparación de impresión y el mismo medidor de las etapas anteriores.

En corridas preliminares se observaron HTTP 500 durante la autenticación de solicitudes al perder una conexión TLS con MySQL en Windows/WSL. Las trazas registraron Winsock 10053 y un fin de flujo prematuro. Probar conexiones nuevas sin pool también produjo errores de lectura, por lo que se conservó la configuración habitual. En otra corrida el alta devolvió HTTP 201 y el navegador volvió al catálogo después de iniciarla con la lista aún en carga. El runner ahora espera el fin de la carga antes de pulsar «Nuevo molde». El comportamiento de un alta durante la carga y la causa de la pérdida de la conexión quedan pendientes de investigación.

La corrida del 1 de diciembre que produjo los moldes de los PDF completó ambos perfiles y terminó con código distinto de cero por un HTTP 500 en el listado de moldes durante la comprobación de sesión posterior. La siguiente completó A4 y encontró el mismo error de lectura al guardar el ticket. El arnés retiró los contenedores y sus volúmenes. [Registro inicial](evidencia/etapa-5/ejecucion.txt)

## Diagnóstico y confirmación del 2 de diciembre

Los errores aparecieron en endpoints distintos y las trazas los localizaron al leer la conexión MySQL, incluida la selección de la base al abrirla. La prueba con el pool desactivado también falló. El entorno Windows usaba la publicación automática del puerto de Docker por WSL2 en modo NAT.

En la demostración sobre Windows, el arnés abre ahora un puerto efímero en `127.0.0.1` y transporta los bytes por la entrada y salida de un proceso WSL hasta el puerto MySQL, también publicado sólo en loopback. `MySql.Data` sigue negociando TLS con MySQL, con `SslMode=VerifyCA`, la CA del contenedor y transporte seguro obligatorio en el servidor. Se mantuvieron la imagen MySQL 8.4.13 fijada por digest y la configuración habitual del pool. La aplicación y su configuración de despliegue quedan fuera del cambio. El resultado aísla la diferencia al camino de transporte ensayado. La causa interna de los cortes en el reenvío original queda sin determinar.

Dos ejecuciones del arnés MySQL con bases nuevas completaron los recorridos de ambos perfiles, los controles posteriores de sesión, la restauración del respaldo aislado y la limpieza de sus contenedores. Ambas verificaron que una CA incorrecta hiciera fallar el chequeo de disponibilidad. La segunda empezó con una compilación de Angular, la API y el provisionador, y también pasó la exportación y medición de PDF, T-API/T-VIG, las 32 mutaciones y T-DOC/T-MULTI. Todos los comandos de esa corrida terminaron con código 0. [Confirmación integral](evidencia/etapa-5/confirmacion-2026-12-02.txt)

## Reproducción

Requisitos y compilación inicial según [la suite integrada de R-08](ETAPA_4_R08.md). Ejecutar desde la raíz con Chrome y las bibliotecas Python indicadas allí. En Windows, el modo de demostración requiere también `python3` en la misma distribución WSL que ejecuta Docker.

```sh
node e2e/fiscal-profile/mysql-guided.mjs tmp/dgi-r09
node e2e/fiscal-profile/recipe-pdf.cjs tmp/dgi-r09/pdf tmp/dgi-r09
python e2e/fiscal-profile/measure-recipe-pdf.py tmp/dgi-r09/pdf
node e2e/fiscal-profile/server-contract.cjs
node e2e/fiscal-profile/seal-issuer.cjs tmp/dgi-r09
python e2e/fiscal-profile/check-seal-pdf.py tmp/dgi-r09
```

## Comparación con la auditoría

Chrome 158.0.8127.37 exportó con el tamaño CSS del papel a escala 1. Se inspeccionaron las cinco páginas rasterizadas y se registraron 192 mediciones de campo a 576 DPI en total, incluidas las repeticiones en distintas hojas. Hubo un QR por página, se conservaron los 25 artículos de cada caso largo y el vencimiento quedó en la última hoja. Las medidas coinciden con la Etapa 4. El mínimo individual fue **3,087 mm** en el grupo de 3 mm y **2,073 mm** en el de 2 mm. [Mediciones](evidencia/etapa-5/tinta.tsv)

Los cuatro PDF generados el 2 de diciembre coinciden con los archivados en todas las páginas rasterizadas a 144 DPI. Las 192 mediciones coinciden byte a byte con la tabla archivada. [Comparación de confirmación](evidencia/etapa-5/confirmacion-2026-12-02.txt)

| Rótulo completo | Auditoría, mm | Demostración, mm |
|---|---:|---:|
| RUC COMPRADOR, A4 | 2,514 | 4,454 |
| CONSUMO FINAL, 80 mm | 2,514 | 4,454 |
| e-Factura | 2,469 | 4,366 |
| e-Ticket | 2,602 | 4,366 |
| Fecha de vencimiento, ambos | 2,602 | 4,366 |

[Medición original](evidencia/tinta.log) · [A4 corto](evidencia/etapa-5/a4-corto.pdf) · [A4 largo](evidencia/etapa-5/a4-largo.pdf) · [80 mm corto](evidencia/etapa-5/ticket-80-corto.pdf) · [80 mm largo](evidencia/etapa-5/ticket-80-largo.pdf)

## Puertas de salida

| Puerta | Resultado y alcance |
|---|---|
| Contrato y vigencia | T-API y T-VIG pasaron. Cinco informes válidos, 22 incompatibles rechazados, cero filas favorables de esos informes, validación local ante fallo y respuesta A descartada después de B. |
| Representación inicial | Verificación digital aprobada para las muestras conservadas. H-01 físico pendiente para los dos soportes. |
| Omisiones | Pasaron las 32 mutaciones. Quitar sólo la leyenda o sólo la razón social en papel en blanco bloquea con QR-04 o ID-01, respectivamente. Los controles de abreviatura, equivalencia y preimpreso conservan sus estados esperados. En el A4 de 25 artículos se imprime la leyenda en ambas hojas. |
| Operación e integridad | R-08 aprobó T-MY, T-HIST, T-PAR, T-PRINT y T-FIX. La repetición integral de R-09 del 2 de diciembre confirmó edición rápida, persistencia, recuperación y sesión en ambos perfiles. |
| Uso y trazabilidad | R-06 aprobado. T-DOC verificó los localizadores del Formato 25.2. Se informó que la sesión de R-07 se realizó. El registro de resultados y la aceptación siguen pendientes. |

[Resultados de la demostración](evidencia/etapa-5/ejecucion.txt) · [Regresión integrada de R-08](ETAPA_4_R08.md) · [Resultados de R-06](ETAPA_4_R06.md)

La aprobación operativa de los soportes requiere la prueba pendiente de H-01. El responsable de impresión debe registrar modelo, controlador, DPI, escala al 100 % y mediciones físicas de cada equipo. El responsable funcional debe registrar la observación de R-07 y la ayuda recibida por tarea. La validación formal del alcance y de las limitaciones queda a cargo del responsable funcional y del revisor técnico. [Protocolo de R-07](ETAPA_3_R07.md) · [Criterio físico de H-01](CIERRE_ETAPA_1.md)
