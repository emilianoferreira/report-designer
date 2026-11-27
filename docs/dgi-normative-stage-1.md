# Asistente de Diseño Normativo DGI · Etapa 1

Base de comparación: `141cef325a4a66a549ea6d37dc5acf3b30859481`. El inventario prioriza e-Factura (111) en A4, sobre papel en blanco y con salida del navegador. Otros perfiles conservan sus resultados históricos. La normativa y las capacidades de validación se actualizan en etapas separadas.

## Cambios

| Archivo | Responsabilidad |
| --- | --- |
| [fiscal-rule-catalogue.ts](../src/app/features/template-designer/utils/fiscal-rule-catalogue.ts) | Reúne la ficha de controles estáticos diferidos con los requisitos de presencia existentes, clasifica las familias y corrige los localizadores verificados del Formato CFE 25.2. |
| [static-fiscal-rules.ts](../src/app/features/template-designer/utils/static-fiscal-rules.ts) | Consume los controles diferidos y el localizador de papel del catálogo. Conserva IDs, orden, condiciones, severidades y mensajes. |
| [fiscal-result-projection.ts](../src/app/features/template-designer/utils/fiscal-result-projection.ts) | Proyecta los resultados existentes con grupo, alcance, categoría de presentación, referencia, confirmación y versiones. Expone las celdas de aplicabilidad del informe. |
| [validation-feedback.ts](../src/app/features/template-designer/utils/validation-feedback.ts) | Usa la proyección en el feedback existente. Oculta informes obsoletos usando la misma decisión de vigencia. |
| [fiscal-result-projection.spec.ts](../src/app/features/template-designer/utils/fiscal-result-projection.spec.ts) | Cubre la presentación, las instancias por página y campo y su relación con la política existente. |
| [rendered-layout-inspector.spec.ts](../src/app/features/template-designer/utils/rendered-layout-inspector.spec.ts) | Reproduce áreas de intersección medibles por debajo y por encima del umbral. |

El hallazgo original conserva su identidad, mensaje, acción sugerida, página, elementos y evidencia. El catálogo conserva los requisitos y sus condiciones. La proyección conserva por separado la confirmación de la política y la clasificación para presentación. Un fallo normativo requiere una referencia y evidencia evaluable en el alcance correspondiente. Un fallo técnico se presenta como riesgo técnico, incluso si la política de impresión lo bloquea. Una acción sugerida es orientación. Las condiciones desconocidas y las faltas de evidencia conservan su estado pendiente. Los conteos y el bloqueo actuales siguen usando el informe original.

El análisis estático reúne declaraciones de estructura. La vista renderizada aporta evidencia del documento preparado, con instancias por hoja, línea o referencia. La proyección mantiene dichas instancias y distingue las dimensiones declaradas del papel. Los datos del resultado están en memoria y se apoyan en las versiones de catálogo y matriz existentes. Este cambio no requiere DDL, nuevos endpoints ni adaptar el JSON persistido.

## Inventario y trazabilidad documental

