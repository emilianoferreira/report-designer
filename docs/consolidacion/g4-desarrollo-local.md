# G4 · Desarrollo local en MySQL

14 de diciembre de 2026 · Aplicación y herramientas en `134fb67` y `5d8e179`.

**Aceptado para desarrollo local.** La API arranca con MySQL sin seleccionar proveedor. El [laboratorio](../study-lab.md) y la [conexión propia](../../database/mysql/README.md) usan la misma validación de servidor, base, usuario y TLS que el aprovisionador. El inicio de la API no aplica DDL ni crea usuarios. La zona de desarrollo predeterminada es America/Montevideo.

## Evidencia

| Control | Resultado |
|---|---|
| Instalación nueva | Copia de prueba con proyecto Compose `report-designer-g4-9833404`, puerto 13307 y estado privado independiente. Solo cambiaron el nombre del proyecto y el puerto de MySQL en la copia. Se ejecutó `study:setup` sin instalar NestJS. El archivo generado no contenía `Database__Provider`. |
| Arranque y persistencia | `npm run server` y los diez controles de `npm run study:verify` aprobados. Esquema de 14 tablas y 18 claves foráneas, UTC, TLS, permisos, login, guardado y lectura SQL, 400/403/409, reinicio, recreación, comprobante, aislamiento entre empresas, eliminación del registro propio y logout. La sesión y la revisión sobrevivieron a la recreación. |
| Administración | `npm run auth:provision` creó un lector de prueba con conexión administrativa verificada y JSON por entrada estándar. Un segundo setup conservó ambas cuentas. |
| Perfil de VS Code | Las primeras ventanas de prueba no tenían confianza en la copia. Se usó la carpeta original ya autorizada, sin alterar permisos. Se inició el perfil F5 «Estudio .NET + MySQL» mediante la API de depuración de VS Code, incluida su tarea previa. El adaptador confirmó una pausa en [Program.cs, línea 27](../../backend-dotnet/src/ReportDesigner.Api/Program.cs#L27). Al continuar, `/health/ready` respondió 200. No se simuló una pulsación física de F5. |
| Laboratorio existente | Arranque del mismo contenedor con su perfil privado anterior. Los recuentos y SHA-256 de las consultas de todas las columnas ordenadas por ID coincidieron antes y después de depurar para 38 moldes y un artículo. Solo se consultaron datos. Se detuvieron ambos laboratorios y se conservaron los volúmenes. |
| Configuración negativa | Arranque rechazado por ausencia de conexión MySQL aun con una cadena PostgreSQL presente, proveedor desconocido, TLS sin verificar y cadena inválida. En el último caso se comprobó que el error no incluyera el secreto sintético. |
| Regresión | Restauración bloqueada y compilación .NET Release, 161 aserciones de etiquetas, A4 (45), A5 (34), 345 solicitudes de seguridad, A6 (10) y Lotes Demo aprobados. HTML, PNG y cantidad de páginas PDF de A4 y ticket coinciden con G1. El recorrido histórico de seguridad también pasó con PostgreSQL explícito. |

La ejecución principal fue `mysql-a5-a4e4b74c-8496-4943-a56c-177df7eb769a` y Lotes usó `a4-30936857ef6c4095a6e7fc6d45028d94`. Los informes completos, archivos privados y credenciales quedan fuera del control de versiones.

## Límites y recuperación

Se mantienen las tres incidencias de [G1](g1-linea-base.md). La validación de datos de [G2](g2-equivalencia.md) y la independencia de las suites de [G3](g3-pruebas-mysql.md) se documentan aparte. No se repitieron aquí la suite DGI completa ni la restauración operativa. El despliegue anterior selecciona PostgreSQL explícitamente para conservar su comportamiento mientras se prepara G5. No se desplegaron cambios.

Para revertir, detener primero los procesos de desarrollo y revertir los commits de G4 en orden inverso. Conservar las bases, volúmenes y perfiles privados. Si se vuelve al código anterior, los perfiles nuevos necesitan `Database__Provider=MySql` explícito. No reinicializar la base.
