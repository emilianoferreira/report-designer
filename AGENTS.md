# Guía del repositorio

## Cambios visuales

- Seguí el [Design System del Diseñador de Reportes](docs/design-system.md) para cualquier cambio visual. Estas pautas son obligatorias para las superficies que se incorporen al sistema.
- El piloto abarca `/templates` y `/templates/labels`, incluidos sus diálogos de gestión de moldes. La extensión a otras superficies requiere la aprobación visual explícita del catálogo por parte del responsable del producto.
- Usá los tokens y patrones existentes en el ámbito del componente Angular. Mantené las reglas de presentación de la interfaz fuera del documento generado y de sus superficies imprimibles.
- Conservá las capturas base. Verificá cada cambio en 1366×768, 1920×1080 y 2560×1440 y cubrí los estados y recorridos que afecte. Para cambios alrededor del lienzo o la vista previa, ejecutá las pruebas de paridad de salida que correspondan.
