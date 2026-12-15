# Mapa de Arquitectura — Zureo Report Designer

## 1. Visión general

Angular usa /api en el mismo origen. En desarrollo el proxy apunta a ASP.NET Core y en Docker lo hace Nginx. La API autentica la sesión, valida CSRF y controla el acceso por empresa. Ver el [diagrama y arranque](README.md) y la [recuperación](deployment/G6.md).

## 2. Tabla maestra: feature → archivo

**Frontend**

| Feature | Archivo | Que hace |
|---|---|---|
| Rutas Angular | [`src/app/app.routes.ts`](./src/app/app.routes.ts) | `/templates`, `/designer/:id` |
| Listar moldes | [`src/app/features/template-designer/components/template-list/template-list.component.ts`](./src/app/features/template-designer/components/template-list/template-list.component.ts) | Grid + acciones (abrir, duplicar, eliminar) |
| Crear/editar molde (form) | [`src/app/features/template-designer/components/mold-form/mold-form.component.ts`](./src/app/features/template-designer/components/mold-form/mold-form.component.ts) | Dialogo para metadatos del molde |
| Pagina del editor | [`src/app/features/template-designer/components/designer-page/designer-page.component.ts`](./src/app/features/template-designer/components/designer-page/designer-page.component.ts) | Layout: toolbox + canvas + properties |
| Canvas A4 | [`src/app/features/template-designer/components/design-canvas/design-canvas.component.ts`](./src/app/features/template-designer/components/design-canvas/design-canvas.component.ts) | Superficie de diseno con secciones header/detail/footer |
| Render de elemento | [`src/app/features/template-designer/components/element-renderer/element-renderer.component.ts`](./src/app/features/template-designer/components/element-renderer/element-renderer.component.ts) | Vista en canvas para cada tipo (text, image, line, rect, etc.) |
| Template HTML del renderer | [`src/app/features/template-designer/components/element-renderer/element-renderer.component.html`](./src/app/features/template-designer/components/element-renderer/element-renderer.component.html) | Markup por tipo de elemento |
| Toolbox | [`src/app/features/template-designer/components/toolbox/toolbox.component.ts`](./src/app/features/template-designer/components/toolbox/toolbox.component.ts) | Paleta de herramientas (botones por tipo) |
| Properties panel | [`src/app/features/template-designer/components/properties-panel/properties-panel.component.ts`](./src/app/features/template-designer/components/properties-panel/properties-panel.component.ts) | Editor de propiedades del elemento seleccionado |
| Vista previa | [`src/app/features/template-designer/components/preview/preview.component.ts`](./src/app/features/template-designer/components/preview/preview.component.ts) | Iframe con HTML final (datos reales o sample) |
| Estado global | [`src/app/features/template-designer/services/template-state.service.ts`](./src/app/features/template-designer/services/template-state.service.ts) | `BehaviorSubject<ReportTemplate>` + addElement/update/remove/duplicate/reorder |
| Seleccion multi | [`src/app/features/template-designer/services/selection.service.ts`](./src/app/features/template-designer/services/selection.service.ts) | `selectedElements$`, toggle, shift, active section |
| Persistencia | [`src/app/features/template-designer/services/template-storage.service.ts`](./src/app/features/template-designer/services/template-storage.service.ts) | API autenticada |
| Template → HTML | [`src/app/features/template-designer/services/html-renderer.service.ts`](./src/app/features/template-designer/services/html-renderer.service.ts) | Genera HTML/CSS para preview y export |
| Cliente HTTP | [`src/app/core/services/api.service.ts`](./src/app/core/services/api.service.ts) | Wrapper de `HttpClient` |
| Modelo de datos | [`src/app/core/models/template.model.ts`](./src/app/core/models/template.model.ts) | Todas las interfaces (ReportTemplate, TemplateElement, DataSourceConfig, …) |
| Sample data del preview | [`src/app/features/template-designer/data/sample-invoice.ts`](./src/app/features/template-designer/data/sample-invoice.ts) | Factura mock para cuando no hay backend |
| Template por defecto | [`src/app/features/template-designer/data/default-template.ts`](./src/app/features/template-designer/data/default-template.ts) | Layout A4 inicial |
| Conversion mm/px | [`src/app/features/template-designer/utils/coordinate-utils.ts`](./src/app/features/template-designer/utils/coordinate-utils.ts) | `mmToPx`, `pxToMm`, snap, constrain |
| Factory de elementos | [`src/app/features/template-designer/utils/element-factory.ts`](./src/app/features/template-designer/utils/element-factory.ts) | `createElement`, `cloneElement`, defaults |
| Evaluador de expresiones | [`src/app/features/template-designer/utils/expression-evaluator.ts`](./src/app/features/template-designer/utils/expression-evaluator.ts) | Evaluacion segura para formulas |
| Guard unsaved | [`src/app/features/template-designer/guards/unsaved-changes.guard.ts`](./src/app/features/template-designer/guards/unsaved-changes.guard.ts) | Confirmacion al salir con cambios |
| Proxy dev → API .NET | [`proxy.conf.cjs`](./proxy.conf.cjs) | `/api` → `127.0.0.1:5080` o ASPNETCORE_API_URL |
| API ASP.NET Core | [`backend-dotnet/README.md`](./backend-dotnet/README.md) | Mapa de capas, controladores, persistencia y pruebas de paridad |
| Docker G5 | [Perfiles](./deployment/G5.md) | Angular/Nginx, ASP.NET Core y MySQL local o externo. Gateway HTTPS con MySQL externo |
| Proxy de producción | [`deployment/nginx/default.conf.template`](./deployment/nginx/default.conf.template) | /api, SPA, caché, readiness y destino api-dotnet:8080 |

