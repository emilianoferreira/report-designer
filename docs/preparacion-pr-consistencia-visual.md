# PR · Cierre de consistencia visual del Diseñador de Reportes

**Título propuesto** — Cerrar la estandarización visual y de interacción de Reportes, Etiquetas y Lotes

**Rama propuesta** — `codex/ui-consistencia-auditoria` hacia `codex/dgi-normative-design`, la rama de integración que contiene la línea base auditada.

## Alcance y cambios

- **Catálogos, diálogos y alta.** Patrones comunes de acciones, campos, formularios y estados. El borrado usa un diálogo nativo que aísla el fondo, inicia en «Cancelar» y devuelve el foco según el resultado.
- **Editores y diagnóstico.** Cabeceras que se acomodan cuando falta espacio, ancho fijo de Guardar, controles de zoom e iconos uniformes, inspectores con medidas mixtas identificables y paneles plegables. Las vistas previas comparten jerarquía. El resumen DGI conserva el estado visible y el acceso al detalle.
- **Selectores y Lotes.** El selector buscable usa Angular CDK 18.2.14 para posicionar la lista y conserva el valor durante búsqueda, paginación y reintento. Lotes ordena configuración, artículos y revisión. «Agregar» y «Agregado» reservan 98 px con códigos de distinta longitud.
- **Calibración.** Accesos agrupados por soporte. La vista previa comunica tamaño y escala al 100 %, asociados al botón de impresión.
- **Prevención.** El comando `test:ui` usa una compilación por corrida y deja evidencias en un directorio nuevo. Las baselines y los snapshots históricos de geometría y salida se conservan. El diff se limita a interfaz, sus pruebas y documentación.

## Resultados y evidencia

| Verificación | Resultado |
|---|---|
| Compilación y navegador | Pasaron la compilación y 17 comprobaciones de navegador sobre el build final. Se verificaron 1366 × 768, 1920 × 1080 y 2560 × 1440. Reportes también pasó de 74 px de desborde a cero en una ventana de 853 px CSS. |
| Angular | 630 de 631. Única excepción, el caso histórico `detects overlap when the same opaque border box is fully visible`. |
| NVDA 2026.3.2 y Chrome 158.0.8127.108 | 21 de 21 en diálogos, DGI y calibración. Se cotejaron los anuncios con foco o estado real de la interfaz. |
| Impresión y políticas | 33 páginas PDF idénticas píxel a píxel a 120 ppp. HTML A4 y térmico de Lotes idéntico en las tres resoluciones. Ocho escenarios fiscales conservaron decisiones, bloqueos, páginas y tratamiento de resultados desactualizados. |
| Integración de Etiquetas | Pasó la prueba existente de UI con APIs NestJS y .NET y PostgreSQL aislado. Incluyó creación, apertura como lector, cambio de lista, impresión térmica y exportación HTML. |

[Informe de cierre](cierre-consistencia-visual.md) · [Comparativas](evidencia-consistencia-visual/comparativas.md) · [Resultados del build](evidencia-consistencia-visual/resultados.json) · [Transcripción de NVDA](evidencia-consistencia-visual/validacion-nvda-final.md)

La repetición desde los commits preparados produjo la misma huella de build y los mismos resultados por suite. [Registro de reproducción para auditoría](evidencia-consistencia-visual/repeticion-auditoria.json)

## Referencias de revisión

| Referencia | Identificador |
|---|---|
| Integración auditada y base de esta rama | `2336f116071224be025611d8e4815b4a6618a208` |
| Último commit publicado en la rama de la intervención al empezar | `79f70b8fe2e6d66554944be1f3db9aac2831c217` |
| Árbol Git que comparten ambos commits | `bddcd579804c7cf6f6be7da81cab47fa178474d8` |
| Referencia de la política fiscal | `21136e45e25320d106c8ab6b6894adb7ae5ae1a0` |
| Último commit de código y pruebas antes del archivo de auditoría | `54666569ca12df054cf18b85df7b752fbdf43513` |
| SHA-256 del build final evaluado con NVDA | `92b4753d6eaa7bea9340c1ab19ba1c3d9bfee52bfb9b9661281ac186f1cb4103` |

```powershell
git rev-parse HEAD
git log --oneline 2336f116071224be025611d8e4815b4a6618a208..HEAD
git diff --stat 2336f116071224be025611d8e4815b4a6618a208..HEAD
```

## Reproducción

Desde la raíz, con Node 22 y Google Chrome instalados. Los directorios de salida deben ser nuevos. Para Karma en Windows, configurá `CHROME_BIN` con la ruta local del ejecutable si el lanzador no la detecta.

```powershell
npm ci
New-Item -ItemType Directory -Path tmp -Force
New-Item -ItemType Directory -Path tmp/ui-referencia-fiscal
git archive --format=tar --output=tmp/ui-referencia-fiscal/base.tar 21136e45e25320d106c8ab6b6894adb7ae5ae1a0 src contracts tsconfig.json
tar -xf tmp/ui-referencia-fiscal/base.tar -C tmp/ui-referencia-fiscal
npm run test:ui -- tmp/ui-verificacion-auditoria tmp/ui-referencia-fiscal
```

La prueba de integración adicional usa las compilaciones locales de NestJS y .NET y la dependencia de desarrollo `embedded-postgres` del servidor. Se ejecutó con `node e2e/price-labels/backend-demo.mjs` apuntando al mismo build de navegador en `dist/zureo-report-designer/browser`. [Log de integración](evidencia-consistencia-visual/registros/backend-demo.log)

La comprobación con NVDA requiere Windows y Chrome visible. Usá los recorridos de [la transcripción](evidencia-consistencia-visual/validacion-nvda-final.md) como protocolo, incluidos la confirmación de borrado con error simulado, el CFE de ejemplo sin sello QR y la calibración A4 y térmica.

## Limitaciones y pendientes

- Angular conserva el fallo histórico de solapamiento y el build emite avisos de presupuesto CSS y dependencias CommonJS.
- El registro de aceptación de uso de DGI R-07, la medición física H-01 en A4 y térmica de 80 mm, y la ejecución del z-code en un entorno real de Zureo siguen pendientes.
- La rama queda preparada para auditoría independiente. La apertura del PR, su publicación y cualquier merge se tratarán por separado.

## Selección de evidencia

Se archivaron 74 capturas originales seleccionadas, sus SHA-256, inventarios, mediciones, resultados, extractos de Angular, paridad y anuncios de NVDA junto con la correspondiente descripción. Los extractos identifican el fallo y el total, y se quitaron secuencias de terminal y rutas de usuario de los logs portables. Los responsables de revisión pueden reproducir los demás estados con el comando anterior.

Los builds, las capturas de trabajo, los PDF y rasterizados intermedios, los perfiles de Chrome, el ejecutable portátil de NVDA y sus logs crudos quedaron fuera de Git. Se conservaron localmente y fuera de los commits los tres PDF de `output/pdf/` y `outputs/calibracion-fisica-zureo/calibracion-fisica.xlsx`, anteriores a la intervención. La revisión encontró dos aserciones de la prueba de integración que todavía esperaban un identificador en el control buscable. La comprobación ahora valida el identificador por URL y el nombre visible en el control.
