# Auditoría del Asistente de Diseño Normativo DGI

**Etapa 2.** H-03 y H-04 quedaron corregidos para los dos perfiles ensayados. H-05 quedó corregido para los localizadores cotejados de la edición 25.2. La verificación física de H-01 sigue pendiente en A4 y 80 mm. [Pruebas y cierre de la Etapa 2](CIERRE_ETAPA_2.md)

**Seguimiento posterior al dictamen.** H-01 quedó corregido en las muestras digitales A4 y 80 mm, con la impresión física pendiente en ambos soportes. H-02 quedó cerrado tras verificar el contrato y repetir las pruebas de vigencia. El dictamen y la tabla siguientes conservan las observaciones del SHA auditado. [Cierre de la Etapa 1](CIERRE_ETAPA_1.md)

**Dictamen del 30 de noviembre de 2026. Apto para revisión técnica y demostración acotada. Pendiente de estabilización para producción como asistente de cumplimiento.** El circuito de edición, corrección, guardado y exportación funcionó en los dos perfiles guiados. Los PDF predeterminados presentan caracteres por debajo de una altura documentada. Además, el panel puede mostrar una comprobación favorable de un servidor cuyo contrato no entiende. Una suite verde no detectó ninguna de las dos situaciones.

## A. Alcance y método

