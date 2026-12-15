# R2 · Ocho HTTP 500 del límite de inicio de sesión

**Incidencia abierta.** En [G8](g8-retirada-postgresql.md), las últimas diez solicitudes concurrentes de cada API del ensayo a4-704eb7eac4784c2cb0987223ff4e6b58 sumaron 10 respuestas 401, dos 429 y ocho 500. Una excepción en la primera instancia y siete en la segunda, entre 31 533 y 31 750 ms. Las trazas indican `TimeoutException: Timeout in IO operation` en TimedStream.ReadInternalAsync → NativeDriver.OpenAsync → MySqlPool.CreateNewPooledConnectionAsync → SessionStore.AllowLoginAsync (línea 50). Falló la lectura al abrir conexiones físicas. Las trazas no demuestran espera por un hueco del pool ni un bloqueo del SQL de esa apertura.

## Reproducción controlada

Desde la raíz con Node 22, .NET 10, dependencias instaladas, Docker y el historial de ambas revisiones, ejecutar por separado:

```sh
npm run test:concurrency
npm run test:concurrency:pressure
npm run test:concurrency:fault
```

El [ejecutor](../../e2e/mysql-r2/run.mjs) compila mediante git archive y restauración bloqueada la API de main 08ead33 y la del candidato 620143e bajo un directorio de resultados privado. Arranca exclusivamente con MySQL sintético de A4 y TLS. No instala otros motores ni cambia la aplicación. Los procesos de A4 siguen activos durante las mediciones. Se alterna el orden entre perfiles, se arrancan procesos nuevos para cada versión y se borran solo los contadores de la base aislada antes de cada lote. La segunda tanda reutiliza las instancias. Un observador TCP local mide la llegada del primer paquete del servidor sin descifrar TLS. En Windows se contrasta el puente de A4 (un proceso WSL con Python por conexión) con el puerto publicado localmente sin ese puente. Fuera de Windows se omite el perfil directo adicional.

[Resultados por solicitud, conexión, instancia y lote](r2-evidencia.json). Se conserva el extracto de las respuestas originales sin credenciales. Cada nueva ejecución escribe `e2e/test-results/r2-*/results.json`. Las opciones de diagnóstico solo afectan a las API temporales. La última orden induce errores y debe devolver código no cero. No se incluyen esos resultados en los éxitos.

## Mediciones sin inyección

20 solicitudes por correo con contraseña incorrecta, distribuidas por turno. Por correo se exigieron 10 respuestas 401 y 10 respuestas 429. Los contadores MySQL debían ser 20 por correo y 20 o 40 por IP. Pasaron 400 solicitudes con un correo y 480 con dos simultáneos, 440 por revisión en la primera matriz, sin 500 ni reintentos.

| Perfil | Solicitudes por lote | main frío / caliente (ms) | PR frío / caliente (ms) | Aperturas físicas frío / caliente por revisión |
|---|---:|---:|---:|---:|
| Dos API | 20 | 1731 / 305 | 1378 / 324 | 20 / 0 |
| Una API | 20 | 1409 / 324 | 1355 / 355 | 20 / 0 |
| Dos API, pool de 4 por proceso | 20 | 1106 / 461 | 1091 / 470 | 8 / 0 |
| Dos API sin pool | 20 | 2788 / 2619 | 2901 / 2682 | 50 / 50 |
| Dos API, puerto directo | 20 | 811 / 353 | 762 / 333 | 20 / 0 |
| Dos API | 40 | 3169 / 648 | 2904 / 694 | 40 / 0 |
| Dos API, pool de 4 por proceso | 40 | 6378 / 872 | 6300 / 891 | 8 / 0 |
| Dos API, puerto directo | 40 | 1100 / 643 | 1141 / 641 | 40 / 0 |

[AllowLoginAsync](../../backend-dotnet/src/ReportDesigner.Infrastructure/Authentication/SessionStore.cs) abre secuencialmente una conexión por clave, correo e IP, con `await using`, transacción ReadCommitted, incremento atómico, lectura y commit. Ambas instancias comparten filas pero tienen pools independientes. Sin pool, 40 aperturas para los contadores y diez para buscar usuarios explican las 50 observadas. El candidato conserva esa secuencia de MySQL. Hay contención de filas (esperas acumuladas de 28 a 752 y de 24 a 923), pero las cuentas finales fueron exactas. Limitar el pool empeoró los lotes fríos de 40 en ambas revisiones.

Windows, 12 procesadores lógicos, 16 251 MiB, mínimo libre muestreado en cada serie de 1076 y 1121 MiB respectivamente. El segundo ensayo incluye carga y memoria disponible de WSL antes de cada lote. MySQL 8.4.13 registró máximos de 42 y 62 conexiones sobre 151, cero rechazos por el máximo y dos aperturas abortadas ya presentes al inicio de cada serie, sin incremento. El saludo más lento con 40 solicitudes en frío tardó 2629 / 2317 ms por el puente y 42 / 25 ms por puerto directo (main / PR). Son observaciones de estos lotes. No se midió el saludo ni la presión de recursos en el fallo original.

### Otros intentos y fallo inducido

- En 34a0c2ea PowerShell omitió el argumento tras el separador de npm. Se repitió la matriz normal, 400 solicitudes adicionales correctas, en parte concurrentes con otros ensayos aislados. El total sin inyección es 1280 solicitudes en 52 lotes, 640 por revisión. Los comandos dedicados evitan depender de ese separador.
- En 8a78bec1 se retuvo indefinidamente el saludo de ocho conexiones por revisión. Por lote se observaron 10 respuestas 401 y dos 429. Tras más de dos minutos se detuvieron exclusivamente las API del lote para terminar el experimento. Los ocho errores de transporte de cada versión corresponden a esa interrupción. No cuentan como HTTP 500. La falta total de entrega no reprodujo por sí sola la excepción a los 31 s.
- En 71d91b13 se entregó el primer paquete real de ocho conexiones tras retenerlo 31 500 ms en el observador, sin cambiar los timeouts del controlador. Ambas versiones reprodujeron **10 × 401, 2 × 429 y 8 × 500**. Los dos contadores quedaron en 12. Se registraron ocho TimeoutException en la apertura desde AllowLoginAsync en cada versión, distribuidas 6/2 en main y 0/8 en el PR. Duración total de 32 583 y 32 723 ms. El servidor registró ocho aperturas abortadas adicionales por lote. El comando falló con código 1 como corresponde. `reproduced: true` identifica el patrón del incidente y `passed: false` conserva el incumplimiento.

Una entrega tardía del primer paquete basta para producir el mismo fallo antes de actualizar los contadores. La concentración de fallos en una réplica puede ocurrir con el mismo código. No hay evidencia de una regresión exclusiva del PR. Sigue sin determinarse qué retrasó la lectura original ni en qué tramo ocurrió. Para identificarlo en una nueva aparición espontánea se necesitan tiempos por conexión del puente y del servidor junto con la carga de ambos sistemas durante el incidente. No se cambió el código de producción, los tiempos de espera, el pool habitual ni la autenticación. No se añadieron reintentos.

El laboratorio de estudio permaneció detenido. La huella SHA-256 del inventario ordenado de hashes de los archivos del volumen fue idéntica antes y después de R1 y R2, `b118f240b674aaec96c4f462e92b01d881d766c8f55ef08a358aa98ae7347554`. Las [incidencias de G1](g1-linea-base.md) y los [dos fallos de vista previa](r1-cobertura.md) permanecen pendientes.
