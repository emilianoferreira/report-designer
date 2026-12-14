# Design System del Diseñador de Reportes

## Alcance y aprobación

El piloto cubrió los catálogos de Reportes y Etiquetas y sus diálogos. Las aprobaciones visuales posteriores incorporaron selectores y paneles flotantes, Lotes, ambos editores, diagnóstico DGI, vistas previas y calibración. Cada ampliación debe identificar las superficies incluidas y aportar evidencia para revisión.

La interfaz usa bordó para la identidad del producto y superficies neutras para el trabajo prolongado. El encabezado identifica el producto y la pantalla. La navegación del catálogo distingue el destino activo; las acciones de administración quedan en cada molde. En los editores, la jerarquía visual se ordena alrededor del lienzo.

## Fundamentos

| Fundamento | Valores y aplicación |
|---|---|
| Marca | Bordó `#66164b`, bordó oscuro `#4b0534`, tinte `#f3e5f5`. Usar en cabecera, acciones, foco y selección. Sobre cabecera bordó, usar foco blanco. |
| Superficies | Blanco `#fff` para tarjetas, paneles y diálogos, `#f5f4f6` para el fondo de interfaz y `#e8e8e8` para la mesa del editor. El fondo y la tipografía del documento corresponden al molde. |
| Texto | `#25232a` principal, `#595661` secundario. Pila de sistema del proyecto, con Segoe UI en Windows. Escala de 12 px para metadatos, 13 px para controles, 14 px para lectura, 16 px para títulos de panel o tarjeta y 20 px para títulos de pantalla o diálogo. |
| Estados | Éxito `#216844`, advertencia `#805700`, error `#a12631` e información `#285a91`. Usar texto o icono además del color. El estado fiscal debe distinguir incumplimiento, pendiente, fallo de evaluación y resultado evaluado. |
| Medidas | Espaciado de 4, 8, 12, 16 y 24 px. Alturas mínimas de 28 px para acciones compactas, 32 px para controles regulares y 36 px para controles prominentes. Permitir que el contenido amplíe la altura. |
| Bordes y elevación | Borde de 1 px. Borde neutro `#e0e0e0` para separadores, `#8e8590` para controles sobre fondos claros. Radio de 4 px en controles y 8 px en superficies. Reservar la sombra para menús, diálogos y separación visual del papel. |

## Patrones de componentes

| Componente | Criterio |
|---|---|
| Botones | Una acción primaria por grupo de tarea. «Nuevo molde» en el catálogo, «Crear molde» o «Guardar cambios» en el diálogo. Acciones secundarias con borde; acción destructiva explícita en la confirmación. Usar enlaces para destinos y botones para acciones. |
| Iconos y ayudas | Iconos lineales de 16 px, con trazo uniforme. Un botón de sólo icono requiere un nombre accesible. Las ayudas que amplían el significado deben poder consultarse con puntero y teclado. |
| Controles y formularios | Etiqueta persistente, unidades cerca del valor y mensajes asociados al campo. Reservar el estilo prominente para formularios principales. Mantener selección y borrador al cambiar la presentación. |
| Navegación y paneles | Indicar el destino actual con semántica y un indicador visual, como el subrayado del catálogo. Mantener estable la navegación cuando se despliegue una herramienta. Usar laterales flexibles con desplazamiento propio y controles de plegado accesibles. Mantener visible el resumen DGI aunque se pliegue el lateral. |
| Tarjetas y tablas | En el catálogo, agrupar tipo, nombre, metadatos y acciones en ese orden. Para datos tabulares, usar encabezados semánticos, alinear cifras y permitir que el detalle largo se expanda en su región. |
| Diálogos | Título accesible, foco inicial claro, navegación contenida, cierre con Escape y retorno al disparador. En confirmaciones destructivas, dejar el foco inicial en Cancelar. |
| Mensajes | Ubicar carga, vacío y error en la región de resultados. Dar prioridad al mensaje local y a su acción de recuperación. Usar `role="status"` para progreso y `role="alert"` para errores que requieren atención. Mantener el nombre de una acción durante la carga. |

## Aplicación en Angular

