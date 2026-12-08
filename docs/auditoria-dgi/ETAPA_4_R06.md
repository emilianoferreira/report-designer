# Etapa 4 · Regresiones de etiquetas (R-06 / H-06)

**Resultado al 1 de diciembre de 2026.** Los dos recorridos de H-06 pasaron con una compilación nueva en Chrome 158.0.8127.37 sobre Windows. La intervención se limitó a las pruebas de navegador.

## Nuevo molde e historial

La prueba ahora modifica el nombre del molde anterior, verifica que Deshacer esté habilitado y abre «Nuevo molde» con la confirmación de descarte del runner. Espera el nombre predeterminado antes de comprobar el historial. Justo antes de la aserción se observó la ruta `/price-labels`, el nombre «Etiqueta chica con codigo de barras» y Deshacer y Rehacer deshabilitados. Pasaron los controles posteriores de arrastre, redimensionamiento, cancelación, deshacer y rehacer.

Los dos registros limpios archivados también muestran un fallo posterior al guardar una copia dentro del recorrido de conflicto. Esa comprobación ahora espera la respuesta del POST y el nombre «Mi borrador (copia)» en el editor. Pasó junto con la recarga, la eliminación protegida y la recuperación. [Historial original](evidencia/limpio-36019d8-regression.log)

## Búsqueda de Articulo por teclado

A 1280 × 720 y 1600 × 900 se comprobó el valor «Articulo» y que el botón Buscar estuviera habilitado antes de pulsar Enter. Antes de recorrer los resultados con Tab, la entrada `query` conservaba el foco y la respuesta HTTP 200 de la lista `a` contenía CODE1 y CODE2. La prueba llegó a «Agregar CODE1» por Tab, agregó el artículo con Enter, comprobó el foco en «Agregado CODE1» y completó la exportación en ambos tamaños. [Lotes originales](evidencia/limpio-36019d8-print-batch.log)

## Reproducción y alcance

`npm run test:price-labels` recompila Angular y ejecuta `regression.cjs`, `print-batch.cjs` y `report-compatibility.cjs`. Pasaron las tres suites. La API de etiquetas y el catálogo son simulados, como en la auditoría. Los fallos originales no se reprodujeron en la primera corrida local con el código de aplicación de `ba045db`. El resultado verifica los recorridos en el entorno consignado y deja abierta la causa de la diferencia con la ejecución original en Linux.

Quedan pendientes la observación de R-07 con una persona ajena a DGI y la medición física de H-01 en A4 y térmica de 80 mm. [Tareas de R-07](ETAPA_3_R07.md) · [Criterio físico de H-01](CIERRE_ETAPA_1.md)
