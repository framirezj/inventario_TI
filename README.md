# Inventario Bodega TI — MVP v1

Sistema de inventario para una bodega de TI operada por 2 personas. Controla productos por **cantidad** (consumibles) y **serializados** (equipos con número de serie), compras mediante **facturas que se abren, se llenan y se cierran**, ubicaciones en árbol (estantes de bodega y destinos como oficinas o escritorios), carga inicial de equipos sin factura y trazabilidad completa por movimientos.

- **Backend:** FastAPI + SQLAlchemy 2.0 (sync) + Pydantic v2 + PostgreSQL 17
- **Frontend:** Vite + React 19 + TypeScript + Tailwind CSS v4 + shadcn/ui + TanStack Query + TanStack Table + React Hook Form + Zod
- **Auth:** `username` + PIN de 4 dígitos (hasheado con Argon2), JWT Bearer
- **Despliegue:** local (sin Docker) o en servidor dedicado con **Docker Compose** (PostgreSQL + FastAPI + Nginx)
- **Datos de prueba:** `backend/seed.py` (siembra las 11 tablas usando los servicios reales)

## Estructura del repositorio

```
inventario/
  README.md                 # este archivo
  PLAN.md                   # plan completo del MVP (modelo, reglas, API, v2 backlog)
  docker-compose.yml        # stack completo para servidor dedicado (db + backend + frontend)
  .env.docker.example       # plantilla de variables para Docker Compose
  .github/workflows/ci.yml  # CI: Alembic + pytest (backend) y tsc + vite build (frontend)
  docs/
    openapi.json            # contrato OpenAPI 3 generado desde FastAPI
    FRONTEND.md             # guía de integración para el frontend
    ejemplos.http           # peticiones de ejemplo (REST Client de VS Code / JetBrains)
  backend/
    Dockerfile
    .dockerignore
    alembic.ini             # configuración de migraciones Alembic
    alembic/                # env.py y versiones de migraciones
    pytest.ini              # configuración de tests
    tests/                  # suite pytest (2-3 tests por feature)
    app/
      main.py               # FastAPI: routers, CORS
      models.py             # importa los 11 modelos para registrar las tablas
      core/                 # config, db, security, deps, errors, responses
      features/             # auth, usuarios, categorias, proveedores, productos,
                            # ubicaciones, facturas, stock, unidades, inventario_inicial
    scripts/export_openapi.py
    seed.py
    requirements.txt
    requirements-dev.txt    # pytest + httpx
    .env.example
  frontend/
    Dockerfile
    .dockerignore
    nginx.conf              # sirve SPA y hace proxy de /api/ -> backend:8000
    src/
      app/                  # router, layout, theme (claro/oscuro), queryClient
      shared/               # api client (fetch + tipos OpenAPI), ui (shadcn), DataTable, lib
      features/             # auth, dashboard, facturas, stock, unidades,
                            # inventario-inicial, catalogo, usuarios
    .env.example
```

---

## Opción 1 — Despliegue en servidor dedicado con Docker Compose

El stack levanta 3 servicios en una red interna:
- **`db`**: PostgreSQL 17 con volumen persistente (`postgres_data`). No se expone a Internet.
- **`backend`**: FastAPI (`alembic upgrade head` + `scripts/create_admin.py` al iniciar + `uvicorn` con 2 workers, usuario no-root y healthcheck).
- **`frontend`**: Nginx sirviendo el build estático de Vite y haciendo proxy de `/api/*` → `http://backend:8000/*` (un solo puerto expuesto, sin problemas de CORS).

### Requisitos

- Docker + Docker Compose v2 instalados en el servidor dedicado.

### Pasos

```bash
# 1. Crear el archivo de entorno desde la plantilla
cp .env.docker.example .env

# 2. Editar .env y cambiar OBLIGATORIAMENTE:
#    - POSTGRES_PASSWORD (contraseña fuerte)
#    - SECRET_KEY (ej: openssl rand -hex 32)
#    - ADMIN_PIN (PIN distinto a 1234)
#    - APP_PORT (por defecto 80)
nano .env

# 3. Construir y levantar en segundo plano
docker compose up -d --build

# 4. Ver estado y logs
docker compose ps
docker compose logs -f
```

La aplicación queda disponible en `http://<IP_DEL_SERVIDOR>:<APP_PORT>/` (y el Swagger del backend en `http://<IP_DEL_SERVIDOR>:<APP_PORT>/api/docs`).

> **HTTPS recomendado:** coloca un proxy inverso delante (Caddy, Traefik, Nginx Proxy Manager o Cloudflare Tunnel) apuntando al `APP_PORT` para servir la app bajo `https://`.

### Usuario administrador inicial y datos de prueba

El contenedor **no** ejecuta `seed.py` (para no cargar datos mock en producción). En su lugar, al arrancar ejecuta automáticamente `python scripts/create_admin.py`:
- Lee `ADMIN_USERNAME`, `ADMIN_PIN` y `ADMIN_NOMBRE` desde `.env`.
- Es **idempotente**: si ese usuario ya existe, no lo toca ni falla.

Si además quieres cargar datos de demostración en una BD vacía (solo pruebas):
```bash
docker compose exec backend python seed.py
```

### Comandos útiles en el servidor

```bash
# Actualizar después de un git pull
docker compose up -d --build

# Respaldo de PostgreSQL
docker compose exec -T db pg_dump -U inventario inventario > backup_$(date +%F).sql

# Restaurar respaldo
cat backup_2026-12-29.sql | docker compose exec -T db psql -U inventario inventario

# Detener todo (conservando los datos)
docker compose down
```

---

## Opción 2 — Desarrollo local (sin Docker)

