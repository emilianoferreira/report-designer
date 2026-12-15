# Backend ASP.NET Core 10

## Desarrollo local con MySQL

Desde la raíz, seguir la [guía del laboratorio](../docs/study-lab.md). Usar
`npm run study:setup` solo para la primera instalación y `npm run study:up`
para reutilizarla. Elegir **Estudio .NET + MySQL** en VS Code o ejecutar
`npm run server`. Comprobar `http://127.0.0.1:5080/health/ready`.

Para una instancia propia, preparar [esquema, permisos y aprovisionamiento](../database/mysql/README.md).
Configurar `ConnectionStrings__MySql` con TLS verificado. En Development,
`InvoiceData:TimeZone` usa `America/Montevideo` salvo configuración explícita.
Fuera de Development especificar la zona. El SDK también admite secretos de
usuario con la clave `ConnectionStrings:MySql`. Si ya existe un laboratorio,
ejecutar directamente `dotnet run --project backend-dotnet/src/ReportDesigner.Api --launch-profile http`
para usar esos secretos sin cargar el perfil privado de estudio.


## Estructura y límites

```text
ReportDesigner.Api ────────────> Infrastructure ─────> Application ─────> Domain
  Host HTTP y composición        EF Core/MySQL       Casos de uso       Modelo de dominio
```

| Proyecto | Responsabilidad en esta etapa |
|---|---|
| `src/ReportDesigner.Api` | Controladores y DTO de Templates/Invoices, compatibilidad compartida de fechas/errores, salud y referencia del contrato |
| `src/ReportDesigner.Infrastructure` | Mapeo de report_templates, consultas sin tracking, proyección de resúmenes Invoices, datos de facturación y comandos parametrizados |
| `src/ReportDesigner.Application` | Puertos ITemplateQueries/ITemplateCommands/IInvoiceQueries, comandos y modelos de lectura independientes de HTTP/EF Core |
| `src/ReportDesigner.Domain` | Límite reservado para entidades/reglas |

## Asistencia fiscal con IA

Desde la raíz, configurá los secretos de desarrollo del backend .NET y reiniciá `npm run server`. Elegí un modelo de texto habilitado en tu cuenta de OpenAI.

```powershell
dotnet user-secrets set 'FiscalAdvice:OpenAI:ApiKey' '<clave del proyecto OpenAI>' --project backend-dotnet/src/ReportDesigner.Api
dotnet user-secrets set 'FiscalAdvice:OpenAI:Model' '<modelo habilitado>' --project backend-dotnet/src/ReportDesigner.Api
dotnet user-secrets set 'FiscalAdvice:Enabled' 'true' --project backend-dotnet/src/ReportDesigner.Api
```

En **Análisis fiscal** y **Vista Previa → Ejemplo CFE**, **Explicar con IA** aparece junto a los hallazgos admitidos. El backend autentica la sesión, verifica CSRF y limita las explicaciones a seis por minuto por usuario. Envía a OpenAI el ID de la regla, el estado y una ficha del catálogo mantenida en el servidor. Los datos del comprobante, el HTML y los mensajes particulares del hallazgo quedan en la aplicación.

La explicación aparece como orientación. El estado de la regla y el permiso de imprimir provienen del motor fiscal. Con la función desactivada, o si falla el proveedor, los próximos pasos del informe siguen disponibles.

## Compatibilidad y pruebas

El [contrato autenticado](../contracts/openapi.auth.json) mantiene las formas de respuesta y errores de la API. Angular y Nginx apuntan exclusivamente a este host. Para verificar sesiones, permisos, reportes y etiquetas, seguir el [README principal](../README.md). Los [18 casos históricos](../e2e/mysql-a5/historical-contracts.md) se ejecutan con MySQL.

La API solo admite MySQL. Una selección explícita de otro motor impide el arranque. Las pruebas de autenticación y concurrencia usan dos instancias de ASP.NET Core sobre MySQL aislado.

La [referencia anterior a G7](https://github.com/emilianoferreira/report-designer/blob/08ead330c5716e3a7d21f0d1733f1ad6f2004e89/backend-dotnet/README.md) documenta las decisiones históricas de compatibilidad de consultas y escrituras.
