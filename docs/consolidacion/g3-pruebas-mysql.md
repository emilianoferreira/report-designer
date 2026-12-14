# G3 · Pruebas funcionales sobre MySQL

14 de diciembre de 2026 · Primer PR de consolidación · Base `e8f523b` con la aplicación de `550bf52`.

## Resultados

Ambos comandos terminaron con código 0. El [registro de evidencia](g3-evidencia.json) conserva identificadores, resultados y huellas de las ejecuciones locales. La comprobación negativa de la guarda rechazó la importación de `server/package.json`.

| Recorrido | Resultado |
|---|---|
| A4 | 45 comprobaciones en cada uno de los tres contenedores finales. Los tres confirmaron la limpieza de sus recursos. |
| Seguridad | 345 solicitudes aprobadas con dos instancias .NET y MySQL 8.4.13. |
| A5 y A6 | 34 comprobaciones y los mismos 10 casos web de G1. Las huellas HTML y PNG y el número de páginas PDF coincidieron con G1 para A4 y ticket. |
| Lotes Demo | Alta por editor, apertura por lector, EAN13, paginación, cantidades, cambio de lista, impresión térmica interceptada y exportación HTML aprobados. |
| DGI | Suite completa aprobada, incluidas 11 pruebas de sesión, las dos rondas de PDF y T-MY-FIX. El alta intermitente no se reprodujo en esta ejecución. |

DGI utilizó una guarda local equivalente mediante NODE_OPTIONS. Parte de la ejecución coincidió con A6 en bases separadas. No se cambió el comportamiento de navegación. El laboratorio seguía detenido al cierre y la huella de su volumen coincidió con la registrada en G2.

## Cómo repetirlas

Usar Node 22.17, `npm ci` en la raíz, SDK .NET 10, Chrome y Docker con MySQL 8.4.13. En Windows, Docker corre en WSL. Preparar los binarios de desarrollo siguiendo [A5](../../e2e/mysql-a5/README.md). La suite DGI también realiza estas compilaciones y necesita el entorno Python descrito en [G1](g1-linea-base.md).

```powershell
npm run test:dgi
npm run test:mysql
```

Ejecutar en secuencia para evitar compilar sobre DLL abiertas. Cada ensayo crea su propio contenedor temporal con TLS y datos sintéticos. El laboratorio personal, su configuración y sus volúmenes quedan fuera de los comandos.

El segundo comando ejecuta A6 (incluye A4 y A5) y luego Lotes Demo en otro contenedor. [El control de importaciones](../../e2e/support/mysql-only.cjs) rechaza módulos de `server/`, NestJS, TypeORM, pg y embedded-postgres. Para aplicarlo también a DGI en PowerShell, usar `$env:NODE_OPTIONS='--require=./e2e/support/mysql-only.cjs'` en una sesión dedicada desde la raíz. El control comprueba la resolución de módulos Node. La retirada física de proveedores y dependencias .NET se verificará por separado.

## De dónde salen las expectativas

- Se capturaron una vez las diez tablas de negocio sintéticas de la referencia anterior, las dos listas HTTP, una creación y siete actualizaciones de la API .NET sobre PostgreSQL. [La referencia fija](../../e2e/mysql-a5/reference.json) mantiene los decimales como texto, fechas UTC con microsegundos y campos nulos. Las actualizaciones comparten el diseño íntegro de la creación. Se siguen excluyendo de esa comparación los identificadores y marcas temporales generados en cada creación.
- Las respuestas de los cinco comprobantes y del caso de borde proceden del campo `postgres` de [las evidencias de A5](../../e2e/mysql-a5/evidence/). Las seis se contrastaron con las salidas PostgreSQL de G1. La prueba compara cada respuesta actual completa y vuelve a renderizar A4 y ticket. También se conserva la referencia numérica original para el exponente grande y la precisión decimal.
- La prueba no regenera las expectativas desde el resultado MySQL. Cualquier cambio en las referencias exige revisar el contrato y la diferencia concreta. [G2](g2-equivalencia.md) conserva el ensayo independiente de transferencia entre motores.
- [El contrato de seguridad](../../e2e/support/security-contract.mjs) comparte aserciones HTTP. El [adaptador MySQL](../../e2e/mysql-a5/security-store.mjs) consulta las tablas del contenedor para comprobar identidad, pertenencia, persistencia y ausencia de modificaciones tras las denegaciones. El contenido calculado de los comprobantes se contrasta con los resultados fijos de la función SQL histórica. Dos instancias .NET comparten sesiones y límites sobre una misma base MySQL.
- Lotes usa Demo solo en las instancias de desarrollo del ensayo. Se conservan la comprobación de producción de A4 y el comportamiento de la aplicación. No se incorporó una integración comercial.

## Alcance pendiente

Las pruebas históricas A1–A3, la comparación de motores de G2, la ruta anterior de concurrencia y las etapas de despliegue siguen disponibles con sus dependencias originales. No forman parte de `test:mysql`. El recorrido histórico de seguridad se ejecutó por separado tras extraer las aserciones compartidas y pasó. Los resultados de G3 no acreditan la recuperación operativa de MySQL ni cierran las incidencias G1-01 a G1-03.
