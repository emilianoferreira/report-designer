# Etapa 4 · Integración de las regresiones fiscales (R-08)

## Reproducción

Desde la raíz del repositorio, ejecutar `npm run test:dgi`. Se necesitan las dependencias Node del proyecto, .NET 10, Git con el commit de la Etapa 1, tar, Chrome, Python con pdfplumber, pypdfium2 y Pillow, y Docker. En Windows el ensayo MySQL usa Docker en WSL. La variable opcional `DGI_PYTHON` permite elegir el ejecutable de Python.

El comando compila Angular y los proyectos .NET antes de probar. Crea un directorio nuevo bajo `tmp/dgi-r08/`, imprime su ruta y guarda la salida de cada control. El primer fallo devuelve un código distinto de cero. Cada repetición de PDF y carreras arranca otro proceso de Chrome. Los PDF y las medidas de cada repetición quedan en directorios y registros separados. El ensayo MySQL usa la imagen 8.4.13 fijada por digest, una base nueva y el recorrido real de Angular y ASP.NET. El arnés conserva localmente sus registros y su volcado de prueba en `e2e/test-results/`.

| Control | Qué comprueba |
|---|---|
| T-PAR | A4 y 80 mm con CFE conocido, datos faltantes, conflicto y documento no CFE. Compara páginas, decisión, identificadores de los bloqueos y descarte por obsolescencia contra el código de `21136e4`. |
| T-HIST | Ocho escenarios de geometría, incluidos los dos moldes históricos y una salida de tres páginas. Tolerancia de 0,25 píxeles CSS. |
| T-PRINT | HTML preparado, descarga, portapapeles, papel, paginación, recursos de carga lenta o fallida y política de impresión del navegador. |
| T-FIX | Propuestas de distribución, elementos protegidos y ambiguos, descarte de reparaciones obsoletas. Los recorridos guiados en MySQL ejercitan también restaurar QR y deshacer/rehacer. |
| T-MUT y T-MULTI | Leyenda, hash y emisor en ambos perfiles, con controles negativos. En los PDF de 25 artículos, repetición del sello y ubicación del CAE en la última hoja. |
| T-PDF × 2 | Cuatro PDF nuevos por repetición, A4 y 80 mm con texto corto y largo. Compara los caracteres extraídos con el texto esperado y mide la tinta de cada letra y dígito muestreado a 576 DPI. |
| T-API y T-VIG × 2 | Contrato válido e inválido, HTTP 503, JSON ilegible, aborto, timeout, cambios de escenario/datos/molde y respuesta A liberada después de B. |
| T-MY | Sesión real, contrato del servidor, creación de las dos recetas, edición, guardado, reapertura, PDF y conflicto de revisión en MySQL con TLS verificado. |

## Resultados del 1 de diciembre de 2026

Chrome informó **158.0.8127.37** sobre Windows. En las dos exportaciones se generaron ocho PDF en total, con dos páginas para el A4 largo y una en cada uno de los otros tres casos por repetición. Cada corrida produjo 192 mediciones. La menor altura de letra o dígito fue **3,087 mm** en el grupo de 3 mm y **2,073 mm** en el de 2 mm. Las dos tablas de medición tuvieron el mismo SHA-256, `60de1f65df0ff93eef7c7ef6c06410bf0f7277804c75c67bff4dc46f1cc0b491`. [Mediciones por campo](evidencia/etapa-4/tinta.tsv)

T-PAR coincidió en los ocho pares. T-HIST pasó en los ocho escenarios, T-MUT en los 32 casos y T-FIX en las 11 pruebas de sesión y distribución. T-PRINT comprobó las salidas de 210, 58 y 80 mm. El recorrido T-MY usó MySQL 8.4.13 con la API y el navegador reales.

Las dos ejecuciones de T-API/T-VIG aceptaron cinco controles válidos y rechazaron 22 respuestas incompatibles cada una. Ambas conservaron la validación local ante fallo de transporte y descartaron la respuesta posterior al timeout y la respuesta A posterior a B. [Salidas por control y repetición](evidencia/etapa-4/regresion.txt)

Al integrar T-VIG apareció una carrera en el ensayo: el mensaje de indisponibilidad del aborto anterior podía satisfacer la espera de timeout antes de que venciera la nueva solicitud. La prueba ahora espera la finalización del transporte anterior, la llegada de la nueva solicitud y el estado visible de consulta antes de esperar el timeout y liberar la respuesta retenida. Las aserciones de descarte y de cero filas favorables siguen vigentes.

## Pendientes conservados

R-07 tiene cierre digital aprobado. Falta observar las tareas y la ayuda recibida por una persona ajena a DGI. En H-01 siguen pendientes la impresión y la medición al 100 % en A4 y en térmica de 80 mm. [Protocolo de R-07](ETAPA_3_R07.md) · [Criterio físico de H-01](CIERRE_ETAPA_1.md)
