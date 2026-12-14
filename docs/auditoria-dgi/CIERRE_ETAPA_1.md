# Cierre de la Etapa 1 de remediación DGI

**30 de noviembre de 2026 · PR #12 · `codex/dgi-normative-design`.** La base de comparación funcional es `36019d8`. El commit `76ed8ff` añadió la auditoría y sus evidencias. El cierre comprende las recetas nuevas de e-Factura 111 A4 y e-Ticket 101 de 80 mm y la consulta de dictamen estructural desde el diseñador. [Plan aprobado](PLAN_REMEDIACION_DGI.md) · [Auditoría original](AUDITORIA_DGI.md) · [Matriz](MATRIZ_NORMATIVA_DGI.md) · [Pruebas originales](RESULTADOS_PRUEBAS_DGI.md)

| Hallazgo | Estado de salida | Evidencia |
|---|---|---|
| H-01 / R-01 | **Corregido en los PDF ensayados.** Queda abierta la verificación en ambas impresoras. | [191 mediciones por campo y página](evidencia/etapa-1/medicion.tsv) |
| H-02 / R-02 | **Cerrado.** El panel admitió cinco informes del contrato vigente. Cada uno de los 23 cuerpos inválidos produjo cero filas. | [Resultados de contrato y vigencia](evidencia/etapa-1/contrato.txt) |

## H-01 · Caracteres y geometría

Las dos recetas asignan 17 pt y cajas de 8 mm de alto a la identificación, al contenido sujeto a 3 mm del recuadro del receptor y a la leyenda y fecha de vencimiento. Se dio espacio a las filas contiguas y se ensanchó el marco de vencimiento en el rollo. Se eligió el tamaño midiendo también las minúsculas, que pueden ser considerablemente más bajas que la letra capital del mismo renglón.

Para el requisito general se midieron nombres, domicilios, descripciones, rótulos, moneda, importes y datos del pie. En una prueba de ajuste, las minúsculas de la razón social a 10 pt medían desde 1,852 mm. Los textos generales afectados usan 11,5 pt, incluido el detalle generado que hereda la fuente de página de cada receta nueva. Los campos numéricos que ya alcanzaban 2 mm conservaron su tamaño. Los estilos se asignan mediante copias locales al crear los dos moldes. Los moldes guardados mantienen su configuración. [Receta A4](../../src/app/features/template-designer/data/e-factura-a4.ts) · [Receta 80 mm](../../src/app/features/template-designer/data/e-ticket-80.ts)

| Tinta del rótulo completo, mm | Auditoría | Etapa 1 |
|---|---:|---:|
| RUC COMPRADOR, A4 | 2,514 | 4,454 |
| CONSUMO FINAL, 80 mm | 2,514 | 4,454 |
| e-Factura | 2,469 | 4,366 |
| e-Ticket | 2,602 | 4,366 |
| Fecha de vencimiento, ambos | 2,602 | 4,366 |

**Medición.** Se usaron el renderer, la preparación y el paginador de impresión de la aplicación. Chromium 158.0.8127.37 en Windows exportó a escala 1, con el tamaño CSS del documento. Los PDF incorporan subconjuntos de Arial. La fuente Arial regular del equipo era versión 7.07. Se localizaron los caracteres en el PDF con pdfplumber 0.11.9 y se rasterizaron sus páginas a 576 DPI con PDFium (pypdfium2 5.13.0 y Pillow 13.0.0). Se contaron los píxeles de gris inferior a 128. Cada píxel equivale a 0,0441 mm. Al repetir el método sobre los dos PDF originales se reprodujeron los seis valores de la tabla. [Medición original](evidencia/tinta.log) · [Mediciones nuevas](evidencia/etapa-1/medicion.tsv)

Además de la altura de tinta del texto completo, se midió cada letra y dígito de los campos de control. El menor carácter observado en los campos sujetos a 3 mm midió **3,087 mm**. En la muestra sujeta a 2 mm, el mínimo fue **2,073 mm**. El TSV distingue esas dos medidas. Para un texto que ocupa varios renglones, sólo su última columna se usa para contrastar la altura mínima del carácter. [Medidor reproducible](../../e2e/fiscal-profile/measure-recipe-pdf.py)

| Prueba | A4 | 80 mm |
|---|---|---|
| Venta al contado, un artículo, serie A, número 16 | [1 hoja](evidencia/etapa-1/a4-corto.pdf) | [1 página continua](evidencia/etapa-1/ticket-80-corto.pdf) |
| Venta a crédito, 25 artículos, serie ABC, número 9876543, descripción y domicilios largos | [2 hojas, receptor identificado](evidencia/etapa-1/a4-largo.pdf) | [1 página continua, CI y país visibles](evidencia/etapa-1/ticket-80-largo.pdf) |

