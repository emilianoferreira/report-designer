# Validación con NVDA · Build final

**10 de diciembre de 2026 · 21 de 21 comprobaciones aprobadas.**

- NVDA portátil 2026.3.2 y Chrome 158.0.8127.108 en Windows.
- SHA-256 del build verificado `92b4753d6eaa7bea9340c1ab19ba1c3d9bfee52bfb9b9661281ac186f1cb4103`.
- Chrome se ejecutó con un perfil aislado. Windows confirmó el primer plano de esa ventana antes de iniciar NVDA. El recorrido usó datos sintéticos y respuestas HTTP simuladas.
- Cada comprobación cotejó el anuncio de NVDA con el foco o el estado que correspondía en la interfaz. Los extractos omiten los marcadores internos del sintetizador.
- La interfaz de NVDA estaba en inglés. Los roles aparecen como `dialog`, `button` o `link` y los textos de la aplicación se conservan en español.

## Anuncios verificados

1. **Reportes · nombre del diálogo de alta y foco inicial — aprobado.** «heading · level 2 · Nuevo molde de impresión» / «Nuevo molde de impresión · dialog» / «Nombre · edit · required · Ej: Factura Contado - Empresa»
2. **Reportes · Escape vuelve a Nuevo molde — aprobado.** «banner landmark · + Nuevo molde · button»
3. **Reportes · metadatos y valor existente — aprobado.** «heading · level 2 · Editar molde» / «Editar molde · dialog» / «Nombre · edit · required · Ej: Factura Contado - Empresa · Reporte sintético de prueba»
4. **Reportes · confirmación destructiva con nombre y foco en Cancelar — aprobado.** «clickable · section · Nombre · edit · required · Reporte sintético de prueba» / «Eliminar molde · dialog · Reporte sintético de prueba Esta acción eliminará el molde y su diseño de forma permanente. No se puede deshacer.» / «clickable · Cancelar · button» / «Eliminar molde»
5. **Reportes · Mayús+Tab llega a Eliminar dentro del diálogo — aprobado.** «Eliminar · button»
6. **Reportes · Escape vuelve al disparador de borrado — aprobado.** «main landmark · Eliminar reporte · button · Eliminar» / «Eliminar reporte · button · Eliminar»
7. **Etiquetas · confirmación destructiva con nombre y foco en Cancelar — aprobado.** «Eliminar molde · dialog · Etiqueta sintética de prueba Esta acción eliminará el molde y su diseño de forma permanente. No se puede deshacer.» / «clickable · Cancelar · button» / «Eliminar molde»
8. **Etiquetas · anuncio de eliminación en curso y Escape mantiene el diálogo — aprobado.** «Eliminando molde… »
9. **Etiquetas · error de borrado y retorno al disparador — aprobado.** «main landmark · Eliminar etiqueta · button · Eliminar» / «alert · No se pudo eliminar el molde.»
10. **DGI · el acceso enfoca el encabezado del panel — aprobado.** «Herramientas y control DGI · complementary landmark · Control normativo DGI · region · Control normativo DGI · heading · level 2»
11. **DGI · selector del escenario con nombre y valor — aprobado.** «Escenario de validación · combo box · CFE ficticio · 1 artículo · collapsed»
12. **DGI · borrar el QR actualiza el diagnóstico y el resumen — aprobado.** «1 incumplimiento » / «Incumplimientos detectados Actualizado · e-Factura »
13. **DGI · el resumen anuncia el incumplimiento con el panel plegado — aprobado.** «banner landmark · DGI · · 1 incumplimiento · button»
14. **DGI · la vista previa anuncia el bloqueo de impresión — aprobado.** «main landmark · Validación de impresión  · Impresión bloqueada (1) · button · collapsed»
15. **DGI · el detalle ofrece el grupo de bloqueos — aprobado.** «Controles del contenido fiscal · region · Qué bloquea la impresión (1) · button · expanded»
16. **Calibración · nombre y estado del acceso — aprobado.** «main landmark · Calibración · button · collapsed»
17. **Calibración · primer destino de Hoja A4 por Tab — aprobado.** «Moldes de calibración · grouping · Hoja A4 · grouping · Calibración A4 · hoja de control · link»
18. **Calibración · Escape devuelve el foco al acceso — aprobado.** «Calibración · button · collapsed»
19. **Calibración · Imprimir anuncia soporte, dimensiones y escala de Hoja A4 — aprobado.** «main landmark · Impresión y exportación · grouping · Imprimir · button · Hoja A4 · 210 × 297 mm. Imprimí a tamaño real (100 %) con el tamaño indicado.»
20. **Calibración · Imprimir anuncia soporte, dimensiones y escala de Rollo térmico — aprobado.** «main landmark · Impresión y exportación · grouping · Imprimir · button · Rollo térmico · 50 × 30 mm. Imprimí a tamaño real (100 %) con el tamaño indicado. Configurá la detección de separación en la impresora.»
21. **Calibración térmica · se anuncia la página 2 de 12 — aprobado.** «Página 2 de 12 »

[Resultado por superficie](nvda-sesion-4/resultado.json) · [Registro del recorrido](nvda-sesion-4/recorrido.log) · [Huella del build](nvda-build-sha256.txt)
