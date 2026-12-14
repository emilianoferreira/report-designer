# Cierre de la Etapa 2 de remediación DGI

**30 de noviembre de 2026 · PR #12 · base de comparación `21136e4`.** Se completaron R-03, R-04 y R-05 para la e-Factura A4 y el e-Ticket de 80 mm. La aprobación digital de H-01 se conserva. La impresión física de H-01 sigue pendiente en ambos soportes. [Plan aprobado](PLAN_REMEDIACION_DGI.md) · [Hallazgos originales](AUDITORIA_DGI.md)

| Hallazgo | Evidencia original | Resultado al cierre |
|---|---|---|
| **H-03 · Corregido** | QR-04 seguía correcto al quitar la leyenda. En A4 de 25 artículos, la primera hoja perdía la leyenda. | La leyenda y el hash se verifican por hoja. Los dos PDF conservan ambos elementos debajo del QR. El CAE y su vencimiento aparecen sólo en la última hoja. |
| **H-04 · Corregido en el alcance ensayado** | Quitar la única razón social impresa en papel en blanco dejaba ID-01 pendiente en las dos recetas. | Con origen conocido y cobertura completa, la ausencia produce un fallo de ID-01 que identifica el valor esperado y propone reponerlo en la cabecera. |
| **H-05 · Corregido para los localizadores cotejados** | Varias referencias de posición apuntaban a la página anterior. Los controles de ajustes y notas mezclaban las zonas de datos y el apartado impreso. | El panel y la vista previa enlazan a la página impresa correspondiente del Formato CFE 25.2. Las referencias de ajustes y notas identifican el cuerpo impreso y la zona electrónica por separado. |

## Sello y paginación

QR-01, QR-02 y QR-03 conservan sus comprobaciones del símbolo, geometría y contenido codificado. QR-04 requiere que se lean debajo del QR una leyenda identificable y los seis primeros caracteres del hash, respetando mayúsculas y minúsculas del hash. Admite elementos separados y la combinación «Cód. Seg.: AAAAAA» en un mismo texto.

La página 84 permite abreviar la leyenda sin enumerar las grafías. Se adoptó «Cód. Seg.» como abreviatura verificable, con variantes explícitas de las palabras, acentuación, puntos y «de». «C.S.» queda pendiente de revisión y permite continuar. La ausencia comprobada de la leyenda o un hash visible inequívocamente incorrecto activan el bloqueo normativo existente en los escenarios probados. [Criterio de reconocimiento](../../src/app/features/template-designer/utils/security-legend.ts) · [Comparación con T-MUT original](RESULTADOS_PRUEBAS_DGI.md)

El paginador conserva las coordenadas relativas del QR, la leyenda asociada y el código en el pie de continuación. En el A4 de 25 artículos se verificó su presencia en ambas hojas mediante el informe por página, el texto extraído del PDF y la revisión visual. El e-Ticket produjo una página continua. [A4 de dos hojas](evidencia/etapa-2/a4-25.pdf) · [Rollo de 80 mm](evidencia/etapa-2/ticket-80-25.pdf) · [Cotejo por hoja](evidencia/etapa-2/cotejo-pdf.txt) · [Resultado original](evidencia/multipagina.log)

## Razón social y alcance del bloqueo

ID-01 compara el nombre y el domicilio con el origen e incluye el nombre comercial cuando el escenario lo aporta. Acepta la razón social visible en el campo declarado, en un literal equivalente de cabecera o en la fórmula probada que resuelve el nombre del emisor. La ausencia del nombre comercial opcional por sí sola permite imprimir.

Para confirmar una omisión, el evaluador exige un CFE y un perfil compatibles, operación local de régimen general, papel en blanco explícito y una superficie de impresión preparada e interpretable. Comprueba texto medido, conflictos, recursos, diagnósticos y contenido que pudiera contener una alternativa. Un gráfico no interpretable, un soporte preimpreso, un origen faltante o una equivalencia dudosa dejan la comprobación pendiente. Un salto de página sin resolver tampoco permite concluir una omisión. [Cobertura de texto](../../src/app/features/template-designer/utils/printed-text-coverage.ts) · [Evaluación de la página](../../src/app/features/template-designer/utils/rendered-fiscal-rules.ts)