### Requisitos

- **Python 3.11+** (probado con 3.13)
- **PostgreSQL 17** corriendo localmente
- **Node.js 20+** (probado con v24.16.0)

### 1. Backend (primera vez)

```powershell
psql -U postgres -c "CREATE DATABASE inventario;"

cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env      # ajusta DATABASE_URL si hace falta
python seed.py --reset      # crea tablas + datos mock
```

### 2. Frontend (primera vez)

```powershell
cd frontend
npm install
copy .env.example .env      # VITE_API_URL=http://127.0.0.1:8000
```

### 3. Levantar ambos servicios

```powershell
# Terminal 1 — Backend (http://127.0.0.1:8000/docs)
cd backend
.venv\Scripts\python -m uvicorn app.main:app --reload

# Terminal 2 — Frontend (http://localhost:5173)
cd frontend
npm run dev
```

### Credenciales mock (creadas por `seed.py`)

| Usuario | PIN | Rol | Permisos |
|---|---|---|---|
| `admin` | `1234` | `admin` | Lectura y escritura completa |
| `bodega` | `5678` | `user` | Solo lectura (GET) |

### Migraciones con Alembic (sin borrar la BD)

El esquema ya se gestiona con **Alembic** (en Docker corre `alembic upgrade head` automáticamente al arrancar el backend). Para desarrollo local:

```powershell
cd backend

# Aplicar migraciones pendientes
.venv\Scripts\python -m alembic upgrade head

# Ver revisión actual
.venv\Scripts\python -m alembic current

# Después de cambiar un modelo SQLAlchemy, generar nueva migración
.venv\Scripts\python -m alembic revision --autogenerate -m "descripcion del cambio"

# Si tu BD local ya existía (creada antes con create_all), márcala sin borrar datos:
.venv\Scripts\python -m alembic stamp head
```

### Tests automatizados (`pytest`) y CI/CD

La suite en `backend/tests/` cubre las 10 features (2–3 tests por feature) usando una BD SQLite aislada migrada con Alembic:

```powershell
cd backend
.venv\Scripts\python -m pip install -r requirements-dev.txt
.venv\Scripts\python -m pytest -v
```

Además, [.github/workflows/ci.yml](./.github/workflows/ci.yml) ejecuta en cada `push`/`pull_request`:
- **Backend:** `alembic upgrade head` + `pytest -v`.
- **Frontend:** `npm ci` + `npm run build` (`tsc -b && vite build`).

### Regenerar contrato OpenAPI y tipos TypeScript

Cuando cambies endpoints o schemas del backend:

```powershell
cd backend
.venv\Scripts\python scripts\export_openapi.py   # actualiza ../docs/openapi.json
cd ..\frontend
npm run gen:api                                  # actualiza src/shared/api/schema.d.ts
```

---

## Estado para producción (evaluación honesta)

### ✅ Listo para uso interno / LAN / VPN

- Flujo completo de inventario (facturas abiertas/cerradas/anuladas, consumibles, equipos serializados, ubicaciones en árbol, carga inicial, kardex inmutable, roles `admin`/`user`).
- PIN hasheado con Argon2 y tokens JWT firmados con HS256.
- PostgreSQL persistente y aislado en la red Docker (sin puerto público).
- Frontend servido por Nginx con caché de assets, SPA fallback, cabeceras básicas de seguridad y proxy `/api/` (sin CORS).
- Backend ejecutándose como usuario no-root con healthchecks en los 3 servicios.

- Migraciones con **Alembic** configuradas (`alembic/versions/` + ejecución automática en Docker).
- Suite **pytest** (2–3 tests por feature) y workflow **GitHub Actions CI** en [.github/workflows/ci.yml](./.github/workflows/ci.yml).

### ⚠️ Qué conviene reforzar antes de exponerlo a Internet o escala mayor

1. **HTTPS obligatorio:** Nginx escucha en HTTP (`:80`). Usa Caddy / Traefik / Cloudflare / Nginx Proxy Manager delante para TLS.
2. **Bloqueo / rate limit en `/auth/login`:** un PIN de 4 dígitos tiene solo 10,000 combinaciones. Sin límite de intentos ni bloqueo temporal, no debe exponerse abierto a Internet.
3. **Secretos seguros:** asegúrate de cambiar `POSTGRES_PASSWORD`, `SECRET_KEY` (mínimo 32 bytes aleatorios) y `ADMIN_PIN` en `.env`.
4. **Backups automáticos:** programa un cron diario con `pg_dump` fuera del contenedor (idealmente a otro disco o almacenamiento externo).
5. **Swagger en producción:** `/api/docs` y `/api/openapi.json` siguen accesibles; si lo expones públicamente, desactívalos o protégelos desde el proxy.
6. **Reversa de facturas cerradas:** documentada para v2 en [`PLAN.md`](./PLAN.md) (sección 12).

---

## Reglas del sistema que conviene recordar

- **El stock solo se mueve con movimientos** (`entrada`, `salida`, `transferencia`, `ajuste`, `carga_inicial`).
- **Facturas:** nacen `abierta` (no tocan stock), pasan a `cerrada` (transacción única) o a `anulada` con motivo. Una factura cerrada no se edita ni se revierte en v1.
- **Unidades (equipos):** `en_bodega`, `asignado`, `en_reparo`, `dado_de_baja`, `perdido`. Los metadatos editables son `codigo_activo`, `garantia_hasta` y `observaciones` (no `numero_serie`).
- **Roles:** `admin` hace todo; `user` solo consulta y no ve la sección `Usuarios`.
- **Kardex inmutable:** no se edita ni se borra ningún movimiento.
