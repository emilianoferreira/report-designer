# Etapa 8: autenticación y autorización por empresa

La [suite MySQL](../mysql-a5/README.md) ejecuta el contrato de seguridad con dos instancias .NET sobre una base temporal. Para crear usuarios, ver [aprovisionamiento](../../database/mysql/README.md).

## Decisiones y contratos

- Sesión opaca aleatoria de 256 bits. La cookie `rd_session` es HttpOnly, host-only, Path=/, SameSite=Strict y Secure por defecto en producción. Solo el hash SHA-256 de la credencial se almacena en MySQL. Duración absoluta: ocho horas. Logout elimina la sesión y la cookie; cambiar empresa rota la credencial y el token CSRF. Las sesiones sobreviven a reinicios y a la recreación del proxy.
- Las contraseñas se derivan con PBKDF2-HMAC-SHA256, 600.000 iteraciones, sal aleatoria de 128 bits y resultado de 256 bits. No hay usuarios ni contraseñas iniciales, registro público o recuperación por correo. El alta/restablecimiento se realiza mediante la herramienta administrativa explícita indicada en la guía de MySQL. Las cuentas desconocidas ejecutan también la derivación de una contraseña ficticia.
- La sesión determina la empresa activa. En cada petición se comprueba que usuario, empresa y membresía sigan vigentes; la revocación, desactivación y los cambios de rol se aplican en la siguiente petición. Si hay varias membresías, el login selecciona inicialmente la primera por UUID y Angular permite cambiarla.
- `editor` puede consultar y escribir Templates y consultar Invoices en su empresa activa. `viewer` puede consultar, seleccionar otra empresa autorizada y cerrar sesión, pero no escribir Templates. No hay administración de usuarios o permisos desde la API pública.
- GET `/api/auth/session` devuelve usuario, empresas autorizadas, empresa activa, rol, vencimiento y `csrf_token`. Angular conserva esos datos en memoria y recupera la sesión al recargar. POST `/api/auth/login` usa `{email,password}` y el header `X-CSRF-Token: login`; POST `/api/auth/company` usa `{company_id}`; POST `/api/auth/logout` devuelve 204. Las operaciones autenticadas que modifican estado exigen el token CSRF de la sesión. Se rechazan peticiones marcadas `Sec-Fetch-Site: cross-site`. Las APIs no habilitan CORS con credenciales; Angular utiliza sus proxies del mismo origen.
- Login usa límites atómicos compartidos en MySQL: 10 intentos por correo normalizado y 100 por dirección de conexión en ventanas de 15 minutos. Se devuelve 429 al excederlos. Detrás de Nginx, el segundo límite agrupa la conexión del proxy; no se confía arbitrariamente en X-Forwarded-For. Este límite debe dimensionarse antes de un entorno con muchos usuarios simultáneos.

El [contrato autenticado](../../contracts/openapi.auth.json) conserva los esquemas de respuesta exitosos de Templates/Invoices y el JSON abierto del editor. [openapi.json](../../contracts/openapi.json) permanece como referencia histórica de las respuestas. Development sirve la nueva referencia; Production conserva el 404.

Cambios deliberados respecto del contrato inseguro anterior:

| Situación | Respuesta actual |
|---|---|
| Falta sesión, venció, fue revocada o perdió su membresía | 401 JSON |
| `companyId`/`company_id` ajeno a la empresa activa, incluso si el usuario tiene otra membresía | 403 JSON |
| GET, PUT, guardar diseño, duplicar o borrar un documento de otra empresa | 404 JSON, igual que un documento inexistente |
| CSRF ausente/incorrecto, escritura como viewer | 403 JSON |
| PUT que suministra id, company_id, company, created_at o updated_at | 403 JSON |
| `based_on` de otra empresa | 404; no se guarda la referencia |
| `companyId` omitido | Se usa la empresa activa de la sesión |

Los filtros SQL/repository incluyen la empresa. .NET mantiene filtros de empresa también en los UPDATE/DELETE/INSERT SELECT. Antes de ejecutar el constructor .NET de facturas se verifica la pertenencia de la factura y sus relaciones contacto/sucursal/tipo, evitando exponer relaciones inconsistentes de otra empresa. El aislamiento se implementa en la aplicación.

Angular protege las rutas y carga los reportes antes de entrar directamente al diseñador. Cambiar empresa/cerrar sesión pide confirmar el descarte de cambios pendientes y después realiza una navegación completa, vaciando listas e historiales en memoria. Si vence una sesión durante la edición, guardar falla de forma visible y conserva el borrador y el indicador de cambios pendientes. Ya no existe fallback a localStorage: ni un 401/403 ni una caída del backend se convierten en un guardado local exitoso. Las claves locales históricas no se leen ni se mezclan con la sesión; no se borran automáticamente documentos antiguos del usuario. Las vistas previas siguen usando los datos de muestra originales.