**Datos y pruebas**

| Área | Referencia | Comando |
|---|---|---|
| MySQL | [Esquema y semillas](database/mysql/) | `npm run study:up` para el laboratorio preparado |
| API y navegador | [Casos históricos](e2e/mysql-a5/historical-contracts.md) | `npm run test:mysql` |
| Unit frontend (Karma) | `src/**/*.spec.ts` (~10 archivos) | `npm test` |
| E2E navegador (Playwright) | [`e2e/tests/full-flow.spec.ts`](./e2e/tests/full-flow.spec.ts) | `npm run test:e2e` |
| Config Playwright | [`e2e/playwright.config.ts`](./e2e/playwright.config.ts) | — |

---

## 3. Mapa del frontend (`src/app/`)

```
src/app/
├── app.routes.ts            # Rutas: /templates, /designer/:id
├── app.config.ts            # Providers (HttpClient, router, animations)
├── app.component.ts         # Shell
│
├── core/
│   ├── models/
│   │   └── template.model.ts    # ReportTemplate, TemplateElement (union 8 tipos),
│   │                            # TemplateSections, DataSourceConfig, etc.
│   └── services/
│       └── api.service.ts       # Wrapper HttpClient (get/post/put/delete)
│
└── features/template-designer/
    ├── components/
    │   ├── template-list/       # Grid de moldes con acciones
    │   ├── mold-form/           # Crear/editar metadatos
    │   ├── designer-page/       # Layout del editor (toolbox + canvas + props)
    │   ├── design-canvas/       # Superficie A4 con secciones
    │   ├── element-renderer/    # Visual de cada TemplateElement en el canvas
    │   ├── toolbox/             # Paleta de herramientas
    │   ├── properties-panel/    # Editor de propiedades del seleccionado
    │   └── preview/             # Iframe con HTML final
    │
    ├── services/
    │   ├── template-state.service.ts    # BehaviorSubject<ReportTemplate>
    │   │                                # addElement, updateElement, removeElement,
    │   │                                # duplicateElement, reorderElement, undo/redo
    │   ├── selection.service.ts          # selectedElements$, toggle, shift, section
    │   ├── template-storage.service.ts   # load/save con API autenticada
    │   └── html-renderer.service.ts      # renderTemplate(template, data) → string HTML
    │
    ├── utils/
    │   ├── coordinate-utils.ts           # mmToPx, pxToMm, snapToGrid, constrainToPage
    │   ├── element-factory.ts            # createElement, cloneElement, defaults
    │   └── expression-evaluator.ts       # Evaluacion segura de formulas
    │
    ├── data/
    │   ├── default-template.ts           # Template A4 inicial
    │   └── sample-invoice.ts             # InvoiceData mock para preview
    │
    └── guards/
        └── unsaved-changes.guard.ts      # Confirmacion al salir con cambios
```

### Tipos de elemento soportados
Definidos en `template.model.ts` como union `TemplateElement`:
`text`, `dataField`, `formula`, `image`, `line`, `rectangle`, `qrCode`, `barcode` (mas shapes: ellipse, triangle, diamond).

---


