# Etapa 3 · R-07

**Estado al 1 de diciembre de 2026.** Implementación digital probada en e-Factura A4 y e-Ticket de 80 mm. La aceptación de usabilidad requiere observar a una persona ajena a DGI. H-01 conserva su cierre digital y la verificación física pendiente en ambos soportes.

## Cambios respecto de la auditoría

La auditoría registró palabras partidas a 1440 px y 66 y 71 instancias pendientes en los escenarios A4 y térmico. Para interpretar la salida había que recorrer varios grupos. Las tarjetas ahora ajustan su distribución al ancho disponible y usan los rótulos «Fallos» y «Avisos». Los contadores conservan su significado y pueden solaparse. [Observación original y captura](AUDITORIA_DGI.md)

El panel y la vista previa muestran los motivos que devuelve la política de impresión para el informe vigente, con regla y página cuando corresponde. Si faltan datos de identificación, del emisor, de la firma o de campos exigibles del receptor, el resumen indica qué dato revisar en el escenario. Los grupos, los filtros y la selección siguen disponibles para investigar el hallazgo. Para los CFE, «Qué revisar en papel» indica imprimir al 100 % y medir la tinta de la leyenda y fecha de vencimiento del CAE (≥3 mm) y de los caracteres generales (≥2 mm). [Matriz, filas LEG y PIE](MATRIZ_NORMATIVA_DGI.md)

## Pruebas ejecutadas

Se compiló con `npm.cmd run build` y se ejercitó la aplicación compilada con Playwright y Chrome. Las pruebas de interfaz simularon la API de moldes y el dictamen. La creación, la evaluación local, la restauración y el render se ejecutaron en la aplicación.

| Comando | Resultado observado |
|---|---|
| `node e2e/fiscal-profile/guided-feedback.cjs` | Pasó en ambas recetas. Alta desde la lista, cuatro etiquetas en una línea cada una a 1440 px, apertura de la indicación física, HTTP 503, eliminación del QR, QR-01 en diseño y vista previa y desbloqueo al restaurarlo. |
| `node e2e/fiscal-profile/content-feedback.cjs` | Pasó. Un escenario sin hash muestra el dato faltante en ambas vistas. Pasaron también selección, navegación, bloqueo por contenido confirmado, inspección del HTML vigente y exportación Zureo. |
| `node e2e/fiscal-profile/server-contract.cjs` | Pasó. Contratos incompatibles rechazados, validación local tras 503, aborto y timeout, invalidación por cambios y respuesta A descartada después de B. |
| `npm.cmd test -- --watch=false --browsers=ChromeHeadless --progress=false` | Chrome 158 en Windows, 627 de 628 aprobadas. Falló la detección de solapamiento del recuadro opaco completamente visible de 2 × 2 px, el mismo caso registrado en la [Etapa 2](CIERRE_ETAPA_2.md). |

## Aceptación con usuario

Se informó que la sesión se realizó. Quedan pendientes los resultados y la ayuda recibida por tarea. La aceptación con usuario sigue abierta hasta contar con ese registro.

Entregar la guía existente y un entorno de prueba con el servidor de dictámenes temporalmente indisponible. Pedir las siguientes tareas sin indicar qué controles usar. En cada fila registrar si la persona completó la tarea y qué ayuda recibió, incluida la ausencia de ayuda si la completó sola.

| Tarea | Resultado de la persona | Ayuda recibida |
|---|---|---|
| Crear una e-Factura A4 desde la guía | Pendiente de registrar | Sin registrar |
| Crear un e-Ticket de 80 mm desde la guía | Pendiente de registrar | Sin registrar |
| Quitar el QR, explicar el bloqueo y recuperar el sello | Pendiente de registrar | Sin registrar |
| Consultar el servidor y explicar qué evaluación sigue disponible | Pendiente de registrar | Sin registrar |
| Señalar una condición pendiente de verificar en papel antes de imprimir | Pendiente de registrar | Sin registrar |
