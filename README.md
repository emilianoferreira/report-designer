# Report Designer

Editor web para crear, guardar y reutilizar moldes de reportes, comprobantes y etiquetas. Cada persona inicia sesión y trabaja con los permisos de la empresa activa.

- **Reportes y comprobantes.** Diseños A4 y ticket de 80 mm, campos de datos, imágenes, códigos de barras y QR, controles DGI y asistencia fiscal opcional con IA.
- **Etiquetas y lotes.** Medidas en milímetros, grilla, precios, copias por artículo, paginación y calibración. El perfil Docker de desarrollo usa datos Demo para Lotes. La integración comercial permanece deshabilitada en producción.
- **Salida.** Vista previa, impresión y exportación de HTML y JSON.

## Arquitectura

```mermaid
flowchart LR
    U["Navegador · Angular 18"] -->|HTTPS| G["Nginx · gateway TLS"]
    G --> W["Nginx · web"]
    U -->|HTTP local en Docker| W
    W -->|"/api y /health/ready"| A["ASP.NET Core 10"]
    A -->|"Entity Framework Core y MySQL Connector/NET · TLS"| D[("MySQL 8.4")]
    A -.->|"HTTPS opcional"| I["Asistencia fiscal · OpenAI"]
```

Nginx sirve Angular y reenvía las peticiones a la API. Docker aloja MySQL en desarrollo. En producción la base es externa y solo el gateway publica puertos. Al ejecutar Angular fuera de Docker, el [proxy local](proxy.conf.cjs) dirige `/api` a la API en el puerto 5080.

**Consolidación.** ASP.NET Core y MySQL son la única API y el único motor de datos. Se retiraron NestJS y TypeORM en [G7](docs/consolidacion/g7-retirada-nestjs.md) y PostgreSQL y Npgsql en [G8](docs/consolidacion/g8-retirada-postgresql.md).

## Elegir un entorno

Ejecutar desde la raíz de un clon Git. Los dos entornos tienen datos y credenciales independientes.

| Entorno | Requisitos |
| --- | --- |
| Desarrollo local y depuración | Node.js 22 desde 22.15.0 con npm, SDK .NET 10 y Docker con Compose v2 para MySQL. En Windows, WSL con Ubuntu. Para depurar, VS Code con la extensión C# y Chrome. |
| Aplicación completa en Docker | Linux o WSL, Docker con Compose v2 compatible con `!override`, Git, Python 3 y OpenSSL. Las imágenes incluyen Node y .NET. |

### Desarrollo local con el laboratorio de estudio

```sh
npm ci
dotnet restore backend-dotnet/ReportDesigner.slnx --locked-mode
```

