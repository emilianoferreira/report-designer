# R1 · Cobertura recuperada del PR 19

En la raíz, con los [requisitos de desarrollo](../../README.md), Chrome y Docker, ejecutar `npm run test:historical`. El ejecutor A4 crea una base MySQL TLS desechable, dos API ASP.NET Core y datos sintéticos. Además de comprobar la etiqueta de propiedad, R1 exige una marca aleatoria de la ejecución para acceder por SQL. La proyección fiscal usa UTC como el contrato histórico. A5 conserva su zona habitual. Los resultados quedan en `e2e/test-results/a4-*/historical/results.json`. No publicar el directorio completo porque contiene datos de autenticación de prueba.

## Inventario de los 31 casos de 88fcee5

| Origen | Equivalente | Resultado en el candidato |
|---|---|---|
| stage0 / api-contracts | [Contratos](../../e2e/mysql-r1/api-contracts.spec.ts), esquemas, documentos, facturas, validaciones y propiedad | 21/21 |
| stage0 / editor-roundtrip | [Editor](../../e2e/mysql-r1/editor-roundtrip.spec.ts), informes A4 y ticket, etiquetas y separación de catálogos | 2/4 |
| stage8 / auth | [Sesiones](../../e2e/mysql-r1/auth.spec.ts), acceso anónimo, cambio de empresa y vencimiento | 3/3 |
| stage9 / https | [Navegador HTTPS](../../e2e/docker-g5/https-browser.mjs) en el [ensayo G5](../../deployment/G5.md) | 3/3 |

Se conserva aparte `e2e/tests/full-flow.spec.ts` para alta, edición, herramientas, vista previa y API. R1 usa las referencias originales de stage0 sin regeneración ni reintentos. Los errores de comparación se acumulan para medir también las descargas y hacen fallar el caso y el comando.

## G1-03

El selector histórico apuntaba al texto de la capa de edición. Cuando el lienzo termina de pintar, la regla `.overlay-only > .element-content` lo oculta. Se exige que el texto siga en esa capa y que sea visible en el documento de `iframe.canvas-render-frame`. Para A4 y ticket se guarda, se contrasta versión 2 y JSON con MySQL y API, y se reabre desde el catálogo en un contexto nuevo con la sesión autenticada. Pasaron el texto visible, las cinco líneas, los controles de QR o tamaño, el JSON mostrado y descargado y el HTML z-code con sus referencias.

Al vencer por SQL solo la sesión editora, el PUT devolvió 401, se mostró el aviso, Guardar quedó habilitado y el borrador visible. La fila mantuvo el diseño inicial y la versión 1. No apareció `zureo_template_molds` en localStorage.

**Dos fallos históricos quedan expuestos.** La [vista previa](../../src/app/features/template-designer/components/preview/preview.component.ts) pide la superficie de impresión. El [renderizador](../../src/app/features/template-designer/services/html-renderer.service.ts) devuelve estilos directos para la página y oculta `.element-screen-only` antes de emitir las reglas genéricas de medios. Faltan los dos bloques esperados de pantalla e impresión y difiere el HTML de referencia en ambos formatos. El fallo anterior de visibilidad impedía llegar a estas comparaciones. No se ha determinado que el resultado impreso sea incorrecto. Queda pendiente decidir el contrato visual. Sin cambios en producto, tolerancias ni referencias.

## Evidencia

- Primeros intentos del ejecutor, identificados por prefijo A4, 301f3afc (7/28, interferencia de cookies entre clientes y zona horaria), d61a90ad (26/28, primera comparación CSS). Se aislaron los clientes y se reprodujo la zona histórica.
- Candidato 620143e, 8d4e725f6d684f30bb28bd58454e7f24, 26/28 en 57,8 s. Base 08ead33, 719c53077df143ea87bdf194ed3d11e9, 26/28 en 51 s. Mismo ejecutor contra la API de cada revisión con MySQL y los mismos fuentes Angular (`git diff 08ead33 620143e -- src public` vacío). SHA-256 idénticos entre revisiones para cada HTML obtenido, A4 `3b6a1015aacd959db8813b38d895601f15c19a7b41990ae59e2c679a49be4909`, ticket `e3bd4ea152613f8d8d9965d0a574e3fe517518acabd488f042a0ee876c423323`.
- TypeScript estricto sin emisión pasó. G5 completo en WSL con imágenes ya construidas y subredes privadas de ensayo por agotamiento de redes automáticas. Se verificaron CA temporal NSS, sesión segura, host incorrecto, CA desconocida, redirección 308 y bloqueo 426 sin sesión adicional, caída y persistencia tras recreaciones.
- Continúan abiertas [G1-01, G1-02 y G1-03](g1-linea-base.md) y la [intermitencia de 18 píxeles](g8-retirada-postgresql.md). R1 no sustituye la aceptación final.