Se cotejaron el [numeral 14 de la Resolución 798/012 consolidada](https://www.impo.com.uy/bases/resoluciones-dgi-interes-general/798-2012) y el [Formato CFE 25.2 oficial](https://www.efactura.dgi.gub.uy/files/formato_cfe_v25-2-pdf?es), publicado para producción en el [portal DGI](https://www.efactura.dgi.gub.uy/principal/ampliacion_de_contenido/documentos-de-interes). Los localizadores de este informe son las páginas impresas en el PDF. En la consulta, la variante anterior del enlace (`?es=`) devolvió un cuerpo vacío. La variante `?es` entregó el PDF oficial completo. La edición documental y la vigencia de cada obligación son datos distintos. El cotejo de esta etapa no cambia las fechas de aplicación en el motor.

| Familia e IDs vigentes | Fuente y condición relevante para e-Factura A4 | Qué evalúa hoy y qué queda abierto |
| --- | --- | --- |
| Papel y legibilidad · `PAP-01/02`, `LEG-01…04`, `DIS-01/02`, `EXT-01/02` | Formato pp. 79–80 y formalidades particulares de pp. 81–85. Hoja y rollo tienen condiciones distintas. En A4 corresponde evaluar hoja. | Tamaño declarado y detección técnica de afectación de tinta. Pendientes gramaje y resolución física, escala, borde sin letras, interlineado y altura efectiva. La fracción máxima del logo carece de una interpretación geométrica validada en el proyecto. |
| Emisor e identificación · `ID-01…03`, `REG-01…07`, `POS-ISSUER-ORDER`, `POS-DOCUMENT-ORDER` | Numeral 14, identificación del emisor y del comprobante. Formato p. 81 y menciones de IVA en p. 83. El nombre comercial y las leyendas de régimen dependen del caso. | Comparación parcial de contenido visible y orden de datos identificados. Preimpresos, caracteres, recuadros y regímenes con exoneración parcial requieren evidencia adicional. |
| Receptor · `REC-01…04`, `REC-FIELD.*`, `REC-BOX`, `REC-OMISSION`, `REC-REPEAT`, `REC-SECRECY`, `REC-EXCEPTION` | Numeral 14, identificación del receptor y excepciones. Formato p. 82. La fila de UI de p. 90 distingue e-Ticket y sus notas de corrección. | Condiciones por contexto y correspondencia por campo y página. La omisión puede confirmarse con cobertura suficiente. Quedan variantes sectoriales, secreto profesional, preimpresos, caracteres y casos con paginación o cobertura indeterminada. El umbral de e-Ticket no se extrapola a e-Factura. |
| Cuerpo, moneda e importes · `CON-01…05`, `AMT-*` | Numeral 14, cuerpo. Formato p. 83, zonas de detalle y ajustes, y tablas de moneda pp. 89–90. La cantidad y el precio tienen tratamiento distinto según bienes o servicios. | Fecha, comparación de importes y moneda y otros campos con evidencia individual identificada. Pendientes operaciones con ajustes complejos, agrupaciones por tasa, equivalencias de fórmulas, cobertura de todos los campos e interpretación de operaciones mixtas. Los cotejos de salida no verifican aritmética fiscal ni XML. |
| Referencias · `REF-01…03`, `REF-*` | Numeral 14, referencias. Formato zona F pp. 65–66 y p. 83. Distinguir referencias individuales y globales y las condiciones de operación. | Correspondencia parcial por instancia. La elegibilidad de referencias globales, existencia del original, suficiencia de referencias sin codificación y completitud por hoja siguen abiertas. |
| Pie y sello · `QR-01…04`, `PIE-01…03`, `POS-QR-CODE`, `POS-CAE-RANGE` | Numerales 14–15. Formato p. 84, sello digital, leyendas y CAE. Identificar fuente del importe, fecha de firma y hash para verificar el QR. | Cobertura parcial del gráfico, medidas, carga útil, código y orden del pie con evidencia. Pendientes medidas intermedias de símbolo/margen, imágenes con QR sin procedencia verificable, lectura física, y recuadro, ubicación y caracteres del vencimiento. |
| Multipágina, adenda y distribución · `EXT-03`, `ADE-01/02`, `POS-*` | Numeral 14 y Formato pp. 74, 80 y 85. La obligación de repetir datos se evalúa por hoja y depende de la información que corresponde al tipo y a la operación. La adenda admite varias ubicaciones. | Paginación e inspección parcial por hoja. Pendientes todas las variantes de repetición, agrupaciones incompatibles, constancias sectoriales y disponibilidad de evidencia en composiciones no interpretables. La posición de una zona de edición no acredita una ubicación legal. |
| Evidencia técnica · `TEC-*`, `COB-01` | Contratos del diseñador e inspección del navegador. | Colisiones, recortes, identidad ambigua y recursos. Pueden condicionar la impresión según la política existente. El umbral de solape en px² es una decisión técnica y no una tolerancia publicada por DGI. |

El catálogo estático tenía localizadores desplazados para papel, identificación, receptor, cuerpo, pie, paginación y adenda. Se corrigieron los localizadores cotejados y se conservó la edición 25.2. Quedan localizadores propios por revisar en las reglas dinámicas. Por ejemplo, `POS-QR-CODE` conserva p. 83 para el sello tratado en p. 84 y `POS-ADENDA-MARGIN` conserva p. 84 para la alternativa descrita en p. 85. También quedan por cotejar las citas genéricas de importes, ajustes y referencias y las fichas opcionales de ASP.NET Core regla por regla. Los textos de asistencia quedan fuera de la política de bloqueo. La representación renderizada requiere evidencia adicional para controladores, papel real, preimpresos, imágenes no inspeccionables y salida ejecutada por Zureo.

## Fallo de solape subumbral

El fixture usaba `box-sizing: border-box`, una caja declarada de 1 × 1 CSS px y un borde de `0.5px`. En Chromium 147 y 156, a factores de dispositivo 1 y 2, `getComputedStyle` devuelve un borde efectivo de 1 CSS px por lado. El mínimo de la caja pasa a 2 × 2 CSS px. La evidencia de la prueba era una única primitiva opaca de 4 CSS px². Su intersección con la tinta alcanzaba el umbral de 2 CSS px², por lo que el fallo original era correcto para esa geometría.

La prueba actual usa una caja efectiva de 2 × 2 con borde entero. Un contenedor de 1 × 1 recorta la primitiva y permite comprobar, antes de evaluar el resultado, que el inspector produjo una sola región pintada de 1 CSS px². El control positivo deja la caja completa y exige un solape confirmado. El inspector, el detector y la política de impresión conservan su implementación.

## Verificación

| Comprobación | Línea base | Etapa 1 |
| --- | --- | --- |
| Suite Angular en Chromium 156 | 608/609. Fallaba el fixture preexistente de solape. | 613/613. |
| Suite Angular en Chromium 147 | 608/609 en la revisión previa del mismo SHA. Mismo fallo. | 613/613. |
| E2E fiscal y feedback de contenido | Pasan ambas. | Pasan ambas. |
| Regresión de HTML preparado | Pasó en la revisión previa del mismo SHA. | Pasa. |
| Build Angular | Pasa. | Pasa. |
| Build del backend .NET | SDK 10.0.404, restauración con lock y compilación correctas. | El código de backend conserva la misma versión. |
| A6 aislada con MySQL y PostgreSQL | Pasa con `TZ=America/Montevideo` y `PGOPTIONS="-c timezone=America/Montevideo"`. El primer intento, con PostgreSQL en UTC, había devuelto otro desplazamiento para el mismo instante. | Pasa con la misma configuración. El harness retiró el contenedor y sus volúmenes. |

Se usaron `ng test --watch=false --browsers=ChromeHeadless`, `npm run build`, los dos runners de `e2e/fiscal-profile`, `e2e/wysiwyg/prepared-html.cjs` y `e2e/mysql-a6/run.mjs`. Los runners de navegador se ejecutaron con el Chromium instalado en el entorno. La compilación Angular mantiene los avisos CommonJS de jsbarcode y qrcode.

La comparación directa en Chromium entre el árbol base y el candidato cubrió ocho escenarios sintéticos: A4 y 80 mm con datos conocidos, ausentes, contradictorios y no CFE. Coincidieron los informes estructural y renderizado salvo URL y localizadores documentales, la matriz de aplicabilidad, la paginación y las decisiones e IDs de bloqueo. Ambos árboles bloquearon el caso CFE conocido del molde vacío, permitieron los otros escenarios vigentes y exigieron refresco para todos los informes obsoletos. Las regresiones de navegador amplían la cobertura a omisiones confirmadas, recortes y superposiciones, salidas obsoletas y exportación `z-code`.

## Cierre y etapa 2

Quedan disponibles la línea base reproducible, el inventario de obligaciones y los resultados comunes con alcance y referencias. Los pendientes documentales, la evidencia física y las variantes sin cobertura suficiente conservan ese estado. Para la etapa 2 conviene consumir la proyección desde el panel, incorporar estado de frescura y navegación accesible, y medir la fluidez de los gestos sin evaluar el documento por cada píxel. Los resultados de hipótesis o recomendaciones deben conservar su carácter orientativo. Cualquier cambio futuro en la política de impresión requiere revisión explícita.
