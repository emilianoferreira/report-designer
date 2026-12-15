# Línea base local para aprender Docker

> Fotografía anterior a G5 y G7. Para ejecutar el entorno actual, consultar [G5](../../deployment/G5.md). El laboratorio y los ejercicios siguen separados.

Desde G4, en el código actual se usa MySQL de forma predeterminada. El diagrama
conserva la situación original del ejercicio. Los archivos privados anteriores
siguen siendo válidos.

## Referencia del 13 de diciembre de 2026

Rama `codex/ui-consistencia-auditoria`, commit `722b19333723ab1a428ee6ca12a12d5acf93bbc0`,
más la eliminación local de la condición de rama en [study-lab.mjs](../../scripts/study-lab.mjs).
La consulta de ramas de origin confirmó el mismo SHA. Incluye el rediseño de etiquetas
`d97c267`, catálogo y edición `e8e121a`, editores `67bbffa` y lotes `62a7278`.
Los dos commits exclusivos de main (`667dadf` y `e32a0a5`) retiran configuración
de Claude y ajustan Git. No aportan cambios funcionales.

## Componentes y responsabilidades

```mermaid
flowchart LR
  subgraph Actual
    A[Angular 18 · 4200] -->|/api| B[ASP.NET Core 10 · 5080]
    A -. perfil alternativo .-> N[NestJS · 3000]
    N --> P[(PostgreSQL · 5432)]
    B -->|predeterminado| P
    B -->|estudio| M[(MySQL · 3307 a 3306)]
    B --> D[Catálogo Demo en memoria]
  end
  subgraph Objetivo de aprendizaje
    W[Navegador] --> G[Angular y Nginx]
    G -->|/api por red privada| C[API .NET]
    C --> Q[(MySQL)]
    Q --> V[Volumen]
    S[Secretos y configuración] --> C
    S --> Q
  end
```

- [angular.json](../../angular.json) y [proxy.conf.cjs](../../proxy.conf.cjs) seleccionan .NET.
  El perfil NestJS usa `proxy.nestjs.conf.cjs` y `NESTJS_API_URL`.
- [Program.cs](../../backend-dotnet/src/ReportDesigner.Api/Program.cs) configura sesiones, CSRF,
  permisos y salud. Application y Domain definen contratos y reglas.
  [Infrastructure](../../backend-dotnet/src/ReportDesigner.Infrastructure/DependencyInjection.cs)
  elige persistencia y consultas. MySQL usa InvoiceDataBuilder. PostgreSQL usa
  build_invoice_data y los SQL 001–004 de database. No hay sincronización entre motores.
- [Despliegue existente](../../deployment/README.md) contiene web.Dockerfile multistage
  con Nginx, api-dotnet.Dockerfile con publicación Release y api-nestjs.Dockerfile con Node.
  Web y .NET escuchan en 8080 en sus respectivos contenedores. El entrypoint .NET
  exige el secreto PostgreSQL incluso si se configura MySQL. El de NestJS lee DB_PASSWORD.
  El Dockerfile de e2e/stage8 corresponde a pruebas.
- [compose.yaml](../../deployment/compose.yaml) espera ambas API y PostgreSQL externo.
  Los perfiles de preproducción y producción agregan HTTPS. El overlay de producción
  conserva NestJS como destino por omisión y su revisión está pendiente.
  [study.compose.yaml](../../deployment/study.compose.yaml) inicia únicamente MySQL.
  Preservar estos archivos durante la preparación.

## Ejecución local

Requisitos comprobados en Windows con Node 22.17.0, SDK .NET 10.0.403, Chrome,
Ubuntu 24.04 en WSL 2, Docker 29.1.3, Compose 2.40.3 y MySQL 8.4.13.
Usar las dependencias de package-lock.json ya instaladas o npm ci en un checkout limpio.
Mantener disponibles los contratos de la raíz, incluido fiscal-paper.json.

1. Seguir [el laboratorio](../study-lab.md). En Windows mantener `npm run study:hold`.
   Con laboratorio propio inicializado usar `npm run study:up` y `npm run study:status`.
   Solo para una primera inicialización limpia usar `npm run study:setup`.
