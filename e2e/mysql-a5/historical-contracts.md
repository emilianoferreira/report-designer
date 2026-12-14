# Correspondencia de los 18 casos históricos con MySQL

La columna de origen apunta a la revisión inicial del PR #17. La columna MySQL enlaza la verificación HTTP ejecutada por A5 dentro de `npm run test:mysql`. El resultado individual queda en `historical` de `e2e/test-results/mysql-a5-*/report.json`. Los códigos de empresa A y B corresponden a sesiones distintas. Las pruebas no importan código de NestJS.

| Origen en e17c8fe | MySQL | Contrato |
|---|---|---|
| [templates:28](https://github.com/emilianoferreira/report-designer/blob/e17c8fe57c949c7c9dba5a37ce596a2bafa05c6c/server/test/templates.e2e-spec.ts#L28) | [T01](historical-contracts.mjs#L40) | Lista por empresa con ID, nombre y empresa. T02 se ejecuta primero para evitar una lista vacía. |
| [templates:50](https://github.com/emilianoferreira/report-designer/blob/e17c8fe57c949c7c9dba5a37ce596a2bafa05c6c/server/test/templates.e2e-spec.ts#L50) | [T02](historical-contracts.mjs#L31) | Alta 201, identidad, nombre, empresa, versión 1 y diseño. |
| [templates:74](https://github.com/emilianoferreira/report-designer/blob/e17c8fe57c949c7c9dba5a37ce596a2bafa05c6c/server/test/templates.e2e-spec.ts#L74) | [T03](historical-contracts.mjs#L48) | Lectura por ID, nombre y descripción. |
| [templates:84](https://github.com/emilianoferreira/report-designer/blob/e17c8fe57c949c7c9dba5a37ce596a2bafa05c6c/server/test/templates.e2e-spec.ts#L84) | [T04](historical-contracts.mjs#L54) | Actualización de metadatos y versión 2. |
| [templates:95](https://github.com/emilianoferreira/report-designer/blob/e17c8fe57c949c7c9dba5a37ce596a2bafa05c6c/server/test/templates.e2e-spec.ts#L95) | [T05](historical-contracts.mjs#L61) | Guardado del diseño y versión 3. |
| [templates:117](https://github.com/emilianoferreira/report-designer/blob/e17c8fe57c949c7c9dba5a37ce596a2bafa05c6c/server/test/templates.e2e-spec.ts#L117) | [T06](historical-contracts.mjs#L69) | Copia con ID nuevo, nombre, versión 1 y empresa. |
| [templates:132](https://github.com/emilianoferreira/report-designer/blob/e17c8fe57c949c7c9dba5a37ce596a2bafa05c6c/server/test/templates.e2e-spec.ts#L132) | [T07](historical-contracts.mjs#L76) | Borrado del original y lectura 404. |
| [templates:143](https://github.com/emilianoferreira/report-designer/blob/e17c8fe57c949c7c9dba5a37ce596a2bafa05c6c/server/test/templates.e2e-spec.ts#L143) | [T08](historical-contracts.mjs#L80) | Borrado de la copia con respuesta 200 vacía. |
| [templates:151](https://github.com/emilianoferreira/report-designer/blob/e17c8fe57c949c7c9dba5a37ce596a2bafa05c6c/server/test/templates.e2e-spec.ts#L151) | [T09](historical-contracts.mjs#L81) | UUID de molde inexistente devuelve 404. |
| [invoices:38](https://github.com/emilianoferreira/report-designer/blob/e17c8fe57c949c7c9dba5a37ce596a2bafa05c6c/server/test/invoices.e2e-spec.ts#L38) | [I01](historical-contracts.mjs#L83) | Empresa A, tres o más comprobantes y campos de resumen. |
| [invoices:55](https://github.com/emilianoferreira/report-designer/blob/e17c8fe57c949c7c9dba5a37ce596a2bafa05c6c/server/test/invoices.e2e-spec.ts#L55) | [I02](historical-contracts.mjs#L88) | Empresa B, al menos un comprobante. |
| [invoices:67](https://github.com/emilianoferreira/report-designer/blob/e17c8fe57c949c7c9dba5a37ce596a2bafa05c6c/server/test/invoices.e2e-spec.ts#L67) | [I03](historical-contracts.mjs#L92) | Venta contado, estructura, empresa, UYU, consumidor final, líneas, impuestos, importes y banderas. |
| [invoices:139](https://github.com/emilianoferreira/report-designer/blob/e17c8fe57c949c7c9dba5a37ce596a2bafa05c6c/server/test/invoices.e2e-spec.ts#L139) | [I04](historical-contracts.mjs#L115) | Crédito, contacto, cuatro o más líneas y clasificación. |
| [invoices:157](https://github.com/emilianoferreira/report-designer/blob/e17c8fe57c949c7c9dba5a37ce596a2bafa05c6c/server/test/invoices.e2e-spec.ts#L157) | [I05](historical-contracts.mjs#L122) | Descuento global con porcentaje e importe positivos. |
| [invoices:172](https://github.com/emilianoferreira/report-designer/blob/e17c8fe57c949c7c9dba5a37ce596a2bafa05c6c/server/test/invoices.e2e-spec.ts#L172) | [I06](historical-contracts.mjs#L128) | USD, símbolo, tipo de cambio y redondeo. |
| [invoices:191](https://github.com/emilianoferreira/report-designer/blob/e17c8fe57c949c7c9dba5a37ce596a2bafa05c6c/server/test/invoices.e2e-spec.ts#L191) | [I07](historical-contracts.mjs#L136) | Razón social y RUT de la empresa B. |
| [invoices:205](https://github.com/emilianoferreira/report-designer/blob/e17c8fe57c949c7c9dba5a37ce596a2bafa05c6c/server/test/invoices.e2e-spec.ts#L205) | [I08](historical-contracts.mjs#L141) | UUID de comprobante inexistente devuelve 404. |
| [invoices:213](https://github.com/emilianoferreira/report-designer/blob/e17c8fe57c949c7c9dba5a37ce596a2bafa05c6c/server/test/invoices.e2e-spec.ts#L213) | [I09](historical-contracts.mjs#L142) | Campos de InvoiceData, invoice y Numero que lee el renderizador. |

Se conservan por separado los controles de seguridad y la comparación completa de los comprobantes con las referencias fijas. Las incidencias [G1-01, G1-02 y G1-03](../../docs/consolidacion/g1-linea-base.md) siguen abiertas.
