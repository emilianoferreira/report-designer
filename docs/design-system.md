# Design System del Diseñador de Reportes

## Alcance y aprobación

El piloto cubre el catálogo de Reportes, el de Etiquetas y los diálogos que se abren desde ellos. La aprobación visual del responsable del producto habilita la revisión de las siguientes superficies. Cada ampliación debe identificar los componentes incluidos y aportar evidencia para revisión.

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