- Declarar los tokens mediante `theme.ui-tokens` en el ámbito aprobado y utilizar sus variables CSS en los estilos encapsulados. Reutilizar los mixins `action`, `secondary-action`, `filled-action` y `focus-ring`. El módulo compartido vive en [`_designer-theme.scss`](../src/app/shared/styles/_designer-theme.scss).
- Usar `:focus-visible` con anillo de 2 px y separación de 2 px. Hacer distinguibles reposo, hover, foco, pulsado, selección, deshabilitado y ocupado cuando correspondan. Medir un mínimo de 4,5:1 para texto normal y 3:1 para indicadores esenciales de control y foco sobre su fondo real.
- Mantener el orden del DOM alineado con el recorrido visual. Usar controles nativos, propagar sus estados semánticos y verificar que el contenido plegado salga del orden de Tab.
- Mantener el diseño de la interfaz en el árbol Angular. El contenido del molde, las dimensiones físicas, los estilos imprimibles, las coordenadas y los datos de salida pertenecen a sus respectivos componentes y servicios.
- Extraer piezas de presentación cuando exista un segundo consumidor que comparta semántica e interacción. La lógica de negocio vive en los componentes y servicios que ya la gestionan. Proponer y justificar cualquier dependencia nueva antes de incorporarla.

## Verificación visual

Para cada entrega, conservar las capturas originales y guardar por separado las comparativas. Usar el mismo navegador, datos y escala en 1366×768, 1920×1080 y 2560×1440. Verificar foco, teclado y contraste, así como los estados de carga, vacío, error, lector y editor que apliquen. Para el piloto, recorrer Reportes, Etiquetas, calibración, creación, edición de metadatos y confirmación de eliminación. Los cambios que alcancen lienzo o impresión requieren también las pruebas existentes de geometría, exportación y paridad.

### Línea base de la etapa 0

La referencia es `2336f116071224be025611d8e4815b4a6618a208`, integración del PR #14 en `codex/dgi-normative-design`. El checkout auditado `79f70b8` tiene el mismo árbol Git, `bddcd579804c7cf6f6be7da81cab47fa178474d8`. El PR #12 sigue abierto como borrador. Verificá la referencia remota antes de iniciar una entrega que dependa de esa rama.

