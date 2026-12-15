# G1 · Línea base funcional del Diseñador de Reportes

**14 de diciembre de 2026 · Primer PR de consolidación MySQL y pruebas.** La referencia es [`550bf52`](https://github.com/emilianoferreira/report-designer/commit/550bf52d1744ac7c4098aeb8e9555f6d6d179576), después de integrar #12, #15 y #16. G1 caracteriza la versión existente. La equivalencia de datos de G2 y la independencia de las pruebas de G3 siguen pendientes.

## Cómo interpretar los resultados

El [registro de evidencia](g1-evidencia.json) conserva resultados, identificadores de ejecución y huellas de las referencias. Los identificadores permiten localizar los originales en el equipo de prueba. Las carpetas de ejecución son privadas y no se deben publicar completas. Pueden contener sesiones, material de autenticación y copias de bases sintéticas.

En las siguientes etapas comparar el **comportamiento** de cada fila de la matriz. Un total de pruebas igual puede ocultar casos perdidos. Toda diferencia nueva en permisos, contratos, persistencia, salida o recuperación detiene el avance hasta explicarla y volver a verificarla. Conservar el primer resultado de cada incidencia aunque la repetición pase.

## Resultados sobre 550bf52

**G1 queda documentado con tres incidencias abiertas.** La línea base incluye ejecuciones fallidas y parciales. No acredita la aceptación de una migración.

| Ejecución | Resultado observado |
|---|---|
| Compilación y etiquetas | .NET Release sin errores ni avisos, 161 comprobaciones aprobadas. NestJS y Angular compilaron. Angular emitió seis avisos de presupuesto SCSS y dos de CommonJS (jsbarcode y qrcode). |
| Regresión visual | 18 de 19 controles con salida 0 en el recorrido que cubre 1366×768, 1920×1080 y 2560×1440. Angular falló en 1 de 631 pruebas (G1-01). El ejecutor global devolvió 0 por su tratamiento del fallo histórico. Referencia fiscal de G0 en `run-2Ov31f/baseline`. |
| DGI | Salida 1. Pasaron los ocho casos de paridad, geometría, HTML, paginación, PDF, sesión y contratos previos a T-MY-FIX. Falló el alta en ese último recorrido (G1-02). Solo T-MY-FIX se repitió en una base nueva y pasó sin cambios. |
| MySQL A6 | Salida 0. A4 completó 45 comprobaciones, A5 completó 34 y comparó HTML, PNG y páginas de PDF para A4 y ticket. A6 completó 10 controles, incluidos QR, etiquetas y conflicto entre pestañas. |
| Etapa 10 | Plan, HTTPS, seguridad (345 solicitudes entre dos servidores) y 18 pruebas NestJS aprobados. Restauración aprobada. Salida final 1 por Playwright sobre .NET (28 de 31, sin omisiones ni reintentos exitosos, G1-03). |

La restauración cifrada en PostgreSQL 16 verificó esquema y contenido de 15 tablas, incluida la de control, con 89 filas. Se rechazaron una copia corrupta y un destino ocupado. Se comprobaron el mantenimiento, la revocación de sesiones, la integridad del origen y la conservación de escrituras posteriores al respaldo al cambiar de servidor. Este ensayo solo cubre recuperación en PostgreSQL.

## Matriz de trazabilidad

| Comportamiento que debe sobrevivir | Referencias actuales | Criterio para la comparación posterior |
|---|---|---|
| Identidad y sesión | A4, `stage8/check-security.mjs`, `stage8/tests/auth.spec.ts` | Login, sesión opaca, CSRF, límites compartidos, expiración, rotación al cambiar empresa, revocación, logout y rechazo de usuarios inactivos. |
| Autorización | A4–A6, etapas 0 y 8 | Editor y lector, empresa de sesión, 401/403/404, relaciones ajenas y ausencia de cambios ante un rechazo. Sin retorno a almacenamiento local. |
| Moldes | 9 casos de `server/test/templates.e2e-spec.ts`, etapas 0, 2 y 3, A5–A6 | Crear, listar, consultar, editar metadatos y diseño, duplicar, reabrir y borrar. Conservar UUID, tipo, versión, empresa, campos abiertos y DELETE 200 vacío. |
| Concurrencia | A5, `price-labels/concurrency-api.mjs`, `report-save-conflicts.mjs` | Dos instancias, guardado contra borrado, 400/409, escritura antigua sin cabecera, protección de borrador, copia y recarga entre pestañas. |
| Comprobantes | 9 casos de `server/test/invoices.e2e-spec.ts`, etapas 0 y 4, A1–A2 y A5 | Cinco comprobantes, nulos, fechas y zonas, importes y precisión, descuentos, moneda, redondeos, líneas e impuestos. Comparar también el resultado del renderizador con datos HTTP. |
| Reportes y etiquetas | A6, `stage0/tests/editor-roundtrip.spec.ts`, `tests/full-flow.spec.ts`, Angular | Separación de catálogos, tipo de comprobante, diseño, guardado con revisión, recarga desde otro navegador y vista previa. El recorrido antiguo de Playwright requiere NestJS y adaptación de sesión. |
| Preparación de lotes | `tests/LabelPrinting`, `e2e/price-labels/` y recorrido visual | Demo por empresa, Principal y Mayorista, búsqueda, paginación, cantidades, precios, revisión, HTML e impresión. Mantener Disabled fuera de los entornos permitidos. El catálogo Demo es independiente de la tabla de artículos. |
| Salida y DGI | `fiscal-profile/`, `report-guided-*.mjs`, `wysiwyg/`, `ui-*.cjs` | Geometría, HTML preparado, paginación y PDF, dictamen parcial, QR, deshacer/rehacer, indisponibilidad y vigencia. Conservar la referencia fiscal `21136e4` y las capturas originales. |
| Arranque, proxy y HTTPS | Etapas 1 y 5–9 | Compilación, SPA, salud, TLS, certificados inválidos, cookies seguras y rechazo de escrituras HTTP. Separar la seguridad de la mera alternancia de servidores. |
| Continuidad y recuperación | `study-verify.mjs`, A4, etapas 9 y 10 | Mismos moldes y versiones tras reinicio. Probar mantenimiento, respaldo cifrado, rechazo de copia corrupta y destino ocupado, restauración independiente, permisos y sesiones revocadas. |

### Dependencias que condicionan la lectura

- Angular usa el proxy .NET por defecto. La API selecciona PostgreSQL salvo configuración explícita de MySQL. El laboratorio usa MySQL con TLS. El Compose de despliegue todavía necesita ambos servidores y PostgreSQL.
- A6 invoca A5 y A4. A5 usa PostgreSQL y NestJS como referencia mediante `concurrency-api.mjs`. A4 y el recorrido fiscal importan utilidades de etapa 8 que cargan Ajv y el aprovisionador vinculado a `server/`. Una ejecución aprobada no demuestra independencia.
- Las etapas 8–10 comparten `support/run-isolated.mjs`. La etapa 10 incluye HTTPS, seguridad y recuperación, con PostgreSQL. Los alias npm de etapa 8 no son verificaciones independientes. La comparación entre motores y el retorno a NestJS son históricos una vez preservados los casos de negocio.
- La regresión visual utiliza HTTP simulado. A6 y el recorrido guiado de DGI utilizan sesiones y MySQL reales con datos sintéticos. La vista previa del editor usa ejemplos locales. A5 compara por separado la salida de comprobantes reales de prueba.

## Incidencias que preceden a la consolidación

### G1-01 · Superposición de una caja opaca

En Windows con Chrome Headless 159, Angular devolvió código 1 con **630 éxitos de 631**. Caso exacto `Rendered layout and painted content detects overlap when the same opaque border box is fully visible`, [aserción original](../../src/app/features/template-designer/utils/rendered-layout-inspector.spec.ts#L58). Se esperaba verdadero y se obtuvo falso para la caja visible de 2 × 2 px. La comprobación se incorporó en `016c39a`. Hay antecedentes en el [cierre de DGI](../auditoria-dgi/CIERRE_ETAPA_1.md) y el [cierre visual](../cierre-consistencia-visual.md).

El ejecutor visual reconoce este único fallo por nombre. Su salida global puede ser satisfactoria aun cuando Karma falla. Revisar el código individual y el extracto de Angular. Mantener la expectativa original. Si otro caso falla o se omite, investigarlo de forma independiente.

### G1-02 · Alta aceptada sin apertura del editor

En G0, sobre el árbol integrado de #12 y #15, `run-OT7hte/T-MY-FIX.log` registró POST 201 y, tras 5 segundos, el navegador en `/templates` en lugar de `/designer/{id}`. Dos lecturas del catálogo estaban en curso al iniciar el POST. La repetición completa `run-2Ov31f` pasó sin cambios. Existe un [antecedente en R-09](../auditoria-dgi/ETAPA_5_R09.md#L11). Los errores de transporte TLS también descritos allí son una incidencia distinta.

El [almacenamiento](../../src/app/features/template-designer/services/template-storage.service.ts#L25) reemplaza la lista durante la carga y agrega el nuevo molde tras el POST. La [ruta](../../src/app/app.routes.ts#L10) espera la carga inicial y el [editor](../../src/app/features/template-designer/components/designer-page/designer-page.component.ts#L126) vuelve al catálogo si el ID no está en memoria. Por eso hay que comprobar por separado el registro en el servidor y la ruta final. Una respuesta 201 por sí sola no prueba el recorrido completo.

Ante un alta sin transición, comprobar el ID devuelto con la misma sesión y recargar el catálogo antes de repetir la creación. Registrar orden de respuestas, estado del listado y ruta final. No ampliar tiempos de espera ni aceptar como correcto quedarse en el catálogo.

**Reproducción en G1.** La ejecución completa de DGI `run-4Obj83` falló en T-MY-FIX. En la traza de la API se iniciaron tres GET de catálogo antes del POST de alta. El POST terminó en 201 antes de que finalizaran los tres GET en 200. A los 5 s el navegador estaba en `/templates`. A6 completó el recorrido sin ese fallo. Las dos suites coincidieron en el tiempo usando bases distintas.

Para separar la persistencia de la navegación se hicieron cuatro altas alternadas en otra instancia A4 con MySQL, API .NET y Angular reales. En Playwright, con sesión de editor, recargar `/templates` en cada intento y usar «Nuevo molde» con un nombre único y el perfil A4.

| Condición | HTTP POST y lectura posterior por ID | Ruta observada |
|---|---|---|
| Esperar el botón visible y la desaparición de «Cargando moldes…» | 2/2 con 201 y 200, mismo nombre | 2/2 en el editor |
| Retener dos respuestas GET del listado ya obtenidas del servidor y entregarlas 300 ms después de terminar el POST | 2/2 con 201 y 200, mismo nombre | 2/2 pasaron por el editor y volvieron al catálogo |

Solo se demoró la entrega de los GET mediante `route.fetch()` y `route.fulfill({response})`. El POST siguió su curso normal. Se observó la URL del ID y se volvió a leer la ruta 400 ms después. El orden de entrega basta para reproducir el síntoma. Estos cuatro ensayos no estiman su frecuencia en uso normal. Una comprobación que solo observe la primera transición al editor puede pasar aunque después se vuelva al catálogo. El defecto queda abierto.

### G1-03 · Tres fallos de visibilidad en la copia restaurada

En la primera pasada de Playwright sobre .NET, los tres casos encontraron el texto esperado en `.text-element`, pero el elemento seguía oculto al vencer los 10 segundos. Se observaron sobre el código original de G1. Se desconoce cuándo se introdujeron.

- [Reapertura de A4 y ticket de 80 mm](https://github.com/emilianoferreira/report-designer/blob/08ead330c5716e3a7d21f0d1733f1ad6f2004e89/e2e/stage0/tests/editor-roundtrip.spec.ts#L54). Pasaron el guardado y las comprobaciones de API y SQL. Al abrir en otro navegador falló la visibilidad. Quedaron sin ejecutar las comprobaciones posteriores de vista previa y exportación de ambos casos.
- [Sesión vencida](https://github.com/emilianoferreira/report-designer/blob/08ead330c5716e3a7d21f0d1733f1ad6f2004e89/e2e/stage8/tests/auth.spec.ts#L99). Se observaron el 401, el aviso y el botón habilitado. Falló la visibilidad del borrador antes de las verificaciones finales de SQL y almacenamiento local.

La captura A4 muestra el texto en el lienzo. Al estar lista la superficie, [el lienzo activa overlayOnly](../../src/app/features/template-designer/components/design-canvas/design-canvas.component.html#L309) y [el estilo oculta el contenido de esa capa](../../src/app/features/template-designer/components/element-renderer/element-renderer.component.scss#L281). El selector podría estar comprobando una capa distinta de la visible. Falta confirmar la causa en cada caso. Se conservaron las aserciones. El ejecutor se detuvo antes de las pasadas de Playwright con NestJS y de retorno a .NET.

### Otros antecedentes

El paso omitido para abrir Control DGI al duplicar se corrigió en `360cecb` antes de G1. El fallo de restauración del QR no cuenta como excepción vigente. Se mantienen separados los avisos de compilación, el registro de uso R-07 y el ensayo físico H-01 pendientes. El PDF y la impresión interceptada no acreditan medidas físicas.

## Repetición sobre el commit de referencia

Usar un checkout limpio de `550bf52`, Node 22 y los locks de raíz y `server/`. Instalar con `npm ci` y `npm ci --prefix server`. Usar Chrome, SDK .NET 10, Python con pdfplumber y pypdfium2 y Docker. En Windows mantener WSL activo. Para reproducir el ensayo HTTPS se necesitan Linux, Chromium de Playwright, OpenSSL, certutil y age. Los comandos suponen la raíz del repositorio, salvo el bloque de .NET. Ejecutar por separado para evitar competencia por recursos. No reutilizar los directorios de salida.

```powershell
Push-Location backend-dotnet
dotnet restore ReportDesigner.slnx --locked-mode
dotnet build ReportDesigner.slnx -c Release --no-restore
dotnet run --project tests/LabelPrinting -c Release --no-build
Pop-Location
npm run test:dgi
npm --prefix server run build
node e2e/mysql-a6/run.mjs
node e2e/stage10/check-plan.mjs
```

Si Python no está en PATH, definir `DGI_PYTHON` con la ruta del intérprete. El comando DGI compila Angular, la API y el aprovisionador, y extrae `21136e4` antes de probar. Comprobar las compilaciones antes de ejecutar A6. Para repetir solo el último caso fiscal usar `node e2e/fiscal-profile/mysql-guided.mjs`. Para el recorrido visual, sustituir los dos argumentos por una salida inédita y el subdirectorio `baseline` de la ejecución DGI.

```powershell
npm run test:ui -- tmp/salida-nueva tmp/dgi-r08/run-ID/baseline
```

En Linux/WSL ejecutar `node e2e/stage10/run.mjs` desde la raíz con el contexto Docker local. Esta etapa incluye las guardas de revisión, los contenedores y la restauración de prueba. No usar secretos del laboratorio o de producción. Conservar las salidas por intento. Evitar los comandos de reinicialización, grabación de snapshots y limpieza global. La persistencia en el volumen personal de estudio queda fuera del ensayo. El antecedente de reinicio se conserva en [la verificación del laboratorio](../study-verification.md).
