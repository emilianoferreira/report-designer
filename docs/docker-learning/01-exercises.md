# Ejercicios de Docker con el Diseñador de Reportes

Partir de la [línea base comprobada](00-baseline.md). Trabajar con recursos de
práctica propios, preservar el laboratorio original y las bases existentes. Las rutas
indican material de consulta. Mantener separadas las soluciones de práctica.

**PREPARACIÓN · Codex** mantiene la referencia y los criterios de comparación.
**APRENDIZAJE · Estudiante** diseña e implementa cada ejercicio, explica sus
decisiones y reúne evidencia sin secretos. **SUPERVISIÓN · Codex** revisa la
propuesta y los resultados, ofrece pistas y comprueba la aceptación antes de avanzar.

## Fundamentos y publicación

| Ejercicio y objetivo | Conocimientos | Referencias | Dificultad | Aceptación |
|---|---|---|---|---|
| 01 · Distinguir imagen, contenedor y proceso | Capas, estados, puertos y logs | deployment/README.md | Baja | Crear, inspeccionar, detener y reiniciar un contenedor de práctica. Identificar su imagen y explicar por qué termina. No requiere MySQL |
| 02 · Ejecutar la API ya publicada | Runtime, proceso principal, escucha y variables | ReportDesigner.Api.csproj, Program.cs, 00-baseline.md | Media | Iniciar Release sin IDE, usar temporalmente MySQL de estudio con TLS y obtener 200 en live y ready |
| 03 · Construir en varias etapas | SDK, runtime, caché, contexto y locks | deployment/api-dotnet.Dockerfile, .dockerignore, contracts/ | Media | Construir desde fuentes sin depender del binario local. Comprobar contratos, ejecución sin SDK y usuario sin privilegios |
| 04 · Servir Angular con Nginx | Build de producción, SPA, MIME y caché | angular.json, deployment/web.Dockerfile, deployment/nginx/default.conf.template | Media | Cargar la aplicación, recursos y una ruta interna tras refrescar |

## Integración

| Ejercicio y objetivo | Conocimientos | Referencias | Dificultad | Aceptación |
|---|---|---|---|---|
| 05 · Comunicar web y API | DNS, redes privadas, proxy, Host y cookies | proxy.conf.cjs, default.conf.template, appsettings.json | Media | Iniciar sesión a través de /api desde el origen web y consultar moldes sin exponer MySQL |
| 06 · Independizar MySQL | Inicialización, credenciales, CA, zona horaria y privilegios | database/mysql/001–003, ProvisionMySqlUser, deployment/dotnet-entrypoint.sh | Alta | Sustituir la conexión temporal, arrancar sin secreto PostgreSQL, verificar el comprobante y repetir ambos recorridos con la nueva base |
| 07 · Coordinar el conjunto con Compose | Servicios, dependencias, configuración y aislamiento | deployment/compose.yaml y study.compose.yaml | Media-alta | Reproducir el arranque de los tres componentes desde un proyecto propio sin afectar los existentes |
| 08 · Conservar datos | Volúmenes, ciclo de vida y propiedad | study.compose.yaml, scripts/study-verify.mjs | Media | Recrear solo contenedores propios y recuperar los mismos UUID, versiones y diseños sin repetir el seed |

## Operación

| Ejercicio y objetivo | Conocimientos | Referencias | Dificultad | Aceptación |
|---|---|---|---|---|
| 09 · Medir disponibilidad | Liveness, readiness, intervalos y recuperación | Program.cs, MySqlHealthCheck.cs | Media | Interrumpir solo la base propia. Observar live 200, ready 503 y posterior recuperación a 200 |
| 10 · Diagnosticar errores | Logs, resolución de nombres, TLS, permisos y configuración | 00-baseline.md, docs/study-lab.md | Alta | Inducir y resolver un fallo de red y otro de certificado en práctica. Explicar síntoma, causa y verificación sin deshabilitar TLS |
| 11 · Versionar y publicar imágenes | Etiquetas, digest, registro y trazabilidad | deployment/PRODUCTION.md, production.review.json | Media-alta | Asociar imagen y commit, recuperar por digest y verificar identidad en un registro autorizado |
| 12 · Desplegar en demostración | HTTPS, secretos, respaldo, restauración y reversión | deployment/PREPRODUCTION.md y PRODUCTION.md | Alta | Repetir aceptación con datos sintéticos en un servidor autorizado, probar recuperación aislada y documentar reversión |

Solicitar autorización independiente antes de cualquier publicación o despliegue
externo. Demo está restringido a Development y Testing. Para Production comprobar
el rechazo de Demo y mantener cookies seguras. No exponer el perfil local a Internet.

## Revisión de cada entrega

Registrar ejercicio, revisión de código, entorno, comando o acción, resultado
esperado y obtenido, evidencia revisada y dudas. Explicar qué componente fallaría
si cambiara la configuración y cómo comprobarlo. Si un resultado difiere de la
línea base, aislar primero la diferencia antes de modificar la aplicación.