2. En terminales separadas ejecutar `npm run study:api` (Debug) y `npm start -- --host 127.0.0.1`.
   Abrir http://127.0.0.1:4200 y usar la identidad privada de estudio. Verificar directamente
   http://127.0.0.1:5080/health/ready. Evitar alternar localhost y 127.0.0.1.
3. Para comparar Release, detener la API Debug. Desde backend-dotnet restaurar
   `dotnet restore ReportDesigner.slnx --locked-mode`, compilar
   `dotnet build ReportDesigner.slnx -c Release --no-restore` y publicar
   `dotnet publish src/ReportDesigner.Api -c Release --no-build -o ../tmp/release-local`.
   Desde la raíz se puede iniciar con Node 22 mediante
   `node --env-file=.local/study/api.env -e "process.chdir('tmp/release-local'); require('node:child_process').execFileSync('dotnet',['ReportDesigner.Api.dll'],{stdio:'inherit'})"`.
   Usar una terminal sin variables de conexión heredadas que prevalezcan sobre el archivo.
4. Al terminar, cerrar solo los procesos de la sesión. Si se inició el laboratorio para
   uso exclusivo, `npm run study:stop` conserva el volumen. Nunca ejecutar reset o prune.

### Configuración y transición para los ejercicios 01 a 05

| Variable | Uso |
|---|---|
| Database__Provider | Desde G4 se puede omitir para MySQL. Postgres requiere selección explícita |
| ConnectionStrings__MySql | Cuenta study_app, base report_designer_study, TLS VerifyCA y SslCa legible |
| InvoiceData__TimeZone | America/Montevideo con servidor SQL en UTC |
| DOTNET_ENVIRONMENT y ASPNETCORE_ENVIRONMENT | Development local, también con binarios Release |
| LabelPrinting__Provider | Demo en Development o Testing. Disabled por omisión sin configuración |
| Auth__SecureCookie | false solo en HTTP local de desarrollo. Mantener Secure en HTTPS |
| ASPNETCORE_URLS o ASPNETCORE_HTTP_PORTS | Dirección de escucha o puertos del proceso |
| AllowedHosts | localhost y 127.0.0.1 por defecto. Revisar el Host enviado por el proxy |
| ASPNETCORE_API_URL y API_UPSTREAM | Destinos de Angular local y Nginx respectivamente |
| ConnectionStrings__Postgres | Perfil original, independiente de MySQL |

El ejercicio 01 no requiere base. Desde el 02, la API exige configuración válida al
arrancar. Reutilizar temporalmente MySQL de estudio, con datos sintéticos y una
sesión propia. Desde Windows se alcanza por 127.0.0.1:3307. Desde la API en Linux,
compartir temporalmente la red privada del laboratorio existente y utilizar el
nombre de servicio mysql y puerto 3306. Verificar el nombre de la red del proyecto
report-designer-study antes de conectarse. El loopback del contenedor pertenece a la API.

Adaptar en ejecución el destino y la ruta de la CA a Linux. Hacer accesible únicamente
la CA pública en lectura y suministrar por separado la conexión privada de la aplicación.
No copiar api.env, state.json, claves administrativas ni secretos dentro de la imagen.
No publicar MySQL en todas las interfaces. VerifyCA verifica confianza, no identidad
de host. Para un servidor real prever VerifyFull y certificado con nombre válido.
No se necesita modificar código productivo ni el Compose de estudio. El ejercicio 06
reemplaza este puente con una instancia propia.

## Evidencia ejecutada

Se utilizó una instancia sintética separada, proyecto bl722b-82ab96, puerto local
43371, con su propio volumen, red, estado privado y CA. Para probar setup se adaptaron
en memoria las rutas, nombres, puerto y transporte de Compose por entrada estándar.
Se usó la lógica de inicialización del script sin cambiar la infraestructura versionada.
No se ejecutó setup contra los recursos de estudio anteriores. El contenedor temporal
quedó detenido y se conservaron sus recursos.

