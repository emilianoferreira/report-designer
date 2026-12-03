# Plan de remediación y salida

**Decisión propuesta.** Estabilizar e-Factura 111 en A4 y e-Ticket 101 en 80 mm, con las condiciones de las recetas existentes y salida por navegador. Prioridad de ejecución: H-01 y H-02 primero, H-03 y H-04 después. El plan no requiere migración, cambio de proveedor, certificación de todos los CFE ni rediseño general de la interfaz. [Diagnóstico](AUDITORIA_DGI.md) · [Matriz](MATRIZ_NORMATIVA_DGI.md) · [Pruebas](RESULTADOS_PRUEBAS_DGI.md)

## Etapa 1. Evitar conclusiones infundadas

**Estado de ejecución.** R-01 superó T-PDF en las dos recetas. Queda pendiente el ensayo físico de cada soporte. R-02 superó T-API y T-VIG. [Informe de cierre y evidencias](CIERRE_ETAPA_1.md)

| ID | Trabajo y dependencias | Se acepta cuando |
|---|---|---|
| R-02 · H-02 · P1 | Validar el resultado en el límite de `server-fiscal-validation.service.ts` antes de asignarlo en `design-validation.component.ts`. Usar el contrato publicado por ASP.NET, distinguir error de transporte e informe inutilizable y conservar el carácter parcial del servidor. Dependencia: acuerdo de versión, estados y campos obligatorios con `FiscalDesignValidation.cs`. | En T-API y T-VIG se acepta el contrato vigente; objeto vacío, lista ausente, alcance/versión incompatibles, estados incoherentes y respuesta fuera de orden jamás producen una fila correcta o no aplicable inválida. 503, aborto y timeout conservan el fallback local. Los tres cambios invalidan tanto resultados visibles como en vuelo. |
| R-01 · H-01 · P1 | Ajustar únicamente los estilos de los elementos afectados en `e-factura-a4.ts` y `e-ticket-80.ts`. Medir textos reales del receptor, identificación y CAE; verificar cajas y reflujo. Evitar cambiar globalmente el estilo de todos los moldes. Dependencias: fuente disponible en Chromium de despliegue, papel y escala al 100 %. | Exportar los dos PDF con textos cortos y largos. Con T-PDF se comprueban ≥3 mm donde corresponde y ≥2 mm en una muestra de datos generales, sin solapes/recortes nuevos ni regresión de sello/CAE. Confirmar salida física a escala real en un A4 y una térmica de 80 mm antes de declarar esos soportes operativos. |

## Etapa 2. Precisar dos obligaciones verificables

**Estado de ejecución.** R-03, R-04 y R-05 completados en los dos perfiles guiados. Se conservaron los resultados de las mutaciones, los PDF de 25 artículos y la comparación de la política con la base de la Etapa 1. [Cierre de la Etapa 2](CIERRE_ETAPA_2.md)

| ID | Trabajo y dependencias | Se acepta cuando |
|---|---|---|
| R-03 · H-03 · P1 | En `rendered-fiscal-rules.ts`, catálogo y `paginate-fiscal-print.ts` distinguir la leyenda de los seis caracteres del hash y de la geometría del sello. Respetar las abreviaturas admitidas. Acordar cómo representar una variante que precise revisión. | T-MUT cubre leyenda completa, abreviatura acordada, variante dudosa, texto ausente, hash incorrecto y un A4 de 25 artículos. T-MULTI debe conservar leyenda y hash en las dos hojas y mantener los demás datos del pie sólo en la última. La ausencia confirmada en papel en blanco no puede producir una comprobación completa favorable. Una abreviatura válida no genera bloqueo indebido. |
| R-04 · H-04 · P1 | Reusar la evidencia de texto visible y el criterio de cobertura completa en `rendered-fiscal-rules.ts`, catálogo y resultados. Implementar diagnóstico de omisión de razón social en el alcance probado. Separar datos desconocidos, papel preimpreso y nombre comercial opcional. | T-MUT verifica emisor presente, campo omitido en blanco, texto equivalente válido, preimpreso, dato fuente faltante y nombre comercial inexistente. Se explica el elemento que falta, la fuente y la acción. Toda modificación de bloqueo se revisa explícitamente con la política y sus casos históricos. |
| R-05 · H-05 · P2 | Corregir los localizadores de impresión en `fiscal-placement-rules.ts` y `fiscal-rule-catalogue.ts` bajo la misma edición. Distinguir zona de datos y apartado impreso en las referencias a ajustes/notas. | T-DOC abre identificación en p. 81, cuerpo en p. 83, sello en p. 84, adenda en p. 85 y multipágina en p. 80. La edición figura en el inventario. Las citas de regímenes o excepciones sin validar quedan expresamente pendientes. |

## Etapa 3. Coherencia funcional y experiencia de usuario

