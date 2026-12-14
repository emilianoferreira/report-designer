# Prueba con usuario · R-07

**Estado.** Preparada el 2 de diciembre de 2026. Se informó que la sesión se realizó. El registro de los resultados y de la ayuda por tarea sigue pendiente.

## Preparación para quien modera

Usá una persona que no trabaje con normativa DGI. La prueba se realiza con la guía de creación de la aplicación, sin datos reales. Reservá unos 30 minutos y registrá a la persona con un código. Anotá el commit, el navegador y la resolución. Cada inicio abre un catálogo vacío. El entorno mantiene los moldes en memoria y simula HTTP 503 sólo en la consulta del dictamen.

Desde la raíz del repositorio, con las dependencias instaladas y Chrome disponible:

```sh
npm run build
node e2e/fiscal-profile/guided-feedback.cjs
node e2e/fiscal-profile/guided-feedback.cjs --manual
```

El segundo comando comprueba el entorno antes de la sesión. El tercero abre Chrome visible y deja el control a la persona. Cerrá la ventana al terminar. Conservá esta planilla en el registro de la sesión.

## Consignas para leer en orden

Pedile a la persona que piense en voz alta. Leé sólo una consigna a la vez.

1. Creá un molde de e-Factura para papel A4 usando la guía de la aplicación.
2. Creá otro molde de e-Ticket para un rollo de 80 mm.
3. En el e-Ticket, quitá el sello QR. Contame si podrías imprimir, qué te lo indica y cómo recuperarías el sello. Luego recuperalo y volvé a revisar si podés imprimir.
4. Consultá el dictamen del servidor. Contame qué pasó y qué comprobaciones podés seguir usando.
5. Antes de imprimir, señalá algo que revisarías en el papel y explicá cómo lo comprobarías.

## Observación y criterio

Registrá la primera respuesta con sus palabras. Marcá «sin ayuda», «con ayuda» o «no completada» y anotá el último punto alcanzado y las intervenciones textuales. Si se traba, primero podés repetir la consigna. Si sigue trabada, ofrecé una sola pista y registrala. Si hace falta mostrarle un control, registrá esa ayuda también.

Fecha y entorno ___ · Persona ___ · Moderación ___ · Commit ___ · Chrome y resolución ___

| Tarea | Evidencia esperada para quien modera | Resultado y tiempo | Ayuda concreta | Frase u observación |
|---|---|---|---|---|
| 1 | Molde guiado e-Factura 111 A4 abierto en el editor. | ___ | ___ | ___ |
| 2 | Molde guiado e-Ticket 101 de 80 mm abierto en el editor. | ___ | ___ | ___ |
| 3 | Identifica que la falta de QR bloquea la impresión, recupera el sello y verifica que desaparece ese bloqueo. | ___ | ___ | ___ |
| 4 | Identifica la indisponibilidad y explica que la validación del navegador sigue disponible. | ___ | ___ | ___ |
| 5 | Señala una condición física y cómo comprobarla. Por ejemplo, medir la leyenda y la fecha de vencimiento a tamaño real y contrastar con 3 mm. | ___ | ___ | ___ |

**Resultado para revisión funcional.** El criterio de R-07 requiere completar las cinco tareas y registrar si hubo ayuda en cada una. Conservá los bloqueos y las ayudas para que el responsable funcional pueda decidir el cierre. [Criterio del plan](PLAN_REMEDIACION_DGI.md) · [Cierre digital de R-07](ETAPA_3_R07.md)
