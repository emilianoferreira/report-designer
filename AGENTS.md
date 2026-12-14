# Guía del repositorio

## Cambios visuales

- Seguí el [Design System del Diseñador de Reportes](docs/design-system.md) para cualquier cambio visual. Estas pautas son obligatorias para las superficies que se incorporen al sistema.
- El alcance revisado incluye los catálogos de Reportes y Etiquetas, sus diálogos, los editores y sus vistas previas, el diagnóstico DGI, Lotes y calibración. Para incorporar una superficie nueva, registrá la aprobación visual explícita del responsable del producto.
- Usá los tokens y patrones existentes en el ámbito del componente Angular. Mantené las reglas de presentación de la interfaz fuera del documento generado y de sus superficies imprimibles.
- Conservá las capturas base. Verificá cada cambio en 1366×768, 1920×1080 y 2560×1440 y cubrí los estados y recorridos que afecte. Para cambios alrededor del lienzo o la vista previa, ejecutá las pruebas de paridad de salida que correspondan.
- Para validar cambios que compartan varias superficies, usá el [recorrido de regresión visual](docs/design-system.md#verificación-de-cambios) y conservá su salida en un directorio nuevo.