La política de impresión sigue recibiendo el informe vigente del navegador. El cambio de decisión se concentra en los casos que ahora aportan evidencia suficiente para un fallo. Al quitar leyenda, alterar hash o quitar razón social en los controles positivos, el único bloqueo fue QR-04, QR-04 o ID-01, respectivamente. En ocho escenarios históricos de T-PAR, la comparación con `21136e4` arrojó idénticos bloqueos, decisión y número de páginas. Los ocho informes obsoletos pidieron refresco. [Decisiones comparadas](evidencia/etapa-2/paridad.txt)

## Inventario documental y pruebas

Se usó la [copia de auditoría del Formato CFE 25.2](evidencia/formato.pdf), SHA-256 `4624de44791edb7c7f687210958db3e2afe7b230f995e575588a78cc23f381c6`. T-DOC comprobó el número de página, la edición y los apartados en el propio PDF. La prueba de la proyección que usa el panel contrastó los fragmentos de página de los enlaces generados.

| Control de impresión | Página impresa | Zona de datos cuando corresponde |
|---|---:|---|
| Repetición, numeración y pie de continuación | 80 | — |
| Identificación de emisor y comprobante | 81 | — |
| Cuerpo, descuentos, recargos y referencias | 83 | Totales A, detalle B, ajustes globales D (60–63), referencias F (65–69) |
| Sello digital y datos de CAE | 84 | — |
| Adenda impresa | 85 | Anexo-adenda J (74) |

Las citas específicas de regímenes y excepciones sectoriales pendientes de cotejo conservan ese estado. En particular, REG-07 explicita que la mención de IVA mínimo en la página 83 resulta insuficiente para concluir sobre monotributo. [Matriz normativa](MATRIZ_NORMATIVA_DGI.md)

- **T-MUT y T-MULTI.** Pasaron 32 escenarios, 16 por receta, con estados esperados de QR-04 e ID-01, decisión de impresión y control de vigencia. Se probaron leyenda literal, abreviada, ambigua, combinada, ausente, preimpreso, hash incorrecto, razón social ausente, literales equivalentes, fórmula, gráfico, origen faltante, nombre comercial opcional y 25 artículos. [Resultados por caso](evidencia/etapa-2/mutaciones.txt)
- **Regresión.** Pasaron la compilación de producción, la política fiscal, el feedback local, la geometría histórica, la salida preparada y el contrato del servidor con timeout, cancelación y respuestas fuera de orden. Angular/Karma en Chrome 158 sobre Windows dio **627/628**. El único fallo fue la aserción de solapamiento del recuadro opaco de 2 × 2 px, ya reproducida en la base de la Etapa 1. [Ejecución](evidencia/etapa-2/regresion.txt) · [Control anterior](evidencia/etapa-1/regresion.txt)
- **H-01.** Se volvieron a exportar las cuatro muestras cortas y largas y se midieron 192 campos por hoja contando las repeticiones, incluida la leyenda recuperada en la primera hoja. Los mínimos digitales fueron 3,087 mm para el grupo de 3 mm y 2,073 mm para el grupo de 2 mm. Sigue pendiente el ensayo físico A4 y térmico al 100 %. [Mediciones](evidencia/etapa-2/tinta.tsv) · [Método y criterio físico](CIERRE_ETAPA_1.md)

Para reproducir los casos específicos desde la raíz, con Chrome, las dependencias del proyecto y pdfplumber:

```sh
node e2e/fiscal-profile/seal-issuer.cjs tmp/dgi-etapa2
python e2e/fiscal-profile/check-seal-pdf.py tmp/dgi-etapa2
```
