# AterrizAR

Plataforma de venta de paquetes turísticos: agencias que publican paquetes (vuelo de ida y vuelta + hotel), compradores que los buscan, guardan, compran y valoran, y un administrador que gestiona usuarios, agencias y reportes. Los vuelos y sus asientos los maneja un servicio aparte (flying-service).

**Equipo:** Juan Manuel Sanchez Diaz, Elias Baron y Diego Ivan Kippes.

**Enunciado:** [Google Docs](https://docs.google.com/document/d/1n9sqzswbg9A0U5-oUGCUQGDazKaM0rrPJGt78icD9zI/edit?tab=t.0) · **Tablero:** [Trello](https://trello.com/b/2qZCDHsN/pr%C3%A1cticas-de-desarrollo-de-software)

## Índice

1. [Stack](#stack)
2. [Comandos rápidos](#comandos-rápidos)
3. [Levantar con Docker Compose](#levantar-con-docker-compose)
4. [Levantar en Kubernetes](#levantar-en-kubernetes)
5. [Tests de carga (k6)](#tests-de-carga-k6)
6. [Guion de demo](#guion-de-demo)
7. [Observabilidad y métricas](#observabilidad-y-métricas)
8. [Datos demo y funcionalidades](#datos-demo-y-funcionalidades)
9. [Tests automáticos](#tests-automáticos)
10. [Calidad de código y CI/CD](#calidad-de-código-y-cicd)
11. [Checkpoints académicos](#checkpoints-académicos)

## Stack

| Parte | Tecnología |
| --- | --- |
| Frontend | React + TypeScript + Vite + Tailwind |
| Backend | Kotlin + Java 21 + Spring Boot |
| Servicio de vuelos (flying-service) | Kotlin + Java 21 + Spring Boot |
| Seguridad | JWT con refresh token |
| Base de datos | PostgreSQL (una por servicio), migraciones con Flyway |
| Contenedores | Docker, Docker Compose y Kubernetes (Docker Desktop) |
| Observabilidad | Prometheus, Grafana, Loki y Alloy |
| Tests de carga | k6 |
| CI/CD | GitHub Actions, imágenes publicadas en Docker Hub |
| Calidad | SonarQube Cloud con cobertura JaCoCo |

## Comandos rápidos

Todos los comandos se corren desde la raíz del repositorio. Hay dos entornos: **Docker Compose** para desarrollar y **Kubernetes** para la demo de escalado. No los tengas levantados a la vez: comparten el puerto 3005 de Grafana y la memoria de Docker no alcanza para los dos.

| Quiero... | Docker Compose | Kubernetes |
| --- | --- | --- |
| Levantar la app | `docker compose up --build --watch` | `kubectl apply -k k8s/` |
| Levantar la app con Grafana | `docker compose -f docker-compose.yml -f docker-compose.observability.yml up --build --watch` | Ya viene incluido |
| Abrir la app | http://localhost:5173 | http://localhost |
| Abrir Grafana | http://localhost:3005 | http://localhost:3005 |
| Correr un test de carga | [ver Compose](#a-contra-docker-compose) | [ver Kubernetes](#b-contra-kubernetes-con-escalado) |
| Pausar | `docker compose stop` (`docker compose start` para volver) | Cerrar Docker Desktop |
| Borrar todo, incluidos los datos | `docker compose down -v` | `kubectl delete -k k8s/` |

## Levantar con Docker Compose

Requisito: Docker Desktop. Compose trae valores por defecto para desarrollo; para cambiarlos, copiá el archivo de ejemplo y editalo:

```bash
cp .env.example .env
```

### Solo la aplicación

```bash
docker compose up --build --watch
```

### Aplicación + observabilidad (Grafana, Prometheus, Loki)

```bash
docker compose -f docker-compose.yml -f docker-compose.observability.yml up --build --watch
```

### Direcciones

| Servicio | URL |
| --- | --- |
| Frontend | http://localhost:5173 |
| Backend (health) | http://localhost:8080/api/health |
| Swagger del backend | http://localhost:8080/swagger-ui.html |
| flying-service | http://localhost:8081/ping |
| Swagger de flying-service | http://localhost:8081/swagger-ui.html |
| PostgreSQL del backend | `localhost:5432` (base `aterrizar_db`, usuario `aterrizar`) |
| Grafana (solo con observabilidad) | http://localhost:3005, sin login |

Compose Watch reinicia el backend o flying-service cuando cambia su `src/main` o `build.gradle.kts`, y Gradle recompila al arrancar. Solo hace falta `--build` de nuevo si cambia un `Dockerfile` o `package.json`.

## Levantar en Kubernetes

La aplicación, sus bases y la observabilidad corren en el clúster local de Docker Desktop con los manifiestos de `k8s/`. La guía completa, con los conceptos de la materia y dónde está cada uno, está en [Docs/kubernetes.md](Docs/kubernetes.md).

### 1. Preparar el clúster (una sola vez)

Requisitos: Docker Desktop con Kubernetes habilitado (Settings > Kubernetes > Enable Kubernetes), `kubectl` y el puerto 80 libre.

```bash
# Ingress controller, para entrar por http://localhost
kubectl apply -f https://raw.githubusercontent.com/kubernetes/ingress-nginx/controller-v1.15.1/deploy/static/provider/cloud/deploy.yaml
kubectl wait -n ingress-nginx --for=condition=ready pod -l app.kubernetes.io/component=controller --timeout=120s

# metrics-server, necesario para el autoscaling (HPA)
kubectl apply -f https://github.com/kubernetes-sigs/metrics-server/releases/download/v0.9.1/components.yaml
kubectl patch deployment metrics-server -n kube-system --type=json --patch-file k8s/setup/metrics-server-patch.json

# Credenciales: copiá el ejemplo y completá los valores (git ignora k8s/secrets.env)
cp k8s/secrets.env.example k8s/secrets.env
```

Para versiones de Kubernetes anteriores a la 1.34, usá metrics-server 0.8.1 (ver [Docs/kubernetes.md](Docs/kubernetes.md)).

Si el clúster se recrea (con *Reset Kubernetes Cluster* o al cambiar su modo en Docker Desktop), se pierden el ingress controller y metrics-server: repetí este paso.

### 2. Construir las imágenes

Hay que repetirlo cada vez que cambia el código:

```bash
docker build -t aterrizar-backend:k8s ./backend
docker build -t aterrizar-flying-service:k8s ./flying.service
docker build -t aterrizar-front:k8s --build-arg VITE_API_URL=http://localhost ./front
docker build -t aterrizar-alloy:1.10.0-k8s ./k8s/observability
```

Después de reconstruir con el clúster ya levantado, hay que reiniciar los componentes. Docker Desktop crea el clúster en modo **kind** por defecto: su nodo (`desktop-control-plane`) guarda una copia propia de cada imagen y, si no se borra, sigue usando la vieja aunque reinicies.

```bash
docker exec desktop-control-plane crictl rmi aterrizar-backend:k8s aterrizar-flying-service:k8s aterrizar-front:k8s
kubectl rollout restart deployment/backend deployment/flying-service deployment/front -n aterrizar
```

Si `kubectl get nodes` muestra `docker-desktop`, el clúster está en modo kubeadm, que usa las imágenes locales directamente: alcanza con el `rollout restart`.

### 3. Levantar

```bash
kubectl apply -k k8s/
kubectl get pods -n aterrizar -w
```

Cuando todos los pods estén `Running` y `1/1`, la app está en http://localhost.

### 4. Abrir Grafana y Prometheus

Grafana y Prometheus corren dentro del clúster y se publican en tu máquina igual que la app, sin comandos extra:

| Servicio | URL |
| --- | --- |
| Grafana | http://localhost:3005, sin login |
| Prometheus | http://localhost:9090 (k6 le manda sus métricas en los tests de carga) |

Sus Services son de tipo `LoadBalancer`, y Docker Desktop los publica en `localhost`.

### Cuánto dura levantado

`kubectl apply` no deja nada corriendo en la terminal: le entrega los manifiestos al clúster y Kubernetes mantiene los pods vivos por su cuenta, y si alguno se cae lo levanta de nuevo.

| Situación | ¿Sigue corriendo? |
| --- | --- |
| Cerrás la terminal | Sí |
| Cerrás Docker Desktop | No, se detiene todo |
| Volvés a abrir Docker Desktop | Sí, los pods arrancan solos y los datos se conservan |
| `kubectl delete -k k8s/` | No: borra la app, la observabilidad y los datos de las bases |

### Problemas comunes

- **Grafana o Prometheus no responden en `localhost`:** el puerto 3005 o el 9090 está ocupado por otro proceso, por ejemplo el Grafana de Compose. Bajá Compose y mirá `kubectl get svc -n aterrizar-observability`: la columna `EXTERNAL-IP` de `grafana` y `prometheus` tiene que mostrar una IP, no `<pending>`.
- **http://localhost no responde:** falta el ingress controller del paso 1. Pasa también si el clúster se recreó.
- **La app muestra una versión vieja:** reconstruí las imágenes y reinicialas como indica el paso 2.
- **No aparecen los datos demo nuevos:** el seed agrega lo que falta pero no modifica lo que ya existe. Para arrancar de cero, `kubectl delete -k k8s/` y `kubectl apply -k k8s/` (borra los datos de las bases).
- **El HPA muestra `cpu: <unknown>`:** falta metrics-server o su parche.
- **`kubectl apply -k k8s/` falla con un error sobre `secrets.env`:** falta crear `k8s/secrets.env`.
- **Un pod queda en `ErrImagePull` o `ImagePullBackOff`:** falta construir su imagen (paso 2) o el tag no coincide con el de su manifiesto. Si es Alloy, solo afecta a los logs en Loki; la app y las métricas funcionan.

## Tests de carga (k6)

Los tests corren k6 dentro de Docker, sin instalar nada. **No levantan la aplicación**: el entorno (Compose o Kubernetes) tiene que estar corriendo antes.

| Test | Archivo | Qué hace | Duración |
| --- | --- | --- | --- |
| Smoke | `smoke.js` | 3 usuarios: verifica que todo responde | 30 s |
| Load | `load.js` | Carga esperada: sube a 20 usuarios y la sostiene | 1 min 45 s |
| Stress | `stress.js` | Escalones hasta 150 usuarios y vuelta a 5 para ver si se recupera | 3,5 min |
| Spike | `spike.js` | Salto brusco de 5 a 150 usuarios y vuelta | 1 min 50 s |
| Demo | `demo.js` | Para la presentación: 150 usuarios de golpe para que el HPA escale rápido, y vuelta a 5 | 1 min 45 s |

Cada iteración es un visitante (80%: catálogo, búsqueda, detalle, valoraciones) o un comprador (20%: favoritos, historial y, opcionalmente, una compra).

### A. Contra Docker Compose

Con la app levantada (si querés ver Grafana, con el archivo de observabilidad):

```bash
# Un test (cambiá stress.js por smoke.js, load.js o spike.js)
docker compose -f docker-compose.yml -f docker-compose.loadtest.yml run --rm k6 run stress.js

# Mandando las métricas a Grafana (dashboard "AterrizAR - Test de carga (k6)")
docker compose -f docker-compose.yml -f docker-compose.loadtest.yml run --rm k6 run -o experimental-prometheus-rw stress.js

# Los cuatro en secuencia, unos 8 minutos
docker compose -f docker-compose.yml -f docker-compose.loadtest.yml run --rm --entrypoint sh k6 all-tests.sh
```

### B. Contra Kubernetes (con escalado)

Es la forma de ver cómo el HPA suma réplicas a medida que crecen los usuarios. Necesita la app levantada en Kubernetes ([Levantar en Kubernetes](#levantar-en-kubernetes)). Abrí el dashboard en http://localhost:3005/d/aterrizar-k6 y, en otra terminal:

```bash
LOAD_BASE_URL=http://host.docker.internal LOAD_PROMETHEUS_RW_URL=http://host.docker.internal:9090/api/v1/write \
  docker compose -f docker-compose.yml -f docker-compose.loadtest.yml run --rm k6 run -o experimental-prometheus-rw -e PROB_COMPRA=0.1 demo.js
```

- `demo.js` es el más corto para ver el escalado; con `stress.js` se ve subir de a una réplica, pero tarda el doble.
- `LOAD_BASE_URL` apunta al Ingress del clúster en vez del backend de Compose.
- `LOAD_PROMETHEUS_RW_URL` y `-o experimental-prometheus-rw` mandan las métricas de k6 al Prometheus del clúster.
- Para mirar el autoscaler desde la terminal, en paralelo: `kubectl get hpa -n aterrizar -w`.

### Opciones

| Opción | Qué hace |
| --- | --- |
| `-e PROB_COMPRA=0.1` | El 10% de los compradores compra un paquete. Por defecto es 0: cada compra descuenta asientos de verdad y bloquea la edición del paquete |
| `-e ESCALA=2` | Multiplica los escalones del stress (con 5 llega a 750 usuarios) |
| `-p 5665:5665` (después de `run --rm`) | Dashboard propio de k6 en vivo en http://localhost:5665 |

Cada corrida deja un reporte HTML en `load-tests/results/` que se abre con el navegador. Umbrales, cómo leer la salida y resultados medidos en [Docs/load-testing.md](Docs/load-testing.md).

## Guion de demo

Recorrido sugerido para la presentación, con Kubernetes. Antes de empezar: clúster levantado ([Levantar en Kubernetes](#levantar-en-kubernetes)) y Compose apagado.

**1. La aplicación** (http://localhost). Cuentas en [Datos demo](#datos-demo-y-funcionalidades), todas con contraseña `12345678`.

- Visitante: catálogo, buscador con filtros y detalle de un paquete con su disponibilidad.
- `usuario@gmail.com`: favoritos, compra, historial y valoración de una compra.
- `agente@gmail.com`: Mi agencia, con sus paquetes, ventas y clientes.
- `admin@gmail.com`: ABM de usuarios y agencias, y la pestaña Reportes con los cuatro Top 5.

**2. Kubernetes.**

```bash
kubectl get all,ingress,hpa,pvc -n aterrizar                 # recursos del stack
kubectl delete pod -n aterrizar -l app.kubernetes.io/name=front
kubectl get pods -n aterrizar                                 # el Deployment recrea el pod
kubectl describe resourcequota -n aterrizar                   # cuota del namespace
```

**3. Métricas.** En Grafana (http://localhost:3005), el dashboard **AterrizAR - Overview** muestra el tráfico, la latencia, los errores y las métricas de negocio.

**4. Carga con escalado.** Abrí **AterrizAR - Test de carga (k6)** (http://localhost:3005/d/aterrizar-k6; muestra los últimos 5 minutos y se actualiza cada 5 s) y corré `demo.js` de [Contra Kubernetes](#b-contra-kubernetes-con-escalado). Dura 1 min 45 s: a los ~50 s hay 3 réplicas del backend, a los ~1:35 hay 4, y en el minuto siguiente vuelven a 1. Qué mostrar mientras corre:

| Fila del dashboard | Qué se ve |
| --- | --- |
| Carga (k6) | Usuarios virtuales subiendo hasta 150, requests por segundo y errores en 0 |
| Escalado | La CPU pasa la línea del 50% y el backend sube de 1 a 4 réplicas; en "Requests por segundo por réplica" aparece una serie por pod nuevo y la carga se reparte. Al bajar a 5 usuarios, las réplicas bajan |
| Servidor | La latencia p95 se mantiene baja mientras escala; CPU, heap y conexiones por réplica |
| Negocio | Compras y ventas de vuelos por minuto, importe comprado, logins del setup |

En todos los paneles, salvo los de la fila de carga, la curva gris punteada son los usuarios virtuales, para comparar cada métrica con la carga. Cada pod nuevo tarda entre 30 y 60 segundos en arrancar antes de aparecer.

Los márgenes del HPA son bajos a propósito para que el escalado se vea con la carga de los tests: 250m de CPU pedida por pod y objetivo del 50%, escalado hacia abajo a los 30 segundos. Están en `k8s/backend.yaml` y `k8s/flying-service.yaml`.

## Observabilidad y métricas

Prometheus lee `/actuator/prometheus` de los dos servicios Spring cada 15 segundos. Con Compose se suma con `docker-compose.observability.yml`; en Kubernetes viene incluido. Grafana trae dos dashboards en Dashboards > AterrizAR:

| Dashboard | Para qué |
| --- | --- |
| **AterrizAR - Overview** | Estado general: tráfico, latencia, errores, recursos y métricas de negocio |
| **AterrizAR - Test de carga (k6)** | Tests de carga: métricas de k6, escalado, servidor y negocio, con los usuarios virtuales superpuestos |

- **Explorar a mano:** en *Explore*, Prometheus (`aterrizar_compras_total`) o Loki (`{service="backend"}`). `up{job=~"backend|flying-service"}` verifica la recolección: `1` es que el último scrape fue exitoso.
- **Logs:** con observabilidad, los servicios escriben JSON y Alloy los envía a Loki. Registran IDs internos y roles, nunca emails, contraseñas ni tokens.
- **Cambios al dashboard:** los cambios hechos desde la UI no se guardan en el repo; exportá el JSON a `observability/grafana/provisioning/dashboards/json/`.
- **Colima:** si el puerto de Grafana no responde, `colima restart` rehace el reenvío de puertos.

Labels: `application` vale `backend` o `flying.service`; `job` vale `backend` o `flying-service`; en Kubernetes, `pod` identifica cada réplica.

### Métricas de negocio

| Métrica de Prometheus | Servicio | Qué mide | Valores de `resultado` |
| --- | --- | --- | --- |
| `aterrizar_registros_total` | Backend | Contador de registros públicos de compradores | `exitoso`, `duplicado` |
| `aterrizar_logins_total` | Backend | Contador de intentos de inicio de sesión | `exitoso`, `fallido` |
| `aterrizar_sesiones_refresh_total` | Backend | Contador de renovaciones de sesión | `exitoso`, `invalido` |
| `aterrizar_compras_total` | Backend | Contador de operaciones de compra de paquetes por resultado | `exitosa`, `repetida`, `rechazada`, `servicio_no_disponible`, `operacion_en_uso` |
| `aterrizar_compras_monto_total` | Backend | Importe acumulado de compras nuevas exitosas, al precio del paquete | — |
| `aterrizar_usuarios` | Backend | Gauge con la cantidad actual de cuentas de todos los roles en PostgreSQL | — |
| `aterrizar_ventas_vuelos_total` | flying-service | Contador de operaciones de venta de vuelos por resultado | `exitosa`, `repetida`, `sin_disponibilidad`, `vuelo_inexistente`, `conflicto` |
| `aterrizar_asientos_vendidos_total` | flying-service | Contador de asientos descontados en ventas nuevas, uno por tramo | — |

Para ver lo ocurrido en un período, los dashboards aplican `increase()` a los contadores. Para el total de usuarios se usa `max(aterrizar_usuarios)`, ya que cada réplica consulta la misma base.

### Métricas técnicas

| Métrica de Prometheus | Qué muestra Grafana |
| --- | --- |
| `http_server_requests_seconds_count` | Solicitudes por segundo por servicio, por réplica y por código HTTP; porcentaje de 4xx y 5xx |
| `http_server_requests_seconds_bucket` | Latencia p95 por servicio y los ocho endpoints con mayor p95 |
| `http_server_requests_active_seconds_gcount` | Requests en curso por servicio |
| `jvm_memory_used_bytes{area="heap"}` | Memoria heap usada, por servicio y por réplica |
| `process_cpu_usage` y `system_cpu_count` | CPU del proceso, en porcentaje y en núcleos; respecto del request del pod para el HPA |
| `hikaricp_connections_active` y `hikaricp_connections_pending` | Conexiones activas y requests esperando conexión en el pool |
| `jvm_gc_pause_seconds_sum` | Tiempo en pausas del recolector de basura |
| `up` | Réplicas activas por servicio |

Los paneles HTTP excluyen las rutas de Actuator. El volumen de logs por nivel se calcula en Loki. Para listar todas las métricas disponibles:

```promql
count by (__name__) ({job=~"backend|flying-service"})
```

## Datos demo y funcionalidades

Con el perfil `dev` (el de Compose y Kubernetes) se cargan estas cuentas, todas con contraseña `12345678`:

| Cuenta | Rol | Agencia |
| --- | --- | --- |
| `admin@gmail.com` | ADMINISTRADOR | — |
| `usuario@gmail.com` | COMPRADOR | — |
| `agente@gmail.com` | AGENTE | Viajes del Sur |
| `agente.andino@gmail.com` | AGENTE | Rumbo Andino |

También se carga Horizonte Turismo, inicialmente sin agentes. La carga conserva los registros existentes por correo y no duplica datos al reiniciar; si se elimina un registro demo, se vuelve a crear al arrancar. Está deshabilitada fuera de `dev`.

En `dev` también se crean hoteles y tres paquetes demo: Bariloche y Córdoba (Viajes del Sur), y Madrid (Rumbo Andino), con origen Buenos Aires. Se eligen vuelos futuros de ida y vuelta disponibles consultando flying-service. Si flying-service no está disponible o faltan vuelos para una ruta, se omite esa carga y se reintenta al próximo arranque.

### Catálogo y administración

Inicio muestra todos los paquetes con destino, descripción breve e imagen, también sin iniciar sesión. `GET /api/paquetes`, `GET /api/paquetes/buscar` (filtros, orden y paginación) y `GET /api/agencias` son públicos; el detalle de agencias, hoteles y paquetes y las escrituras conservan sus permisos.

El administrador accede a Usuarios, Agencias y Reportes desde Administración. El ABM incluye búsqueda, alta, edición y confirmación de baja. Usuarios incluye filtro por rol, detalle y selección de agencia para agentes. El rol se elige al crear la cuenta y no se puede cambiar después (por API, el backend devuelve HTTP 409); los agentes sí pueden cambiar de agencia. La contraseña de edición es opcional. El backend rechaza la baja de registros con referencias y la eliminación del propio administrador. Una agencia eliminada también elimina sus paquetes si ninguna referencia impide la operación.

### Paquetes favoritos

Los compradores con sesión iniciada guardan y quitan paquetes con el corazón de cada tarjeta. **Mis favoritos** reúne los paquetes guardados, del más reciente al más antiguo. Los visitantes, agentes y administradores no ven estas opciones. Los favoritos pertenecen a cada cuenta y se conservan al cerrar sesión o reiniciar la aplicación.

El backend expone `GET /api/favoritos`, `PUT /api/favoritos/{paqueteId}` y `DELETE /api/favoritos/{paqueteId}`, solo para COMPRADOR. Agregar o quitar repetidamente no duplica registros ni falla. La lista muestra los datos actuales del paquete; guardar no reserva vuelos ni congela precios. Eliminar un paquete o un comprador limpia sus favoritos.

## Tests automáticos

| Qué | Dónde | Comando |
| --- | --- | --- |
| Backend: unitarios, integración (MockMvc + H2) y arquitectura (ArchUnit) | `backend/` | `./gradlew test` |
| flying-service | `flying.service/` | `./gradlew test` |
| Frontend: lint, tests unitarios y build | `front/` | `npm run lint`, `npm test`, `npm run build` |
| Frontend: compra y valoración con Gherkin | `front/` | `npm run test:e2e` |

En Windows sin shell POSIX, usá `gradlew.bat` en lugar de `./gradlew`. `./gradlew build` también exige la cobertura mínima.

El único escenario Gherkin de Playwright describe en español cómo un comprador inicia sesión, compra un paquete desde **Home**, selecciona **Ver mis compras** y publica una valoración. La prueba usa Chrome instalado y una API simulada. Los requisitos y el modo de depuración están en la [guía del frontend](front/README.md#test-de-navegador).

## Calidad de código y CI/CD

| Workflow | Cuándo corre | Qué hace |
| --- | --- | --- |
| CI de backend, flying-service y frontend | Push y PR a `main` y `develop` | Lint, tests, build e imagen Docker (sin publicar) |
| [Code Quality](.github/workflows/sonar.yml) | Push a `develop` y PR hacia `develop` | Tests, cobertura JaCoCo y análisis de SonarQube; falla si no se cumple el Quality Gate |
| [CD](.github/workflows/cd.yml) | Merge de `release/X.Y.Z` a `main`, o tag `vX.Y.Z` | Crea el tag y publica las imágenes de los tres servicios en Docker Hub |
| [Load test](.github/workflows/load-test.yml) | Manual | Levanta el stack y corre el smoke de k6 |

- **SonarQube Cloud:** [panel del proyecto](https://sonarcloud.io/project/overview?id=dkippes_TP-PDES) con problemas detectados, cobertura y Quality Gate. Requiere el secret `SONAR_TOKEN` y Automatic Analysis desactivado. Detalles en [Docs/sonar.md](Docs/sonar.md).
- **Cobertura:** se exige **80% de cobertura de líneas en backend y en flying-service, cada uno por separado**. `check`, `build` y CI fallan si no se cumple. El frontend queda fuera del cálculo de cobertura, pero mantiene análisis estático, lint, tests y build.
- Se puede exigir el check `Sonar Quality Gate` en la protección de `develop` para bloquear merges que no cumplan los criterios.

## Checkpoints académicos

Las tareas marcadas con `[x]` tienen implementación o evidencia en el repositorio. Las tareas con `[ ]` están pendientes, incompletas o requieren confirmación, según la aclaración de cada ítem.

### Checkpoint 1

- [x] Grupo armado: integrantes listados al inicio de este README.
- [x] Setup básico del frontend: React, TypeScript, Vite y Tailwind.
- [x] Setup básico del backend: aplicación Spring Boot y servicio de vuelos.
- [x] MER / diseño de objetos: [MER](Docs/Diagrama-MER.png) y [diagrama de clases](Docs/ClassDiagram.svg).

### Checkpoint 2

Aplicación y documentación:

- [x] Enunciado: enlace disponible al inicio del README.
- [x] Stack tecnológico: definido y documentado.
- [x] Front: estructura inicial, Home, registro, login y manejo de sesión.
- [x] Back: autenticación, autorización por roles, usuarios, agencias, hoteles, paquetes e integración con vuelos.
- [x] MER / diagrama de clases: disponibles en `Docs/`.
- [ ] App: sección Admin. Incluye el ABM de usuarios y agencias y la pestaña Reportes con los cuatro Top 5. Queda pendiente la consulta administrativa de favoritos.
- [x] App: sección Usuario común. Home, autenticación, favoritos, búsqueda, detalle de paquete, compra, historial de compras y valoraciones.
- [x] Documentación (README): stack, ejecución local, pruebas y calidad de código.
- [x] Swagger: documentación OpenAPI configurada en los servicios.
- [x] Docker: Dockerfiles del frontend, backend y servicio de vuelos.
- [x] Docker Compose: configuración para levantar las aplicaciones y sus bases de datos.

Repositorio y automatización:

- [x] Git: repositorio e historial de cambios.
- [x] Issues: confirmar el uso de Issues de GitHub para el seguimiento de tareas; el README actualmente enlaza Trello.
- [x] Code Review / branch (MR/PR): trabajo con ramas y Pull Requests, con merges registrados en el historial.
- [x] C.I.: workflows de lint, tests, build y construcción de imágenes.
- [x] Calidad de código (Sonar): configuración y workflow de SonarQube Cloud.
- [ ] Quality Gate en cada PR: implementado para PR internos hacia `develop`; no cubre PR hacia otras ramas ni desde forks.
- [x] C.Delivery → imagen en DockerHub: el workflow [CD](.github/workflows/cd.yml) publica las imágenes de los tres servicios en Docker Hub al mergear una rama `release/X.Y.Z` a `main` (o al pushear un tag `vX.Y.Z`), y crea el tag automáticamente. CI sigue construyendo las imágenes con `push: false`.

Pruebas:

- [x] Test unitario: pruebas del mapeo de roles (`ProfileRoleTest`) y de funciones de autenticación del frontend con HTTP simulado.
- [x] Test de interfaz con Playwright. El escenario Gherkin cubre el recorrido de compra y valoración con una API simulada.
- [x] Test de integración: pruebas Spring Boot con MockMvc, servicios y repositorios reales usando H2. No verifican PostgreSQL/Flyway ni ambos servicios ejecutándose juntos.

### Checkpoint 3

Modelo y funcionalidades:

- [x] Perfil de agencia: registro público de una agencia junto con su responsable, y una sección del agente con sus paquetes (alta, baja y edición, que se bloquea si el paquete ya tiene compras) y sus ventas y clientes.
- [x] Reportes de administración: Top 5 de usuarios con más compras, destinos mejor valorados, agencias con más ventas y destinos más vendidos.
- [x] Roles fijos: el rol se define al crear la cuenta y no se puede cambiar después (el backend responde HTTP 409).

Infraestructura y observabilidad:

- [x] Kubernetes: manifiestos Kustomize en `k8s/` para un clúster local (Docker Desktop). Incluyen namespace con cuota, ConfigMap y Secret generado desde un archivo fuera del repo, PostgreSQL en StatefulSets, Deployments con probes de liveness y readiness, HPA del backend y de flying-service e Ingress. Ver [Levantar en Kubernetes](#levantar-en-kubernetes).
- [x] Métricas: los servicios Spring exponen `/actuator/prometheus` con métricas técnicas y de negocio (registros, logins, compras, ventas de vuelos, usuarios). Ver [Observabilidad y métricas](#observabilidad-y-métricas).
- [x] Observabilidad: Prometheus, Loki, Alloy y Grafana con los dashboards **AterrizAR - Overview** y **AterrizAR - Test de carga (k6)** y logs JSON, disponible con Docker Compose y dentro de Kubernetes.
- [x] Autoscaling bajo carga: el dashboard de k6 muestra cómo el HPA suma y quita réplicas del backend y de flying-service según los usuarios concurrentes. Ver [Guion de demo](#guion-de-demo).

Pruebas:

- [x] Tests de integración: suites Spring Boot con MockMvc y H2 para los reportes, la vista de agencia y las métricas de negocio. La comunicación con flying-service se simula con `MockRestServiceServer`.
- [x] Tests de interfaz del frontend: suites de navegador para la administración, los reportes y la sección de agencia.
- [x] Tests de carga: smoke, load, stress y spike con k6, con reporte HTML, dashboard de Grafana y un workflow manual de smoke en GitHub Actions. Ver [Tests de carga](#tests-de-carga-k6).