Los registros locales están en `tmp/bl722b/`, excluidos de Git. Compartir únicamente
evidencias revisadas. **Nunca compartir private/ ni empaquetar el directorio completo.**

| Verificación | Resultado y registro |
|---|---|
| npm run build | Aprobado. Avisos de estilos y CommonJS en build.log |
| Angular CLI test en ChromeHeadless sin watch | 88 aprobadas de template-storage.service, label-print-* y html-renderer.service. unit.log |
| .NET Release y dotnet run --project tests/LabelPrinting -c Release --no-build | Compilación sin errores ni avisos, publicación y 161 aserciones aprobadas. release.log |
| Protección del laboratorio | Diff de una sola condición. Pruebas simuladas de volumen requerido ausente, propietarios desconocidos, ajenos y propios para los tres recursos en guards.json. Rechazo adicional de propietario ajeno contra volumen temporal real |
| Inicialización | SQL [001, 002 y 003](../../database/mysql/) en orden, 14 tablas, 18 FK, precisión JSON, TLS, UTC, lector sin acceso a hashes y aplicación sin DDL. ProvisionMySqlUser recibe conexión administrativa restringida y entrada por stdin |
| HTTP y SQL | Selección de controles de study-verify sin recrear contenedores. Login, CSRF 403, revisión inválida 400, obsoleta 409, guardado, empresa B viewer sin escritura y aislamiento 404, logout 401. integration.json |
| Linux | Publicado montado en lectura en runtime local ASP.NET 10.0.14 de pruebas, proceso directo sin entrypoint PostgreSQL. Red privada temporal, mysql:3306 y CA verificada. live y ready Healthy en linux.log |
| Persistencia | Ambos moldes presentes por SQL tras reiniciar la API. persistence.log contiene UUID, versión y longitud del JSON |

### Recorridos de aceptación repetibles

Ejecutados en Chrome a 1366 × 768 con Angular compilado y HTTP real usando el
[soporte de navegador A4](../../e2e/mysql-a4/browser.mjs). Ingresar como editor
de Laboratorio A. Al finalizar cambiar a B, comprobar solo lectura y cerrar sesión.

1. **Etiquetas.** Crear molde térmico 60 × 40 mm, seleccionar EAN13, guardar y
   reabrirlo en Preparar impresión. Elegir Principal y buscar DEMO-. Agregar
   DEMO-001, 002 y 003 con cantidades 2, 5 y 1. Cambiar a Mayorista.
   Se observaron ocho etiquetas, arroz de 65,00 a 52,00, ocho páginas térmicas,
   una invocación de impresión interceptada en el navegador y HTML con precio,
   SVG y tamaño correcto. Evidencias label.log, lote.png y lote.html.
   El [catálogo Demo](../label-print-backend.md) es independiente de articles en SQL.
2. **Reportes.** Crear Ejemplo de factura A4, agregar Texto y Campo, guardar
   con If-Match y recargar. Se recuperaron 48 elementos incluso tras reiniciar
   la API. Abrir Vista Previa y descargar HTML render. Evidencias report.log,
   a4.png y a4.html. La vista utiliza ejemplos locales. Por separado, el GET
   autenticado a /api/invoices/f1000000-0000-0000-0000-000000000001/data
   devolvió total 122, IVA 22 y una línea desde MySQL.

Repetir estos resultados al cambiar de infraestructura. Exigir live y ready 200,
moldes recuperables, controles de seguridad intactos y documentos equivalentes.
La salud por sí sola no prueba el seed ni la migración 002.

## Límites

El [cierre visual](../cierre-consistencia-visual.md) registró 630/631 pruebas Angular,
con el fallo histórico de superposición opaca de 2 × 2 px. Continúan aparte
la aceptación R-07, la impresión física H-01 y la ejecución en Zureo. No se
repitieron las suites completas ni se modificaron capturas, DGI o impresión.
La prueba Linux valida el publicado y la conectividad, sin certificar una imagen
propia ni un despliegue. Continuar con los [ejercicios](01-exercises.md).