1. En Windows, mantener `npm run study:hold` abierto en otra terminal durante la sesión.
2. Para un laboratorio nuevo ejecutar `npm run study:setup`. Si ya existe, usar `npm run study:up`. Comprobar con `npm run study:status`.
3. Ejecutar `npm run server` y, en otra terminal, `npm start`. Abrir [Angular local](http://localhost:4200) y usar la cuenta de `.local/study/credentials.txt`. La [salud de la API](http://127.0.0.1:5080/health/ready) debe responder 200.
4. Para detener, cerrar Angular y la API con Ctrl+C, ejecutar `npm run study:stop` y terminar el proceso de `study:hold`. Conservar `.local/study` y el volumen.

**Depuración en VS Code.** Con MySQL activo, abrir la raíz del repositorio y elegir **Estudio .NET + MySQL** en **Ejecutar y depurar**. Pulsar F5 para compilar e iniciar la API con `.local/study/api.env`. Para el frontend usar el perfil **ng serve**. Los perfiles de [launch.json](.vscode/launch.json) sustituyen los arranques por consola de cada servicio. Colocar puntos de interrupción y detener la depuración con Mayús+F5 antes de parar MySQL.

### Aplicación completa en Docker

En Bash, preparar las variables y la función para esta terminal. Usar una carpeta privada nueva en Linux para la primera instalación.

```bash
export PUBLIC_HOST=localhost RELEASE_TAG=$(git rev-parse --short HEAD)
export SECRETS_DIR="$HOME/designer-dev-private"
dev() {
  docker compose --env-file /dev/null -p designer-dev -f deployment/compose.yaml \
    -f deployment/development.compose.yaml "$@"
}
```

Solo la primera vez, generar credenciales, compilar y crear la cuenta de prueba.

```bash
python3 deployment/init-dev.py "$SECRETS_DIR"
dev --profile tools build
dev up -d --wait --no-build
dev run --rm --no-deps -T provision < "$SECRETS_DIR/user.json"
```

Abrir [la aplicación en Docker](http://localhost:8080) con las credenciales de `$SECRETS_DIR/user.json`. Usar `dev ps` para ver el estado y `dev stop` para detener. En otra sesión, repetir el bloque de variables y función, y ejecutar `dev up -d --wait --no-build`. Tras cambiar de revisión, volver a compilar antes de iniciar. No repetir el alta ni compartir los secretos.

## Pruebas

Con Node y las dependencias de `npm ci` instaladas, elegir el control según el cambio.

| Comando | Alcance |
| --- | --- |
| `npm run build` | Compila Angular. |
| `npm test` | Pruebas unitarias en Chrome. Ctrl+C termina el modo interactivo. |
| `npm run test:mysql` | Persistencia, seguridad, diseñador y Lotes Demo. Revisar las [compilaciones previas](e2e/mysql-a5/README.md). |
| `npm run test:e2e` | Diez casos de Playwright con sesión y MySQL sintético. Requiere las mismas compilaciones que `test:mysql`. |
| `npm run test:historical` | 28 casos recuperados de contratos, reapertura, exportación y sesiones. Requiere las mismas compilaciones que `test:mysql`. Ver [resultados y fallos históricos](docs/consolidacion/r1-cobertura.md). |
| `npm run test:concurrency` | Compara el límite de inicio de sesión en dos revisiones con 20 solicitudes por lote. Requiere el historial Git completo. |
| `npm run test:concurrency:pressure` | Repite la comparación con dos correos y 40 solicitudes simultáneas. Ejecutar por separado. Ver [requisitos y diagnóstico R2](docs/consolidacion/r2-concurrencia.md). |
| `npm run test:preproduction` | Ensayo Docker aislado con HTTPS y recreación de servicios. Ver [requisitos G5](deployment/G5.md). |
| `npm run test:release` | Respaldo, restauración y retorno de versión con datos sintéticos. Ver [requisitos G6](deployment/G6.md). |

Los tres casos HTTPS recuperados se ejecutan con `test:preproduction`. El ensayo `npm run test:concurrency:fault` induce errores deliberadamente y queda fuera de la aceptación normal.

Siguen abiertas las [incidencias G1-01, G1-02 y G1-03](docs/consolidacion/g1-linea-base.md). En R1, la reapertura y el borrador visible se verifican sobre el lienzo renderizado. Las comparaciones históricas de vista previa A4 y ticket siguen fallando y `test:historical` devuelve código 1.

## Guías

- [Aceptación final G9 e incidencias pendientes](docs/consolidacion/g9-aceptacion-final.md)
- [Matriz de aceptación de G7 y G8](docs/consolidacion/preintegracion-pr19.md)

- [Laboratorio de estudio](docs/study-lab.md) y [ejercicios de Docker](docs/docker-learning/01-exercises.md)
- [Infraestructura Docker y HTTPS](deployment/G5.md) y [respaldo y recuperación](deployment/G6.md)
- [Backend .NET](backend-dotnet/README.md) y [pruebas de etiquetas](e2e/price-labels/README.md)

<details>
<summary>Atajos del diseñador de etiquetas</summary>

| Acción | Atajo |
|---|---|
| Deshacer | Ctrl/Cmd + Z |
| Rehacer | Ctrl/Cmd + Y o Ctrl/Cmd + Shift + Z |
| Guardar | Ctrl/Cmd + S |
| Duplicar el elemento seleccionado | Ctrl/Cmd + D |
| Eliminar el elemento seleccionado | Supr o Backspace |
| Mover el elemento seleccionado | Flechas: 0,1 mm; Shift + flechas: 1 mm |
| Cancelar un arrastre o deseleccionar | Escape |
| Cambiar el zoom | Ctrl/Cmd + rueda |

Al escribir en un campo se conservan sus atajos de edición. El historial se mantiene durante la sesión del documento y se reinicia al crear o abrir otra plantilla. Grilla, ajuste a grilla y ajuste a elementos se pueden activar de forma independiente.

</details>