Se auditó el extremo del [PR #12](https://github.com/emilianoferreira/report-designer/pull/12), `36019d8249b55b98af5e7ba026d5ba7b9cf27a39`, rama `codex/dgi-normative-design`. GitHub lo identifica abierto, con base `main`. La base histórica anterior al rediseño es `141cef325a4a66a549ea6d37dc5acf3b30859481`. El extremo remoto de main observado es `667dadf2d3b85a00f258be2e28afeae181b4336a`. Se compararon los siete commits y 58 archivos del conjunto, no sólo el del backend. Se usaron el árbol limpio que ya coincidía con el PR, exportaciones independientes de ambos SHA, instancias efímeras de bases de datos y comprobantes sintéticos. Todos los informes y programas de medición quedaron fuera del repositorio. [Identidad](evidencia/pr.json) · [Commits](evidencia/commits.txt) · [Archivos](evidencia/archivos.txt) · [Estado final](evidencia/git-final.txt)

El criterio independiente fue leer el numeral 14 consolidado, el Formato CFE 25.2 y sus tablas, y después contrastar el criterio con valores visibles, medidas de PDF, omisiones deliberadas y decisiones del producto. Se distinguieron cobertura del contenido, autorización para imprimir y alcance estructural del servidor. El PDF auditado tiene SHA-256 `4624de44791edb7c7f687210958db3e2afe7b230f995e575588a78cc23f381c6`. [Resolución](evidencia/resolucion.html) · [Formato oficial](evidencia/formato.pdf) · [Portal de versiones](evidencia/portal.html)

## B. Plan original frente a lo entregado

| Objetivo | Implementación del PR y límite verificado |
|---|---|
| Trazabilidad y separación del riesgo técnico | 016c39a. Catálogo, obligaciones y proyección por evidencia. Hay localizadores heredados equivocados y controles sólo inventariados. |
| Ayuda reactiva integrada | 7d3fd93. El panel vuelve a medir el HTML, localiza elementos y diferencia pendiente, riesgo y fallo. Las incidencias sin elemento localizable requieren intervención manual. |
| Inicio guiado | 0d81084 y 6b494ae. e-Factura A4 y e-Ticket 80 mm, régimen general, venta local, escenarios de muestra. Hay cinco formatos editables y ocho códigos reconocidos. Sólo esas dos combinaciones tienen receta fiscal guiada. |
| Correcciones y guías opcionales | 2476402 y 3e6a6e6. Restauración del sello, alineación con receta por sección y ajuste de recorte aplicable. Propuesta revisable, candidato medido y una operación de historial. Sin reparador universal de montos, textos ni superposiciones. |
| Validación final en navegador y servidor | 36019d8. La salida preparada y su política gobiernan impresión/HTML. ASP.NET coteja dos reglas de papel declarado, devuelve cobertura pendiente y no evalúa caracteres impresos, contenido ni firma. Guardar el molde sigue siendo una operación independiente del dictamen. |
| Conservar histórico, MySQL y etiquetas | Recorridos de MySQL y compatibilidad PostgreSQL aprobados. Apertura histórica y aislamiento fiscal de etiquetas verificados. Dos regresiones E2E de etiquetas también fallan en la base anterior. |

Las diez etapas del encargo inicial describen objetivos. Los siete commits agrupaban esos trabajos de otra forma. Se tomó como referencia el encargo disponible, la línea base de la etapa 1 y la conducta observable. [Encargo original](evidencia/encargo-original.txt) · [Línea base de la implementación](../../docs/dgi-normative-stage-1.md)

## C. Cobertura normativa

La matriz da la fuente, criterio, mecanismo, límites y pruebas de cada familia e inventaría los controles individuales, sus estados observados, los requisitos por campo y las formalidades. Sus áreas de mayor importancia sin cobertura concluyente son altura efectiva, omisiones de emisor, leyenda del sello, impresión multipágina completa, soporte preimpreso, adenda sectorial, operaciones fuera de los dos perfiles y comprobación física. La obligación de imprimir una leyenda y la capacidad técnica para detectarla son dos hechos independientes. [Matriz normativa](MATRIZ_NORMATIVA_DGI.md)

## D. Hallazgos priorizados

Las líneas corresponden al SHA auditado. Los identificadores T, N y R llevan al registro de pruebas, la matriz y el plan respectivamente. Se buscó en particular una declaración de cumplimiento del comprobante completo, pérdida de información o imposibilidad de terminar el flujo esencial. No se observó un incidente P0 de ese tipo. H-02 sí acredita un resultado favorable falso en una comprobación individual de papel. P1 señala evidencia que sí impide recomendar una utilización productiva confiando sólo en el asistente.

| ID y origen | Evidencia y reproducción | Causa, efecto y ubicación | Tratamiento |
|---|---|---|---|
| H-01 · P1 · introducido, recetas | Crear los dos moldes de ejemplo y exportar a escala 100 %. En ambos rótulos del receptor se miden **2,514 mm** de tinta. El tipo de CFE mide 2,469/2,602 mm. El vencimiento mide 2,602 mm. Tres secciones del Formato exigen 3 mm. Ambos permiten impresión. T-PDF, N-LEG-02, N-REC-CHARACTERS. | Las nuevas recetas heredan el estilo de 10 pt del constructor común. La altura del cuerpo tipográfico no acredita la del carácter. Las filas de altura quedan pendientes. Impacta incluso antes de edición. Ver `element-factory.ts:28`, `applyEFacturaA4Profile` en `e-factura-a4.ts:52` y `applyETicket80Profile` en `e-ticket-80.ts:34`. Evidencia digital directa, impresora física pendiente. | R-01, complejidad media. Depende de fuente/salida y capacidad de cada caja. Riesgo de corte en 80 mm o repaginación A4. |
| H-02 · P1 · introducido, dictamen | Con CFE 112 activo, responder HTTP 200 con versión 99 y alcance ajeno. El panel exhibe «Papel de prueba · Correcto». Con estado no aplicable sin lista de resultados dice «No aplica al escenario». Con objeto vacío dice «Revisión parcial» sin evidencia. T-API, N-PAP-01. | El cliente tipa la respuesta en compilación y la asigna directamente. El panel confía en los campos recibidos. Causa verificada en `ServerFiscalValidationService.evaluate`, línea 39, y `DesignValidationComponent.evaluateOnServer`, línea 145. Induce confianza en un resultado individual sin fundamento. No se reprodujo autorización de impresión por esa respuesta. | R-02, complejidad baja/media. Depende del contrato de respuesta existente. Riesgo de rechazar respuestas válidas durante una actualización. |
| H-03 · P1 · preexistente, cobertura | Eliminar sólo «Código de seguridad» en pie de ambas recetas. Permanece el hash. QR-04 sigue correcto y la impresión se permite. DGI admite leyenda abreviada y exige leyenda y código debajo del QR. T-MUT, N-QR-04. | `inspectFiscalPage`, `rendered-fiscal-rules.ts:275`, compara los seis caracteres y la posición. Falta evidencia de la leyenda. Este evaluador es idéntico al de la base. Las recetas incluyen el texto. Con 25 artículos A4 también se pierde en la primera hoja sin editar el molde: el paginador copia QR y campo del hash, pero deja el texto literal para la última hoja (`paginate-fiscal-print.ts:50`). T-MULTI. | R-03, media. Depende de expresión equivalente, impresión por página y soporte. Riesgo de falsos positivos por abreviaturas. |
| H-04 · P1 · cobertura heredada pendiente | Eliminar la razón social del emisor con origen conocido y papel en blanco. En ambos casos ID-01 pasa de correcto a pendiente y se permite imprimir. T-MUT, N-ID-01. El faltante está confirmado en estos dos PDF de prueba por construcción del molde y exclusión del único campo. | `inspectFiscalPage`, `rendered-fiscal-rules.ts:208`, implementa evidencia positiva conjunta. No hay prueba negativa de cobertura equivalente a la que existe para el receptor. La identificación exigida puede perderse entre pendientes. La falta de nombre comercial opcional tampoco prueba incumplimiento. | R-04, media. Depende de conocer soporte y cobertura de texto, incluidos libres y fórmulas. Riesgo de bloquear preimpresos o alternativas válidas. |
| H-05 · P2 · referencia heredada expuesta en el nuevo panel | La fila POS-QR-CODE cita p. 83. El sello está en p. 84. Las ubicaciones del emisor y la adenda también conservan localizadores de otra paginación. T-DOC, N-POS-QR-CODE. | `evaluateFiscalPlacement`/reglas de posición en `fiscal-placement-rules.ts:62,74,102,130`. `fiscalPrintReference` conserva la referencia de origen fuera del mapa. Impacta la posibilidad de revisar o corregir con el documento abierto. | R-05, baja. Depende de fijar edición. Bajo riesgo si sólo se actualizan referencias. |
| H-06 · P2 · preexistente, regresiones de etiquetas | En exportaciones recompiladas de ambos SHA, fallan Deshacer tras «Nuevo molde» y la búsqueda por teclado de «Agregar CODE1». Dos tandas de PR coincidieron. T-ETQ. | Primer punto observable en `precisionTests`, `e2e/price-labels/precision.cjs:31`. Segundo en `tabTo`, `print-batch.cjs:466`. El código y las pruebas de etiquetas no cambiaron en el PR. La causa de producto frente a supuestos del runner sigue abierta. Riesgo de historial o navegación deficiente, sin evidencia de daño fiscal. | R-06, media para diagnóstico. Depende del estado anterior al clic, datos del catálogo y foco. Riesgo circunscrito a etiquetas. |

## E. Recorrido de quien desconoce DGI

El usuario puede crear un molde de venta, elegir uno de los dos puntos de partida, ver dónde aparece un fallo, recuperar un sello, deshacer, visualizar, guardar, reabrir e imprimir un PDF de prueba. Se ejercitaron los recorridos A4 y térmico con Angular, ASP.NET y MySQL. Las guías se pueden ocultar sin afectar el documento. En la captura a 1440 px el panel lateral quiebra palabras como «Incumplimientos» y obliga a recorrer varios grupos. La selección desde el panel identifica el elemento cuando hay evidencia; las filas distinguen alcance, página, explicación y acción. Los filtros, grupos, texto de estado, resumen expandible y foco aportan información además del color. «Por atender» reúne fallos y riesgos. El filtro de pendientes sí permite encontrar los casos sin evidencia. Una recomendación aparece como acción sugerida dentro de la fila; no tiene categoría visual propia. La advertencia pendiente puede contarse tanto en advertencias como en pendientes, por lo que sumar las tarjetas tampoco da la cantidad de obligaciones distintas. [Recorridos](evidencia/mysql.log) · [Selección y corrección](evidencia/content-feedback.cjs.log) · [Captura del panel](evidencia/panel.png)

El principal obstáculo aparece en el último paso. En la receta A4 el motor emitió 66 instancias pendientes, en la térmica 71, junto con «Sin fallos que bloqueen la impresión». Una persona puede completar el trabajo operativo sin saber que una leyenda de 2,51 mm es insuficiente o que falta una parte del sello. Para un pendiente de impresión física hace falta indicar qué medir y con qué valor comparar. Se observó la navegación y el lenguaje en Chromium de escritorio. La comprensión por personas sin formación fiscal, el lector de pantalla y la legibilidad en el puesto físico siguen sin observación directa. No se pronostica una tasa de éxito de usuario a partir del recorrido automatizado.

## F. Pruebas, arquitectura e integridad

Angular construye el artefacto una vez por generación, demora 300 ms la validación y cancela al iniciar un gesto. Al soltar, prepara de nuevo. La identificación del artefacto y el control de generación protegen resultados locales; el panel invalida el dictamen mostrado y cancela su petición cuando cambia el contexto. Las pruebas desafiaron esas dos protecciones por separado. Un cambio local, HTTP 503, aborto y tiempo agotado mostraron estados apropiados. La respuesta 200 incompatible es el caso que falta cerrar.

Papel tiene parámetros compartidos en `contracts/fiscal-paper.json`. El resto combina catálogo, matriz de aplicabilidad, evaluadores del DOM y recetas con coordenadas propias. Cambiar un límite compartido de papel no exige copiarlo en dos lenguajes; cambiar una obligación de contenido sí puede requerir revisar fuente, evaluador, receta y prueba. El servidor recibe hechos declarativos mínimos y no guarda el dictamen en el JSON. Los conflictos de revisión de molde están cubiertos. No se observó una segunda política de impresión en el panel. La comparación anterior/posterior dio la misma decisión en ocho pares de escenarios y refresco en todos los obsoletos. [Resultados y evidencia por escenario](RESULTADOS_PRUEBAS_DGI.md) · [Comparación histórica](evidencia/paridad.log)

## G. Puntuación técnica

Escala de 0 a 10. Un 10 exigiría evidencia suficiente en todo el alcance descrito. Las puntuaciones expresan juicio de auditoría sobre este SHA.

| Dimensión | Nota | Confianza y fundamento |
|---|---:|---|
| Cobertura normativa | 5 | Media. Dos perfiles guiados, matriz amplia con identidad, leyendas y condiciones externas parcialmente cubiertas. |
| Precisión de validación | 6 | Alta en casos reproducidos. QR ausente y recorte bloquean con evidencia; el hash puede pasar sin leyenda. |
| Moldes predeterminados | 5 | Alta para ambos PDF de muestra. Se generan sin solapes bloqueantes, con rótulos obligatorios menores de 3 mm. |
| Validación en tiempo real | 8 | Alta. Se descartaron resultados anteriores ya visibles, en vuelo y fuera de orden. |
| UX | 6 | Media. Corrección contextual y reversible, muchos pendientes difíciles de resolver sin conocimiento externo. |
| Coherencia visual | 7 | Media. Jerarquía, grupos y estados explícitos. Falta observación con usuarios y tecnología asistiva. |
| Precisión de impresión | 7 | Media. Geometría y PDF contrastados; tamaños de tinta insuficientes y sin ensayo de impresora física. |
| Arquitectura | 8 | Alta en el flujo fiscal. Preparación compartida, separación backend/navegador, límite de contrato en cliente. |
| Rendimiento | 7 | Media. Se evita preparar durante el gesto. El caso sintético denso llega a 572 ms de preparación completa después del gesto. |
| Cobertura de pruebas | 7 | Alta. 628 pruebas Angular, integración real y E2E; las aserciones existentes omitían tinta y contrato inválido. |
| Mantenibilidad | 7 | Media. IDs y catálogo ayudan; varias fuentes de localizadores y cobertura parcial al modificar una regla. |
| Madurez general | 6 | Media-alta. Flujo funcional demostrado, dos defectos introducidos de alto impacto y omisiones previas reproducibles. |

## H. Estabilización

Los cuatro P1 tienen pruebas de cierre concretas. Resolverlos no exige ampliar el diseñador a nuevos CFE ni crear otro motor de impresión. La remediación contiene cinco etapas con dependencias, criterios de salida y trabajo que puede quedar diferido. [Plan priorizado](PLAN_REMEDIACION_DGI.md)

## I. Veredicto

1. **Objetivo original.** Parcialmente cumplido. La asistencia es preventiva y operativa en los dos perfiles; falta garantizar requisitos verificables desde la creación.
2. **Mejora funcional.** Sí. Hay moldes guiados, evaluación durante la edición, localización, propuestas reversibles y medición del resultado.
3. **Validez inicial.** Ambas recetas permiten imprimir sin solapes confirmados en el escenario normal. Sus rótulos obligatorios no alcanzan la altura medida en el PDF.
4. **Confianza razonable.** Sí para cada comprobación acompañada de evidencia vigente y su alcance. Insuficiente para decidir por sí sola que un comprobante cumple.
5. **Falsos resultados.** Se reprodujeron omisiones sin alarma concluyente y una respuesta incompatible mostrada como correcta. En la batería fiscal no se demostró bloqueo indebido de un caso válido con evidencia suficiente.
6. **Fuera de verificación.** Papel, tinta, DPI, escala real del dispositivo, conservación web térmica, algunos regímenes, excepciones sectoriales, correlación con CFE emitido y completitud de todos los casos multipágina.
7. **Presentación a Tech Lead.** Sí. Mostrar el circuito, un dato pendiente, un fallo confirmado y la degradación del backend junto a la muestra física pendiente.
8. **Producción.** No recomendar como asistencia suficiente de cumplimiento en el alcance guiado mientras permanezcan abiertos H-01 a H-04.
9. **Antes de nuevas funcionalidades.** Corregir los dos defectos introducidos, cerrar los dos falsos negativos en el alcance acotado y superar la puerta de salida del plan.
10. **Conservar.** Preparación común, invalidación por generación, política de impresión, roles y excepciones, historial y autorización de correcciones, contratos mínimos de papel, control de revisiones y compatibilidad histórica demostrada.