La auditoría del 8 de diciembre de 2026 registró los inventarios de botones y selectores, las mediciones de 89 estados, las capturas y los resultados. La selección para revisión independiente incluye [inventarios y mediciones](evidencia-consistencia-visual/referencia/) y [comparativas](evidencia-consistencia-visual/comparativas.md). Los originales locales están bajo `tmp/auditoria-consistencia-20261208/` y `tmp/ui-etapa-3-piloto/`. Karma registró 627 de 628 casos aprobados, con el [fallo preexistente de detección de superposición](../e2e/wysiwyg/README.md#fallo-preexistente-de-detección-de-superposición). La suite de Lotes pasó. El HTML de etiquetas coincidió con la referencia y una página de hoja y tres térmicas coincidieron a 120 ppp.

Desde la raíz, repetí el recorrido acotado con Chrome y las dependencias del proyecto instaladas. Usa fixtures versionados y respuestas HTTP sintéticas.

```powershell
node node_modules/@angular/cli/bin/ng.js build --output-path=tmp/ui-baseline-build
node e2e/ui-baseline.cjs tmp/ui-baseline-build/browser tmp/ui-baseline
```

El recorrido captura los dos catálogos en las tres resoluciones de referencia y verifica que la confirmación de eliminación empiece en «Cancelar». Mide la cabecera de Reportes a 853×480 píxeles CSS, equivalente a una ventana de 1280×720 al 150 % emulado, y los botones «Agregar» con códigos de distinta longitud. Carga cuatro páginas de listas de precios y selecciona una lista de la última página. Las medidas describen el estado inicial. Al comparar un cambio futuro, elegí un destino nuevo para conservar las capturas de referencia.

| Caso prioritario | Valor de referencia y criterio para la primera entrega que lo modifique |
|---|---|
| Acciones recortadas en Reportes | La cabecera desbordó 74 px a 853 px CSS. «Guardar» e «Info» deben quedar visibles, operables con teclado y libres de superposición con el título. |
| Multiselección de Reportes | Seleccionar dos elementos con Shift y revisar Ancho y Alto en General. En la base ambos campos tienen cero etiquetas asociadas. Cada campo debe anunciar propiedad, unidad y valor mixto cuando corresponda. |
| Dimensiones de acciones | «Guardar» midió 26 px de alto en Reportes y 28 px en Etiquetas. Con respuesta de guardado demorada, el ancho pasó de 74 a 102 px en Reportes. Los botones «Agregar» con códigos cortos y largos midieron 94 y 539,8 px. Comparar altura y ancho antes y durante el guardado y entre filas de resultados. Aplicar la densidad del grupo y admitir hasta 1 px de diferencia en los anchos reservados. |

La etapa 1 empieza por los catálogos y sus diálogos. Registrá la aprobación visual explícita del responsable del producto antes de extender el sistema a las demás superficies, según [la guía del repositorio](../AGENTS.md). La aprobación de la hoja de ruta y el resultado de las pruebas son evidencias distintas de esa aprobación visual.

### Comparativas del piloto

En ambos catálogos, los botones de icono de las tarjetas son cuadrados de 28 px con SVG de 16 px. Las acciones de tarjeta y navegación usan 32 px. Las acciones de cabecera y de diálogo, junto con los campos de metadatos, usan un mínimo de 36 px. La descripción del reporte admite varias líneas y la confirmación de borrado identifica el molde elegido.

Ejecutá el mismo recorrido con los builds de referencia y del piloto. Usá directorios vacíos para conservar cada captura y su medición.

```powershell
node e2e/ui-baseline.cjs tmp/auditoria-consistencia-20261208/build/browser tmp/ui-etapa-1/antes --pilot
node e2e/ui-baseline.cjs tmp/ui-etapa-1-build/browser tmp/ui-etapa-1/despues --verify-pilot
```

El recorrido comprueba foco inicial, retorno con Escape, recorrido con Tab en la confirmación y medidas de los tres tamaños. Incluye los dos catálogos, alta y edición de reportes, confirmación en ambos catálogos y el acceso de calibración. Las capturas adicionales registran carga, lector, vacío y error.

### Selectores buscables y paneles flotantes

El piloto de catálogos y diálogos recibió aprobación visual del responsable del producto. La etapa 2 aplica el selector buscable a «Origen de datos» y «Agregar rol» en Reportes. Los paneles de calibración del catálogo de etiquetas y de descarga y copia de la vista previa de reportes conservan sus enlaces y botones nativos.

Usá el selector buscable para catálogos extensos. Recibe opciones con un valor estable, etiqueta y, cuando corresponde, grupo y descripción. El valor visible se conserva aunque quede fuera del filtro. En Angular Forms, vinculá el valor con `ngModel` y aplicá el cambio de dominio al confirmarlo. Para una acción de asignación, como agregar un rol, usá `optionSelected`. Conservá los selectores nativos para listas cortas y la ruta avanzada para campos personalizados.

Angular CDK 18 posiciona la lista respecto al campo. Sus clases estructurales se aplican únicamente a sus propios elementos y los estilos del selector se encapsulan en Angular. La lista tiene desplazamiento propio y conserva el foco en el campo al explorar opciones con las flechas. Enter confirma. Escape descarta la búsqueda y restaura la selección. Tab sigue el orden del formulario. La búsqueda de campos y roles se realiza sobre los datos ya cargados.

Los desplegables de acciones mantienen el orden natural de Tab. Escape vuelve al disparador. El clic o el foco fuera del panel lo cierran. Cuando el navegador admite Popover, el panel se coloca en su capa superior y se ajusta al espacio visible sin depender del overflow del contenedor.

Para repetir el recorrido en las tres resoluciones de referencia y guardar las capturas en un directorio nuevo:

```powershell
node node_modules/@angular/cli/bin/ng.js build --output-path=tmp/ui-etapa-2-build
node e2e/ui-searchable-select.cjs tmp/ui-etapa-2-build/browser tmp/ui-selector
```

La etapa 2 recibió aprobación visual. La prueba posterior con NVDA 2026.3.2 y Chrome 158 verificó nombre, valor, navegación por opciones, búsqueda vacía, confirmación y retorno de foco. Se agregó una región de estado persistente para que NVDA anuncie el resultado vacío.

### Preparación de lotes

En Lotes, la configuración precede a la búsqueda de artículos. Presentá molde, lista y perfil en ese orden. La búsqueda de moldes usa el catálogo local y la búsqueda de listas filtra las páginas ya cargadas. «Cargar más» solicita el cursor siguiente y «Reintentar» conserva el filtro, las páginas anteriores y la selección. La búsqueda de artículos usa la consulta confirmada y muestra los resultados en una tabla independiente del lote.

Mostrá el código en la fila y en el nombre accesible de «Agregar» o «Agregado». Ambos estados usan 98 px de ancho. Las cantidades se modifican en el lote, y la revisión muestra el perfil, la vigencia de precios y los bloqueos antes de imprimir o exportar.

```powershell
node node_modules/@angular/cli/bin/ng.js build --output-path=tmp/ui-etapa-3-build
node e2e/price-labels/batch-layout.cjs tmp/ui-etapa-2-final/browser tmp/ui-lotes/antes --baseline
node e2e/price-labels/batch-layout.cjs tmp/ui-etapa-3-build/browser tmp/ui-lotes/despues
```

El recorrido guarda búsqueda, lote editado, revisión lista y revisión bloqueada en las tres resoluciones de referencia. Usa cien moldes y cien listas sintéticos, un código largo y un artículo sin precio. También guarda HTML A4 y térmico para comparar la salida de ambos builds.

### Cabeceras, herramientas e inspectores

Lotes recibió aprobación visual. La verificación posterior de los trece anuncios con NVDA y Chrome sobre ese build habilitó la etapa 4.

Las cabeceras de ambos editores usan 32 px para modos y acciones. «Guardar» reserva el mismo ancho mientras cambia el estado. En una ventana estrecha, la identidad, los modos y las acciones se distribuyen en el orden del DOM. Los plegadores e iconos de herramientas usan una superficie de 28 × 28 px y nombres accesibles. Los inspectores conservan la selección al plegarse. El selector de elementos busca dentro de la sección activa de Reportes o del molde de Etiquetas.

En la multiselección de Reportes, una medida con valores distintos aparece vacía y se anuncia como mixta. Sólo una edición confirmada aplica una nueva medida a todos los elementos.

```powershell
node node_modules/@angular/cli/bin/ng.js build --output-path=tmp/ui-etapa-4-build
node e2e/ui-editors.cjs tmp/ui-etapa-3-build/browser tmp/ui-etapa-4/antes --baseline
node e2e/ui-editors.cjs tmp/ui-etapa-4-build/browser tmp/ui-etapa-4/despues
```

### Diagnóstico DGI y vistas previas de los editores

Las cabeceras, herramientas e inspectores recibieron aprobación visual. La etapa 5 completa la homogeneización de los editores con el panel de diagnóstico DGI de Reportes y las vistas previas de Reportes y Etiquetas.

El panel DGI muestra primero el estado de evaluación y los conteos. Los hallazgos conservan su categoría, severidad y acceso al elemento o a la página. El lateral desplaza su propio contenido y el resumen de cabecera permanece visible al plegarlo.

Las barras de vista previa agrupan configuración, formato y salida. Usan controles de al menos 28 px, un estilo común de selección activa y una acción primaria de impresión. El diagnóstico de Etiquetas muestra su resumen al plegarse y su detalle se desplaza dentro del panel. En Reportes se conserva el alcance de la evaluación del navegador y el aviso de bloqueo en la cabecera del diagnóstico de impresión.

```powershell
node node_modules/@angular/cli/bin/ng.js build --output-path=tmp/ui-etapa-5-revision/build
node e2e/ui-preview-diagnostics.cjs tmp/ui-etapa-4-build/browser tmp/ui-etapa-5-revision/base --baseline
node e2e/ui-preview-diagnostics.cjs tmp/ui-etapa-5-revision/build/browser tmp/ui-etapa-5-revision/validado
```

El recorrido conserva las capturas y exporta HTML y PDF para Reportes A4 y ticket, Etiquetas A4 y rollo térmico. También comprueba el bloqueo por ausencia de sello QR, el resumen DGI con el panel plegado y el regreso desde un diagnóstico de Etiquetas al elemento afectado. Usá directorios vacíos para cada nueva corrida.

### Catálogos, diálogos y calibración

Las vistas previas y el diagnóstico DGI recibieron aprobación visual. La etapa 6 completa el alta de Etiquetas y los estados de confirmación de borrado. El diálogo nativo da foco inicial a «Cancelar» y mantiene el fondo inactivo. Ante un error, el foco vuelve al disparador. Si el molde se elimina, vuelve a la pestaña activa del catálogo.

El alta de Etiquetas usa campos de al menos 36 px y asocia los errores con los campos. El catálogo identifica los patrones guardados y agrupa los accesos de calibración por hoja A4 y rollo térmico. En la vista previa, «Imprimir» queda asociado al soporte, a sus dimensiones y a la instrucción de impresión al 100 %.

```powershell
node node_modules/@angular/cli/bin/ng.js build --output-path=tmp/ui-etapa-6-revision/build
node e2e/ui-baseline.cjs tmp/ui-etapa-5-revision/build/browser tmp/ui-etapa-6-revision/referencia --review-catalogs
node e2e/ui-baseline.cjs tmp/ui-etapa-6-revision/build/browser tmp/ui-etapa-6-revision/final --verify-catalogs
```

El recorrido conserva 14 pares de capturas por resolución y exporta los cuatro patrones para comparar HTML y las 26 páginas PDF. La verificación de catálogo incluye teclado, retorno del foco, error del servidor durante el borrado y recuperación del foco al eliminar un molde.

### Verificación de cambios

La etapa 6 recibió aprobación visual. Para verificar cambios posteriores, instalá las dependencias con `npm ci` y usá Node 22 y Chrome. Si hace falta, indicá el ejecutable local en `CHROME_BIN` para Karma. Ejecutá desde la raíz con un directorio de salida nuevo.

```powershell
npm run test:ui -- tmp/ui-verificacion tmp/ui-etapa-2-paridad
```

El primer argumento es el directorio de salida. Si se omite, se crea uno con fecha y hora bajo `tmp/`. El segundo señala el código archivado de la referencia fiscal `21136e4`. Si se omite, el resumen registra la paridad fiscal como no ejecutada. Para reconstruir esa referencia, extraé `src/`, `contracts/` y `tsconfig.json` de ese commit a un directorio nuevo bajo el checkout, donde el ensayo puede resolver las dependencias instaladas.

El comando compila una vez y ejecuta las verificaciones de Angular, catálogos y calibración, selectores, Lotes, editores, vistas previas, geometría, interacciones, exportaciones y revisión fiscal. Guarda resultados por prueba, mediciones, capturas y un SHA-256 del build. Las pruebas de navegador usan datos sintéticos y respuestas HTTP simuladas. El fallo histórico de Angular figura como excepción sólo si es el único fallo, con el nombre exacto del caso y el total correspondiente. Cualquier otra prueba fallida deja el comando con código de salida distinto de cero.

| Si cambia… | Aplicá y verificá… |
|---|---|
| Una cabecera, barra o grupo de acciones | Alturas de 28, 32 o 36 px según la densidad. Botón de icono compacto de 28 × 28 px con SVG de 16 px y nombre accesible. Compará reposo, foco, selección y carga. |
| Un filtro o selector | Conservá los `select` nativos para listas cortas. Usá `app-searchable-select` para listas extensas y `optionSelected` para acciones explícitas. Probá selección lejos de la primera página, filtro vacío, carga, recuperación y Escape. |
| Un panel flotante o diálogo | Reutilizá `appFloatingDisclosure` para acciones desplegables y el diálogo nativo para interacciones modales. Probá límites del viewport, foco inicial, Tab, Escape y retorno de foco. |
| Una vista previa o el área del lienzo | Mantené los tokens en el componente Angular. Compará HTML, geometría y PDF con la referencia preservada. Si probás un cambio en la decisión de impresión, ejecutá también la paridad fiscal. |

Para una revisión visual, conservá los pares con el mismo Chrome, datos, resolución, escala y estado. Usá los recorridos existentes como catálogo de estados verificables. En la escala actual, cubren los controles compartidos sin agregar una ruta de desarrollo a la aplicación. Las capturas complementan las mediciones y la aprobación del responsable del producto.

El [informe de cierre](cierre-consistencia-visual.md) reúne las aprobaciones, las evidencias y los pendientes.