En las cinco páginas se cotejaron los textos extraídos con las cajas del documento preparado y se revisó la imagen rasterizada. Los 25 artículos se conservaron en cada salida larga. Los cuatro casos mantuvieron la cantidad de páginas de la auditoría, mostraron un QR por página y el vencimiento en la última. Ninguno presentó nuevos recortes o superposiciones en las muestras. La política de impresión permitió los cuatro escenarios. La omisión ya registrada como H-03 en la hoja de continuación sigue documentada en la auditoría. [Generador y aserciones](../../e2e/fiscal-profile/recipe-pdf.cjs) · [Paginación original](evidencia/multipagina.log)

**Pendiente físico.** Imprimir los PDF en A4 y en una térmica de 80 mm a tamaño real (100 %, sin ajuste de página). Registrar modelo, controlador, DPI y escala. Medir con referencia milimétrica los caracteres de identificación, receptor, vencimiento y una muestra general, y comprobar márgenes, cortes y legibilidad del sello. La habilitación de cada soporte queda pendiente de su propio ensayo.

## H-02 · Contrato y vigencia

El servicio recibe el cuerpo HTTP como `unknown`. Antes de entregarlo al panel verifica esquema `1.0`, alcance `server-declared-design`, versión del catálogo compartido, las cuatro reglas únicas, sus categorías, textos, fuente y referencia. Coteja los estados individuales y el estado global con los hechos enviados en la petición. PAP-01 y PAP-02 usan los mismos límites y la misma comparación dimensional que la validación estática local. COB-REP y COB-FIS mantienen explícita la cobertura parcial para CFE. Un informe inutilizable se descarta entero y se indica como incompatible. Los fallos de transporte se comunican como indisponibilidad. [Servicio](../../src/app/features/template-designer/services/server-fiscal-validation.service.ts) · [Contrato ASP.NET](../../backend-dotnet/src/ReportDesigner.Application/Fiscal/FiscalDesignValidation.cs)

| Caso | Auditoría | Etapa 1 |
|---|---|---|
| Objeto vacío, filas ausentes, versión o alcance ajenos | Mostraban «Revisión parcial», «No aplica» o una fila «Correcto». | Mensaje de incompatibilidad y cero filas, incluso después de mostrar un informe válido. |
| Control positivo y estados incompatibles | El control sintético del panel tenía una sola fila. | Cinco informes serializados desde el evaluador .NET cubrieron hoja, rollo, dimensiones fuera de rango, datos insuficientes y no CFE. Se rechazaron 22 variantes JSON y un cuerpo ilegible, incluidos catálogo ajeno, reglas duplicadas, cobertura técnica favorable y «no aplica» para CFE activo. |
| 503, aborto y timeout de 10 s | Continuaba la evaluación local. | En los tres casos la evaluación local siguió actualizada. La respuesta liberada tras el timeout tampoco produjo filas. |
| Cambio de datos, escenario o molde | Se descartaba el dictamen anterior. | Los tres cambios borraron el resultado visible y cancelaron la consulta en vuelo. La entrega de A después de B conservó las cuatro filas de B. |

El ensayo de interfaz ejecutó la aplicación compilada e interceptó HTTP. Las cinco respuestas positivas se obtuvieron de `FiscalDesignValidation.Evaluate` y se serializaron con las convenciones JSON web de .NET. Se conservaron la suscripción de vigencia, la cancelación al cambiar el contexto y el timeout. [Respuestas de control](evidencia/etapa-1/aspnet.json) · [Ensayo con aserciones](../../e2e/fiscal-profile/server-contract.cjs) · [Resultados](evidencia/etapa-1/contrato.txt) · [Panel original](evidencia/panel.log)

## Regresión y reproducción

- La compilación de producción terminó con los avisos CommonJS ya documentados. Pasaron la regresión fiscal y de política de impresión, la de feedback local, la equivalencia entre impresión, descarga y portapapeles, los bloques y páginas y los ocho casos de geometría, incluidos moldes históricos. [Salidas](evidencia/etapa-1/regresion.txt)
- Angular/Karma dio **627 de 628** en Windows con Chrome 158. Una exportación limpia de `76ed8ff` con las mismas dependencias y navegador dio **627 de 628**, con la misma aserción del control de solapamiento de un recuadro opaco de 2 × 2 px. La auditoría en Debian con Chromium 156 había registrado 628 de 628. Se conserva la prueba y su expectativa. [Comparación de las dos corridas](evidencia/etapa-1/regresion.txt) · [Registro original](evidencia/suite-2.log)

Desde la raíz, con las dependencias del proyecto, Chrome y las bibliotecas Python indicadas arriba:

```sh
npm run build
npm test -- --watch=false --browsers=ChromeHeadless --progress=false
node e2e/fiscal-profile/server-contract.cjs
node e2e/fiscal-profile/recipe-pdf.cjs tmp/dgi-etapa1
python e2e/fiscal-profile/measure-recipe-pdf.py tmp/dgi-etapa1
```

También se pueden volver a medir directamente los PDF archivados con `python e2e/fiscal-profile/measure-recipe-pdf.py docs/auditoria-dgi/evidencia/etapa-1`. Los archivos `*.boxes.json` guardan el texto esperado y las coordenadas por página. Las lecturas corresponden a los archivos publicados en este cierre.