**Estado de ejecución.** Cierre digital de R-07 aprobado. Se informó que la sesión con usuario se realizó. Quedan pendientes el registro de resultados y de la ayuda por tarea, y la revisión de la aceptación. [Pruebas y pendientes de la Etapa 3](ETAPA_3_R07.md)

**R-07 · oportunidad acotada.** En el panel lateral y la vista previa, hacer que un usuario pueda responder tres preguntas: qué bloquea esta salida, qué dato del escenario falta y qué tiene que revisar en el soporte físico. Reusar grupos, filtros y selección. Acortar etiquetas que hoy quiebran palabras en las tarjetas. Dependencias: R-01 a R-04 y vocabulario normativo validado. Aceptación: un usuario ajeno a DGI crea las dos recetas con la guía disponible, provoca y resuelve un QR ausente, reconoce un servidor indisponible y puede señalar al menos una condición pendiente antes de imprimir. Registrar resultado por tarea y si hizo falta ayuda. Sin extender el objetivo a toda la aplicación.

## Etapa 4. Pruebas y regresiones

**Estado de la Etapa 4.** Cierre de R-08 aprobado. R-06 completado en Chrome 158.0.8127.37 sobre Windows con ambos recorridos de H-06 y la suite de compatibilidad aprobados desde una compilación nueva. [Resultados de R-08](ETAPA_4_R08.md) · [Resultados de R-06](ETAPA_4_R06.md)

**R-08 · protección del alcance fiscal.** Incorporar a las pruebas de integración los casos nuevos de T-PDF, T-API, T-VIG y T-MUT. Mantener T-MY como prueba primaria de persistencia y T-PAR, T-HIST, T-PRINT y T-FIX como barreras de regresión. Posibles archivos: `e2e/report-guided-a4.mjs`, `report-guided-ticket.mjs`, suites existentes de sesión, política y salida preparada. Aceptación: una corrida completa reproducible en la versión de Chromium registrada, más repetición independiente de las carreras y PDF. No se exige desplegar otra base para corregir la tipografía.

**R-06 · H-06 · P2 preexistente.** Revisar en etiquetas el estado de edición al iniciar «Nuevo molde» y la ruta de foco/datos al buscar «Articulo». Registrar estado inmediatamente anterior a las dos aserciones, revisar `precision.cjs`, `print-batch.cjs` y el componente concreto sólo si la evidencia lo exige. Aceptación: ambos flujos pasan desde compilación limpia o se documenta, por separado, un defecto reproducible de etiquetas con responsable, criterio de cierre y aceptación explícita del riesgo. Evitar cambiar expectativas para silenciar la prueba. Este trabajo no debe alterar el motor fiscal.

## Etapa 5. Demostración y cierre

**Estado de R-09.** Cierre digital aprobado el 2 de diciembre de 2026 para e-Factura A4 y e-Ticket de 80 mm, con TLS verificado en MySQL y los PDF medidos a partir de los moldes recuperados. Siguen pendientes el registro de resultados de R-07 y el ensayo físico de H-01 en A4 y en rollo térmico de 80 mm. [Informe y evidencias de R-09](ETAPA_5_R09.md) · [Planilla de R-07](PRUEBA_USUARIO_R07.md) · [Ensayo físico de H-01](ENSAYO_FISICO_H01.md)

**R-09 · salida operativa.** Demostrar en MySQL los dos casos guía con alta, edición, guardado, reapertura, modificación rápida, comprobación parcial del servidor, recuperación ante error y PDF. Conservar los PDF medidos, la comparación con el SHA auditado y la versión de la fuente. Dependencias: R-01 a R-05 y regresiones fiscales. Responsable funcional y revisor técnico validan alcance y limitaciones; responsable de impresión registra dispositivos, DPI y escala.

| Puerta | Evidencia mínima para declararla cerrada |
|---|---|
| Contrato y vigencia | Cero filas favorables inválidas en T-API/T-VIG, incluyendo A liberada después de B. |
| Representación inicial | Los dos PDF y las dos muestras físicas cumplen las medidas aplicables en los campos de control definidos. Sin nuevos fallos de geometría. |
| Omisiones | H-03 y H-04 detectados con el contexto documentado; controles negativos para abreviaturas, equivalencia y preimpreso. |
| Operación e integridad | T-MY, T-HIST, T-PAR, T-PRINT y T-FIX verdes; cualquier diferencia respecto de la política anterior documentada y aprobada. |
| Uso y trazabilidad | Usuario completa R-07; fuentes de los P1 rastreables hasta sección y edición; dos fallos de etiquetas resueltos o formalmente aceptados como previos. |

**Fin del trabajo de estabilización.** Se cierra con las cinco puertas registradas, cero P0/P1 abiertos en los dos perfiles y responsable asignado a lo diferido. No condicionan el cierre: generar recetas para otros seis tipos, automatizar DPI/gramaje, ampliar validación fiscal del servidor ni una revisión estética general. Si un dispositivo no se ensaya, su habilitación productiva permanece pendiente y la aceptación debe indicar expresamente qué salida se probó.