## 4. Backend

[ASP.NET Core](backend-dotnet/README.md) expone el [contrato HTTP autenticado](contracts/openapi.auth.json). Los controladores de [Api](backend-dotnet/src/ReportDesigner.Api/) usan los contratos de [Application](backend-dotnet/src/ReportDesigner.Application/) y los adaptadores de [Infrastructure](backend-dotnet/src/ReportDesigner.Infrastructure/).

## 5. Persistencia

[MySQL 8.4](database/mysql/README.md) almacena documentos, identidades y sesiones. El constructor de facturas se ejecuta en .NET. El perfil de estudio sigue separado de los ensayos sintéticos.

## 6. Pruebas

Ver [comandos y requisitos](README.md) y [pruebas de interfaz](e2e/ui-check.cjs). Playwright usa una sesión autenticada sobre datos sintéticos.

## 7. Recetario — "¿Como edito X?"

### Agregar un nuevo tipo de elemento
1. [`src/app/core/models/template.model.ts`](./src/app/core/models/template.model.ts) — agregar interface + extender union `TemplateElement`.
2. [`src/app/features/template-designer/utils/element-factory.ts`](./src/app/features/template-designer/utils/element-factory.ts) — agregar caso en `createElement` con defaults.
3. [`src/app/features/template-designer/components/element-renderer/element-renderer.component.html`](./src/app/features/template-designer/components/element-renderer/element-renderer.component.html) — agregar bloque `@switch/@case` para el render visual.
4. [`src/app/features/template-designer/services/html-renderer.service.ts`](./src/app/features/template-designer/services/html-renderer.service.ts) — agregar salida HTML para el tipo.
5. [`src/app/features/template-designer/components/properties-panel/properties-panel.component.ts`](./src/app/features/template-designer/components/properties-panel/properties-panel.component.ts) — editor de propiedades.
6. [`src/app/features/template-designer/components/toolbox/toolbox.component.ts`](./src/app/features/template-designer/components/toolbox/toolbox.component.ts) — boton en la paleta.

### Agregar un endpoint al backend
1. Registrar la ruta y sus DTO en ReportDesigner.Api y actualizar el contrato.
2. Implementar el caso de uso y la persistencia respetando el aislamiento por empresa.
3. Cubrir acceso autorizado, denegación y persistencia en las pruebas MySQL.
4. [`src/app/core/services/api.service.ts`](./src/app/core/services/api.service.ts) — metodo cliente.

### Agregar una entidad/tabla
Actualizar el esquema MySQL, su mapeo y los datos sintéticos. Filtrar por empresa y comprobar la autorización con dos empresas.

### Cambiar el JSON que consume el preview
- Revisar [las consultas de facturación](backend-dotnet/src/ReportDesigner.Infrastructure/Invoices/).
- Ajustar los tipos correspondientes en [`src/app/core/models/template.model.ts`](./src/app/core/models/template.model.ts) (seccion `InvoiceData`).
- Actualizar [`src/app/features/template-designer/data/sample-invoice.ts`](./src/app/features/template-designer/data/sample-invoice.ts) para que coincida.

### Cambiar el template por defecto
- [`src/app/features/template-designer/data/default-template.ts`](./src/app/features/template-designer/data/default-template.ts).

### Cambiar el sample data del preview (cuando no hay backend)
- [`src/app/features/template-designer/data/sample-invoice.ts`](./src/app/features/template-designer/data/sample-invoice.ts).

### Cambiar las rutas del frontend
- [`src/app/app.routes.ts`](./src/app/app.routes.ts).

### Cambiar el proxy de desarrollo (redireccion a backend)
- [proxy.conf.cjs](proxy.conf.cjs) admite ASPNETCORE_API_URL. Reiniciar Angular tras cambiar el entorno.

### Agregar una propiedad editable a un elemento existente
1. Extender la interface correspondiente en [`template.model.ts`](./src/app/core/models/template.model.ts).
2. Agregar el default en [`element-factory.ts`](./src/app/features/template-designer/utils/element-factory.ts).
3. Exponer el control en [`properties-panel.component.ts`](./src/app/features/template-designer/components/properties-panel/properties-panel.component.ts) (+ HTML).
4. Usar la propiedad en [`element-renderer.component.html`](./src/app/features/template-designer/components/element-renderer/element-renderer.component.html) y en [`html-renderer.service.ts`](./src/app/features/template-designer/services/html-renderer.service.ts).
