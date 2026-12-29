# Plan — Sistema de Inventario de Bodega TI (MVP v1 local)

> **Alcance de este documento:** v1 (MVP). La corrección/reversa de facturas cerradas mal ingresadas queda **fuera de v1** y se documenta como backlog en la **sección 12 (Versión 2)** para no implementarla hasta probar bien el MVP.

## 1. Resumen

Sistema de inventario para una bodega de TI operada por 2 personas, con roles `admin` (todo) y `user` (solo lectura). Controla productos por **cantidad** (consumibles) y **serializados** (equipos con número de serie individual), compras mediante **facturas que se abren, se llenan y se cierran**, ubicaciones en árbol (estantes de bodega y oficinas/escritorios destino), carga inicial de equipos sin factura, y trazabilidad completa por movimientos.

- **Backend:** FastAPI + SQLAlchemy 2.0 (sync) + Pydantic v2
- **Base de datos:** PostgreSQL (local)
- **Auth:** `username` + PIN de 4 dígitos, JWT Bearer
- **Interfaz del MVP:** Swagger UI (`/docs`)
- **Datos de prueba:** `seed.py` con mock data en las 11 tablas

---

## 2. Decisiones del MVP

| Tema | Decisión |
|---|---|
| Roles | `admin` hace todo; `user` solo lee |
| Seguimiento de productos | Híbrido: `cantidad` (consumibles) y `serializado` (equipos con serie) |
| Stock al cerrar factura | Sí, todo o nada. No hay recepción parcial |
| Factura anulada | Solo facturas `abierta`. Las cerradas se corrigen con ajustes/salidas |
| Facturas cerradas mal ingresadas | **En v1 no se corrigen dentro del sistema** (no hay reversa ni edición de cerradas). Los mecanismos de corrección se posponen a v2 (sección 12) |
| Asignación de equipos | Campo de texto `asignado_a` (sin tabla de empleados ni actas) |
| Bodegas | Una sola bodega, pero árbol de ubicaciones incluye destinos (oficinas, pisos, escritorios) |
| Equipos sin factura | Tipo de movimiento `carga_inicial` (no se crean tablas nuevas) |
| PIN | Se guarda hasheado; bloqueo por intentos fallidos NO se implementa en el MVP |
| Montos | `numeric(14,2)`; sin impuestos, descuentos ni moneda múltiple |
| Migraciones | `Base.metadata.create_all` + `seed.py` (Alembic opcional más adelante) |

---

## 3. Stack y dependencias

- Python 3.11+
- `fastapi`
- `uvicorn[standard]`
- `sqlalchemy>=2.0`
- `psycopg[binary]` (driver PostgreSQL v3)
- `pydantic-settings`
- `pydantic` v2
- `pwdlib[argon2]` (hash del PIN)
- `PyJWT` (token JWT HS256)
- `python-multipart` (formulario de login en Swagger)

### Correr local (sin Docker)

Requisitos: PostgreSQL instalado y corriendo en tu PC. Crear la base `inventario` una sola vez (desde pgAdmin o por consola):

```powershell
psql -U postgres -c "CREATE DATABASE inventario;"
```

Comandos (Windows PowerShell, desde la raíz del repo `inventario/`):

```powershell
cd backend

# 1. (una sola vez) entorno virtual e instalar dependencias
python -m venv .venv
.venv\Scripts\Activate.ps1          # PowerShell (en CMD: .venv\Scripts\activate.bat)
pip install -r requirements.txt

# 2. (una sola vez) configurar variables de entorno
copy .env.example .env
# editar .env y poner tu DATABASE_URL real, por ejemplo:
# DATABASE_URL=postgresql+psycopg://postgres:postgres@localhost:5432/inventario

# 3. (una sola vez, o con --reset para reiniciar los datos) crear tablas y cargar mock data
python seed.py --reset

# 4. levantar la app
uvicorn app.main:app --reload

# 5. (cuando cambie la API) regenerar el contrato para el frontend
python scripts/export_openapi.py     # escribe ../docs/openapi.json
```

Alternativa sin activar el venv cada vez (desde `backend/`):

```powershell
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python seed.py --reset
.venv\Scripts\python -m uvicorn app.main:app --reload
```

- Swagger: `http://127.0.0.1:8000/docs`
- Detener: `Ctrl+C`
- **Sin Docker por ahora:** la app y PostgreSQL corren directo en tu PC; no se incluye `docker-compose.yml`.
- El `frontend/` se construye después; consume `docs/openapi.json` y `docs/FRONTEND.md`.

---

## 4. Estructura del repositorio (monorepo) y arquitectura por features

```
inventario/                          # raíz del repo — compartido backend ↔ frontend
  README.md                          # cómo correr backend (y frontend cuando exista)
  .gitignore                         # backend/.env, .venv/, __pycache__/, node_modules/, etc.
  docs/                              # compartido: contrato + guía para el agente de frontend
    openapi.json                     # contrato generado por backend/scripts/export_openapi.py
    FRONTEND.md                      # guía de integración para construir el frontend
    ejemplos.http                    # (opcional) ejemplos de flujos con curl/HTTP
  backend/
    app/
      main.py                        # FastAPI app: routers de features, CORS, create_all
      core/                          # transversal (no es feature)
        config.py                    # Settings con pydantic-settings, lee backend/.env
        db.py                        # engine, SessionLocal, get_db, Base
        security.py                  # hash/verify PIN, crear/decodificar JWT
        deps.py                      # get_current_user, require_admin
      features/
        auth/                        # login y /auth/me
          router.py
          schemas.py
          service.py
        usuarios/                    # CRUD de usuarios, cambio de PIN
          models.py
          schemas.py
          service.py
          router.py
        categorias/                  # models.py schemas.py service.py router.py
        proveedores/                 # models.py schemas.py service.py router.py
        productos/                   # models.py schemas.py service.py router.py
        ubicaciones/                 # models.py schemas.py service.py router.py
        facturas/                    # models.py schemas.py service.py router.py (facturas + líneas + series)
        stock/                       # models.py schemas.py service.py router.py (movimientos + existencias)
        unidades/                    # models.py schemas.py service.py router.py (equipos y estados)
        inventario_inicial/          # schemas.py service.py router.py (carga inicial sin factura)
    scripts/
      export_openapi.py              # genera docs/openapi.json
    seed.py                          # mock data (usa services de las features)
    requirements.txt
    .env                             # config local real (NO se versiona)
    .env.example                     # plantilla versionada
  frontend/                          # se construye después con el agente de frontend
    README.md                        # placeholder: apunta a docs/FRONTEND.md y docs/openapi.json
```

> Cada línea de feature tipo `models.py schemas.py service.py router.py` significa un archivo por cada nombre dentro de la carpeta de esa feature.

### Reglas de la arquitectura por features (backend)

- Cada feature es una carpeta con `models.py` (SQLAlchemy), `schemas.py` (Pydantic), `service.py` (reglas de negocio) y `router.py` (endpoints). `auth` e `inventario_inicial` no tienen modelos propios.
- `core/` no importa nada de `features/`; `features/` sí puede importar `core/`.
- Un `router.py` solo usa su propio `service`/`schemas` y dependencias de `core/deps.py`; nunca importa routers de otras features.
- Entre features, los `service.py` pueden importar modelos y servicios de otras; los modelos nunca importan servicios. Dependencias: `facturas → stock, unidades`; `stock → productos, ubicaciones, unidades (modelos)`; `unidades → stock`; `inventario_inicial → stock, unidades`; `auth/usuarios → core`.
- `main.py` importa todos los routers y todos los `models.py` para que `create_all` registre las 11 tablas.

### Variables de entorno (en `backend/`)

**`backend/.env.example`** (plantilla versionada):

```
DATABASE_URL=postgresql+psycopg://postgres:postgres@localhost:5432/inventario
SECRET_KEY=cambia-estos-valores
ACCESS_TOKEN_EXPIRE_MINUTES=720
ADMIN_USERNAME=admin
ADMIN_PIN=1234
ADMIN_NOMBRE=Administrador
CORS_ORIGINS=http://localhost:5173
```

**`backend/.env`** (copia local real, en `.gitignore`; aquí se pone la dirección de la BD local):

```
DATABASE_URL=postgresql+psycopg://postgres:postgres@localhost:5432/inventario
SECRET_KEY=<clave local>
ACCESS_TOKEN_EXPIRE_MINUTES=720
ADMIN_USERNAME=admin
ADMIN_PIN=1234
ADMIN_NOMBRE=Administrador
CORS_ORIGINS=http://localhost:5173
```

- `DATABASE_URL` usa el formato `postgresql+psycopg://usuario:password@host:puerto/basedatos`.
- Ajusta usuario, contraseña y puerto a tu instalación local de PostgreSQL; la base `inventario` debe existir antes de correr `seed.py`.
- `CORS_ORIGINS`: orígenes permitidos separados por coma (el frontend local suele correr en `http://localhost:5173`).
- `core/config.py` carga `.env` con `SettingsConfigDict(env_file=".env", extra="ignore")`.

### Entregables para el frontend (handoff)

El backend debe dejar listo lo siguiente para que luego un agente de frontend construya `frontend/` sin adivinar nada:

1. **`backend/scripts/export_openapi.py`** → ejecuta `app.openapi()` y escribe `docs/openapi.json` (ruta relativa a la raíz del repo). Se regenera cada vez que cambie la API.
2. **`docs/openapi.json`** → contrato de API generado por FastAPI. Para que sea útil:
   - `tags` por feature (`auth`, `usuarios`, `categorias`, `proveedores`, `productos`, `ubicaciones`, `facturas`, `stock`, `unidades`, `inventario-inicial`),
   - `summary` y `description` en cada endpoint,
   - `response_model` explícito y respuestas de error documentadas (400, 401, 403, 404, 409, 422),
   - descripciones y ejemplos en schemas y enums.
3. **`docs/FRONTEND.md`** → guía de integración con:
   - URL base (`http://127.0.0.1:8000`) y CORS (`CORS_ORIGINS`),
   - auth: `POST /auth/login` con `application/x-www-form-urlencoded` (`username`, `password` = PIN) → `access_token`; luego `Authorization: Bearer <token>`; `GET /auth/me`; credenciales mock (`admin`/`1234`, `bodega`/`5678`),
   - roles: `admin` todo, `user` solo GET → qué ocultar/deshabilitar en la UI,
   - mapa de pantallas y flujos: login; facturas (lista con filtro por estado, detalle con cabecera/líneas/series/total, crear/editar solo `abierta`, agregar series, cerrar, anular con motivo); stock (existencias, bajo mínimo, kardex, transferir, salida, ajuste); unidades (lista con filtros, detalle, historial, asignar/devolver/reparar/baja/pérdida/reactivar, editar metadatos); inventario inicial (unidad, stock, lote); catálogo (categorías, proveedores, productos, ubicaciones en árbol); usuarios (solo admin),
   - enums y máquinas de estado (qué acciones habilitar según `facturas.estado` y `unidades.estado`),
   - formato de errores (`{"detail": "..."}`) y significado de 400/401/403/404/409/422,
   - ejemplos de request/response de los flujos clave (login, crear factura + líneas + series, cerrar, asignar unidad, carga inicial),
   - notas de UI: fechas ISO 8601, montos decimales, IDs numéricos, filtros disponibles por endpoint.
4. **CORS en `backend/app/main.py`** → `CORSMiddleware` con orígenes leídos de `CORS_ORIGINS` (default `http://localhost:5173`).
5. **`frontend/README.md`** → placeholder que indica que el frontend se construye después y apunta a `../docs/FRONTEND.md` y `../docs/openapi.json`.

---

## 5. Modelo de datos (v1)

### 5.1 Convenciones

- IDs de negocio: `bigint generated by default as identity`.
- Fechas: `timestamptz default now()` (salvo fechas de calendario: `date`).
- Enums: `text` + `CHECK` (no `CREATE TYPE`), validados también con Pydantic.
- Nombres de tablas y columnas en español, `snake_case`.
- Todos los `FK` con integridad referencial.

### 5.2 Valores de enums

| Campo | Valores |
|---|---|
| `usuarios.rol` | `admin`, `user` |
| `productos.tipo_seguimiento` | `cantidad`, `serializado` |
| `ubicaciones.tipo` | `bodega`, `zona`, `estante`, `nivel`, `oficina`, `piso`, `escritorio`, `otro` |
| `facturas.estado` | `abierta`, `cerrada`, `anulada` |
| `movimientos.tipo` | `entrada`, `salida`, `transferencia`, `ajuste`, `carga_inicial` |
| `unidades.estado` | `en_bodega`, `asignado`, `en_reparo`, `dado_de_baja`, `perdido` |

> v2 agregaría `revertida`, `reversa` y `anulada` respectivamente; **no existen en v1** (ver sección 12).

### 5.3 Tablas (11)

#### Auth

**usuarios**

| Columna | Tipo | Restricciones |
|---|---|---|
| id | bigint identity | PK |
| username | text | unique, not null |
| nombre | text | not null |
| pin_hash | text | not null (nunca se devuelve en respuestas) |
| rol | text | not null, default `'user'`, check (`admin`\|`user`) |
| activo | bool | not null, default true |
| creado_en | timestamptz | default now() |

#### Catálogo

**categorias**

| Columna | Tipo | Restricciones |
|---|---|---|
| id | bigint identity | PK |
| nombre | text | unique, not null |
| activo | bool | default true |
| creado_en | timestamptz | default now() |

**proveedores**

| Columna | Tipo | Restricciones |
|---|---|---|
| id | bigint identity | PK |
| nombre | text | not null |
| nit | text | |
| contacto | text | |
| telefono | text | |
| email | text | |
| activo | bool | default true |
| creado_en | timestamptz | default now() |

**productos**

| Columna | Tipo | Restricciones |
|---|---|---|
| id | bigint identity | PK |
| sku | text | unique, not null |
| nombre | text | not null |
| descripcion | text | |
| categoria_id | bigint | FK categorias, not null |
| unidad_medida | text | default `'unidad'` |
| tipo_seguimiento | text | not null, check (`cantidad`\|`serializado`) |
| stock_minimo | int | default 0, check `>= 0` |
| activo | bool | default true |
| creado_en | timestamptz | default now() |
| actualizado_en | timestamptz | |

**ubicaciones** (árbol auto-referenciado)

| Columna | Tipo | Restricciones |
|---|---|---|
| id | bigint identity | PK |
| codigo | text | unique |
| nombre | text | not null |
| tipo | text | not null, check (`bodega`\|`zona`\|`estante`\|`nivel`\|`oficina`\|`piso`\|`escritorio`\|`otro`) |
| parent_id | bigint | FK ubicaciones (nullable) |
| activo | bool | default true |
| creado_en | timestamptz | default now() |

#### Facturas (compras)

**facturas**

| Columna | Tipo | Restricciones |
|---|---|---|
| id | bigint identity | PK |
| proveedor_id | bigint | FK proveedores, not null |
| numero_factura | text | not null |
| fecha_factura | date | |
| fecha_recepcion | date | |
| estado | text | not null, default `'abierta'`, check (`abierta`\|`cerrada`\|`anulada`) |
| moneda | text | default `'USD'` |
| observaciones | text | |
| creado_por | bigint | FK usuarios, not null |
| creada_en | timestamptz | default now() |
| cerrada_por | bigint | FK usuarios |
| cerrada_en | timestamptz | |
| anulada_por | bigint | FK usuarios |
| anulada_en | timestamptz | |
| motivo_anulacion | text | |
| — | — | `unique (proveedor_id, numero_factura)` |

**factura_lineas**

| Columna | Tipo | Restricciones |
|---|---|---|
| id | bigint identity | PK |
| factura_id | bigint | FK facturas on delete cascade, not null |
| producto_id | bigint | FK productos, not null |
| cantidad | int | not null, check `> 0` |
| costo_unitario | numeric(14,2) | not null, check `>= 0` |
| ubicacion_destino_id | bigint | FK ubicaciones, not null |
| observacion | text | |
| creado_en | timestamptz | default now() |

**factura_linea_series** (staging de series mientras la factura está abierta; solo para productos serializados)

| Columna | Tipo | Restricciones |
|---|---|---|
| id | bigint identity | PK |
| factura_linea_id | bigint | FK factura_lineas on delete cascade, not null |
| numero_serie | text | not null, unique |

#### Stock

**movimientos** (kardex inmutable, append-only)

| Columna | Tipo | Restricciones |
|---|---|---|
| id | bigint identity | PK |
| tipo | text | not null, check (`entrada`\|`salida`\|`transferencia`\|`ajuste`\|`carga_inicial`) |
| producto_id | bigint | FK productos, not null |
| unidad_id | bigint | FK unidades (nullable; obligatorio si el producto es serializado) |
| cantidad | int | not null, check `> 0` |
| ubicacion_origen_id | bigint | FK ubicaciones |
| ubicacion_destino_id | bigint | FK ubicaciones |
| factura_id | bigint | FK facturas |
| asignado_a | text | snapshot del responsable/receptor |
| motivo | text | |
| usuario_id | bigint | FK usuarios, not null |
| fecha | timestamptz | default now() |

Reglas por tipo:

| tipo | origen | destino | factura_id | motivo | Notas |
|---|---|---|---|---|---|
| `entrada` | nulo | obligatorio | obligatorio | opcional | Solo al cerrar factura |
| `salida` | obligatorio | nulo | nulo | opcional | Consumo, pérdida, baja |
| `transferencia` | obligatorio | obligatorio | nulo | opcional | Pueden coincidir (solo cambia responsable) |
| `ajuste` | solo si es negativo | solo si es positivo | nulo | obligatorio | Solo productos `cantidad` |
| `carga_inicial` | nulo | obligatorio | nulo | obligatorio | Carga inicial / reactivación |

Además:
- Producto `serializado`: `unidad_id` obligatorio y `cantidad = 1`.
- Producto `cantidad`: `unidad_id` nulo.
- Sin endpoints de update/delete; el modelo bloquea modificaciones y borrados a nivel de evento SQLAlchemy.

**existencias** (saldo actual por producto y ubicación; caché del kardex)

| Columna | Tipo | Restricciones |
|---|---|---|
| producto_id | bigint | FK productos, PK compuesta |
| ubicacion_id | bigint | FK ubicaciones, PK compuesta |
| cantidad | int | not null, default 0, check `>= 0` |
| actualizado_en | timestamptz | |

**unidades** (equipos serializados individuales)

| Columna | Tipo | Restricciones |
|---|---|---|
| id | bigint identity | PK |
| producto_id | bigint | FK productos, not null |
| numero_serie | text | unique, not null |
| codigo_activo | text | unique |
| estado | text | not null, default `'en_bodega'`, check (`en_bodega`\|`asignado`\|`en_reparo`\|`dado_de_baja`\|`perdido`) |
| ubicacion_actual_id | bigint | FK ubicaciones (nullable; obligatoria salvo en `dado_de_baja`/`perdido`) |
| asignado_a | text | |
| factura_linea_id | bigint | FK factura_lineas (nullable; nulo si vino de carga inicial) |
| fecha_ingreso | date | not null, default current_date |
| garantia_hasta | date | |
| observaciones | text | |
| creado_en | timestamptz | default now() |
| actualizado_en | timestamptz | |

Check: `estado IN ('dado_de_baja','perdido') OR ubicacion_actual_id IS NOT NULL`.

### 5.4 Relaciones

- `productos` N:1 `categorias`
- `facturas` N:1 `proveedores`; `factura_lineas` N:1 `facturas`, `productos`, `ubicaciones`
- `factura_linea_series` N:1 `factura_lineas`
- `movimientos` N:1 `productos`, `usuarios`, `facturas`; 0..1 `unidades`; N:1 `ubicaciones` (origen y destino)
- `existencias` N:1 `productos`, `ubicaciones`
- `unidades` N:1 `productos`, `ubicaciones`, `factura_lineas` (opcional)
- `ubicaciones` auto-referencia (`parent_id`)

---

## 6. Reglas de negocio (capa `services/`)

### 6.1 Stock y existencias

- El stock **nunca se edita directamente**: todo pasa por `registrar_movimiento(session, tipo, producto, cantidad, origen, destino, unidad, factura, asignado_a, motivo, usuario)`.
- `registrar_movimiento`:
  1. Valida reglas del tipo de movimiento (tabla anterior) y coherencia serializado/cantidad.
  2. Inserta la fila en `movimientos` (con `flush`).
  3. Aplica `existencias` en la misma transacción:
     - origen → `UPDATE existencias SET cantidad = cantidad - :cantidad WHERE producto_id = ? AND ubicacion_id = ?`; si no existe fila o quedaría `< 0`, error (rollback total).
     - destino → `INSERT ... ON CONFLICT (producto_id, ubicacion_id) DO UPDATE SET cantidad = existencias.cantidad + EXCLUDED.cantidad`.
  4. No hace `commit`; lo hace el servicio de alto nivel.
- `existencias` aplica igual para serializados (conteo de unidades en la ubicación) y para consumibles.
- `movimientos` es inmutable: sin endpoints de edición/borrado y con guarda en el modelo.

Funciones de stock para consumibles:

- `transferir_stock(producto_id, origen_id, destino_id, cantidad, motivo)` → `transferencia`.
- `salida_stock(producto_id, origen_id, cantidad, asignado_a, motivo)` → `salida`.
- `ajustar_stock(producto_id, ubicacion_id, delta, motivo)` → `ajuste`; solo productos `cantidad`; `delta != 0`; positivo → destino, negativo → origen; `cantidad = abs(delta)`.

### 6.2 Facturas

- `crear_factura(proveedor_id, numero_factura, fecha_factura, fecha_recepcion, moneda, observaciones)` → nace `abierta`, `creado_por = usuario actual`. No toca stock.
- Cabecera y líneas solo se modifican si la factura está `abierta`; si no → HTTP 409.
- `agregar_linea(factura_id, producto_id, cantidad, costo_unitario, ubicacion_destino_id, observacion)`:
  - valida factura abierta y producto activo;
  - si el producto es `cantidad`, ignora series;
  - si es `serializado`, las series se agregan aparte (o en la misma petición) a `factura_linea_series`, con `numero_serie` único.
- `editar_linea` / `eliminar_linea` (solo factura abierta; eliminar arrastra sus series).
- `agregar_serie(linea_id, numero_serie)` / `eliminar_serie(serie_id)`.
- `cerrar_factura(factura_id)` — todo en una transacción:
  1. Factura `abierta` y con al menos 1 línea.
  2. Por cada línea:
     - `cantidad`: `movimiento entrada` (cantidad de la línea) → destino; existencias.
     - `serializado`: exige `count(series) == cantidad`; todas las series libres (no existentes en `unidades`); crea una `unidad` por serie con `estado = 'en_bodega'`, `ubicacion_actual_id = destino`, `factura_linea_id = línea.id`, `fecha_ingreso = fecha_recepcion o hoy`; un `movimiento entrada` por unidad (`unidad_id`, `cantidad = 1`) → destino; existencias.
  3. Elimina las filas de staging de `factura_linea_series`.
  4. Marca `cerrada`, `cerrada_por`, `cerrada_en`.
  5. `commit` único; cualquier error revierte todo.
- `anular_factura(factura_id, motivo)` — solo `abierta` → `anulada` con `anulada_por`, `anulada_en`, `motivo_anulacion` (obligatorio). Cerradas no se anulan; **en v1 no hay corrección ni reversa para facturas cerradas** (ver sección 12).
- Totales de factura: se calculan al leer (`SUM(cantidad * costo_unitario)`), no se almacenan.

### 6.3 Unidades (equipos serializados)

Estados: `en_bodega`, `asignado`, `en_reparo`, `dado_de_baja`, `perdido`. Los dos últimos son **terminales**.

| Operación | Desde | Efecto | Movimiento |
|---|---|---|---|
| `asignar_unidad(unidad_id, ubicacion_id, asignado_a)` | `en_bodega`, `asignado`, `en_reparo` | `estado = asignado`, `ubicacion_actual_id = ubicacion_id`, `asignado_a` | `transferencia` (ubicación actual → destino, snapshot `asignado_a`) |
| `devolver_unidad(unidad_id, ubicacion_id)` | `asignado`, `en_reparo` | `estado = en_bodega`, `ubicacion_actual_id = ubicacion_id`, `asignado_a = null` | `transferencia` |
| `enviar_a_reparo(unidad_id, ubicacion_taller, motivo)` | `en_bodega`, `asignado` | `estado = en_reparo`, `ubicacion_actual_id = ubicacion_taller`, `asignado_a = null` | `transferencia` |
| `dar_de_baja(unidad_id, motivo)` | `en_bodega`, `asignado`, `en_reparo` | `estado = dado_de_baja`, `ubicacion_actual_id = null`, `asignado_a = null` | `salida` (desde ubicación actual) |
| `marcar_perdida(unidad_id, motivo)` | `en_bodega`, `asignado`, `en_reparo` | `estado = perdido`, `ubicacion_actual_id = null`, `asignado_a = null` | `salida` |
| `reactivar_unidad(unidad_id, ubicacion_id, motivo)` | `dado_de_baja`, `perdido` | `estado = en_bodega`, `ubicacion_actual_id = ubicacion_id`, `asignado_a = null` | `carga_inicial` (motivo obligatorio) |
| `actualizar_datos_unidad(unidad_id, codigo_activo, garantia_hasta, observaciones)` | cualquier estado | Solo metadatos (NO permite cambiar `numero_serie` en v1) | Sin movimiento |

- Asignar exige `asignado_a` no vacío y ubicación válida (normalmente una oficina/escritorio).
- `asignar_unidad` permite reasignación directa entre personas/oficinas (no hace falta devolver primero).
- En v1 **no existe** `mover_unidad` para trasladar un equipo `en_bodega` entre estantes (queda para v2, sección 12).
- El historial de una unidad = `movimientos WHERE unidad_id = ? ORDER BY fecha`.

### 6.4 Carga inicial (sin factura)

- `cargar_unidad_inicial(producto_id, numero_serie, ubicacion_id, estado, asignado_a, codigo_activo, garantia_hasta, fecha_ingreso, motivo)`:
  - producto debe ser `serializado`;
  - `estado` permitido: `en_bodega`, `asignado`, `en_reparo` (no estados terminales);
  - si `estado = asignado`, `asignado_a` obligatorio;
  - crea `unidad` con `factura_linea_id = null`;
  - crea movimiento `carga_inicial` (destino = ubicación, `unidad_id`, `cantidad = 1`, `asignado_a` snapshot, `motivo` obligatorio, `factura_id = null`) → existencias.
- `cargar_stock_inicial(producto_id, ubicacion_id, cantidad, motivo)`:
  - producto debe ser `cantidad`;
  - movimiento `carga_inicial` → existencias.
- `cargar_inicial_lote(items)` — procesa todos los ítems en una sola transacción (todo o nada). Opcional: import CSV.

### 6.5 Reglas de acceso

- Todo lo que no sea GET exige rol `admin`; si no → 403.
- `user` solo tiene endpoints GET.
- El usuario debe estar `activo` para autenticarse.

---

## 7. API REST (v1)

Prefijo base: `/`. Swagger en `/docs`.

### Auth

| Método | Ruta | Rol | Descripción |
|---|---|---|---|
| POST | `/auth/login` | público | Form `username` + `password` (el PIN). Devuelve `{access_token, token_type, usuario}` |
| GET | `/auth/me` | autenticado | Datos del usuario actual |

- JWT HS256, `sub` = id de usuario, `exp` = ahora + `ACCESS_TOKEN_EXPIRE_MINUTES`.
- `OAuth2PasswordBearer(tokenUrl="/auth/login")` para que el botón *Authorize* de Swagger funcione.
- Se usa el campo `password` del formulario OAuth2 para transportar el PIN.

### Usuarios (admin)

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/usuarios` | Listar |
| POST | `/usuarios` | Crear (`username`, `nombre`, `pin`, `rol`) |
| PATCH | `/usuarios/{id}` | Editar `nombre`, `rol`, `activo` |
| PATCH | `/usuarios/{id}/pin` | Cambiar PIN |

### Catálogo y ubicaciones

| Método | Ruta | Rol | Descripción |
|---|---|---|---|
| GET | `/categorias`, `/proveedores`, `/productos`, `/ubicaciones` | autenticado | Listar (con filtros simples: `activo`, `q`) |
| GET | `.../{id}` | autenticado | Detalle |
| POST / PATCH | `/categorias`, `/proveedores`, `/productos`, `/ubicaciones` | admin | Crear / editar |
| — | DELETE | — | No se borra: se desactiva con `activo = false` |

### Facturas

| Método | Ruta | Rol | Descripción |
|---|---|---|---|
| GET | `/facturas` | autenticado | Listar (filtros `estado`, `proveedor_id`) |
| GET | `/facturas/{id}` | autenticado | Cabecera + líneas + series + total |
| POST | `/facturas` | admin | Crear factura `abierta` |
| PATCH | `/facturas/{id}` | admin | Editar cabecera (solo abierta) |
| POST | `/facturas/{id}/lineas` | admin | Agregar línea (puede incluir `series: []` si es serializado) |
| PATCH | `/facturas/{id}/lineas/{linea_id}` | admin | Editar línea (solo abierta) |
| DELETE | `/facturas/{id}/lineas/{linea_id}` | admin | Eliminar línea (solo abierta) |
| POST | `/facturas/{id}/lineas/{linea_id}/series` | admin | Agregar serie(s) |
| DELETE | `/facturas/{id}/lineas/{linea_id}/series/{serie_id}` | admin | Quitar serie |
| POST | `/facturas/{id}/cerrar` | admin | Cerrar factura (transaccional) |
| POST | `/facturas/{id}/anular` | admin | Anular factura abierta (`motivo`) |

> Sin endpoints de reversa ni de edición de facturas cerradas en v1 (sección 12).

### Stock

| Método | Ruta | Rol | Descripción |
|---|---|---|---|
| GET | `/stock` | autenticado | Existencias (filtros `producto_id`, `ubicacion_id`, `solo_con_stock`) |
| GET | `/stock/bajo-minimo` | autenticado | Productos `cantidad` con saldo total `< stock_minimo` |
| GET | `/productos/{id}/kardex` | autenticado | Movimientos del producto ordenados por fecha |
| POST | `/stock/transferir` | admin | Transferencia entre ubicaciones |
| POST | `/stock/salidas` | admin | Salida/consumo |
| POST | `/stock/ajustes` | admin | Ajuste ± |

### Unidades

| Método | Ruta | Rol | Descripción |
|---|---|---|---|
| GET | `/unidades` | autenticado | Listar (filtros `estado`, `ubicacion_id`, `producto_id`, `q` por serie/código) |
| GET | `/unidades/{id}` | autenticado | Detalle |
| GET | `/unidades/{id}/historial` | autenticado | Movimientos de la unidad |
| PATCH | `/unidades/{id}` | admin | Metadatos (código de activo, garantía, observaciones) |
| POST | `/unidades/{id}/asignar` | admin | `{ubicacion_id, asignado_a}` |
| POST | `/unidades/{id}/devolver` | admin | `{ubicacion_id}` |
| POST | `/unidades/{id}/reparar` | admin | `{ubicacion_id, motivo}` |
| POST | `/unidades/{id}/baja` | admin | `{motivo}` |
| POST | `/unidades/{id}/perdida` | admin | `{motivo}` |
| POST | `/unidades/{id}/reactivar` | admin | `{ubicacion_id, motivo}` |

### Inventario inicial

| Método | Ruta | Rol | Descripción |
|---|---|---|---|
| POST | `/inventario-inicial/unidades` | admin | Cargar un equipo existente sin factura |
| POST | `/inventario-inicial/stock` | admin | Cargar consumibles sin factura |
| POST | `/inventario-inicial/lote` | admin | Lista de unidades y/o consumibles en una transacción |

---

## 8. Datos mock (`seed.py`)

- `python seed.py` siembra solo si la BD está vacía; `python seed.py --reset` hace `TRUNCATE ... RESTART IDENTITY CASCADE` y vuelve a sembrar.
- Los datos se generan **usando los services** (cerrar factura, carga inicial, asignar, salida, ajuste), no con inserts directos, para que `existencias` y `movimientos` cuadren.
- Fechas relativas a hoy; series y códigos deterministas.

| Tabla | Contenido |
|---|---|
| usuarios | `admin` / PIN `1234` (rol `admin`) y `bodega` / PIN `5678` (rol `user`) |
| categorias | Laptops, Monitores, Periféricos, Redes, Consumibles |
| proveedores | TecnoImport S.A., Distribuidora Andina, Redes del Sur |
| ubicaciones | `Bodega TI → Estante A → Nivel 1 / Nivel 2`, `Estante B → Nivel 1`; `Edificio Central → Piso 1 → Recepción`, `Piso 2 → Oficina Contabilidad`, `Oficina Sistemas`; `Servicio Técnico` |
| productos | Serializados: Laptop Lenovo ThinkPad T14, Monitor Dell 24", Switch Cisco 24p, Router MikroTik. Por cantidad: Cable HDMI 2m, Mouse USB, Teclado USB, Toner HP 26A, Patch cord Cat6 (alguno con stock bajo mínimo) |
| facturas | 1 `cerrada` (líneas de ambos tipos), 1 `abierta` (con líneas y series en staging lista para cerrar), 1 `anulada` con motivo |
| factura_lineas | Varias por factura, con costos y destinos distintos |
| factura_linea_series | Series de la factura abierta (staging) |
| unidades | De la factura cerrada + de carga inicial, cubriendo todos los estados: `en_bodega`, `asignado` (ej. "María López" en Oficina Contabilidad), `en_reparo`, `dado_de_baja`, `perdido` |
| movimientos | Todos los tipos: `entrada`, `carga_inicial`, `transferencia`, `salida`, `ajuste` (+/-) |
| existencias | Generadas automáticamente; saldos en bodega y oficinas |

Credenciales y pasos de prueba se documentan en el README.

---

## 9. Casos cubiertos y fuera de alcance (v1)

### Cubierto

- Factura abierta → líneas/series → cerrar (todo o nada) → stock y unidades disponibles; anular si está abierta.
- Productos híbridos (cantidad y serializados).
- Carga inicial de equipos/consumibles sin factura con su estado real.
- Ubicaciones en árbol (bodega/estantes y destinos: oficinas, pisos, escritorios, servicio técnico).
- Ciclo del equipo: asignar, reasignar, devolver, reparar, baja, pérdida, reactivar; historial completo.
- Ciclo del consumible: entrada, transferencia, salida (con `asignado_a`), ajuste ±.
- Kardex por producto, trazabilidad por unidad, stock mínimo.
- Roles admin/user.

### Fuera del MVP (v1)

- **Corrección/reversa de facturas cerradas mal ingresadas** (reversa, edición de campos no-stock de una cerrada, `mover_unidad` entre estantes, corrección de `numero_serie`): todo esto es **v2**, ver sección 12.
- Impuestos, descuentos, moneda múltiple, pagos.
- Devolución a proveedor / nota de crédito formal (se aproxima con salida/ajuste).
- Órdenes de compra, aprobaciones, cotizaciones.
- Gestión de garantía (solo se guarda `garantia_hasta`) y mantenimiento preventivo.
- Etiquetas QR/código de barras y actas imprimibles.
- Reporte de valorización de inventario.
- Conteo cíclico asistido (diferencias vía ajustes manuales).
- Auditoría de cambios de catálogo (solo se registra en facturas y movimientos).
- Múltiples bodegas/sedes.
- Bloqueo de PIN por intentos fallidos.

---

## 10. Orden de implementación (v1)

1. **Scaffold:** monorepo (`backend/`, `frontend/` placeholder, `docs/`, `README.md`, `.gitignore`), estructura por features en `backend/app/`, `core/` (`config.py`, `db.py`, `security.py`, `deps.py`), `requirements.txt`, `backend/.env.example`, `backend/.env`, `main.py` con `create_all` y CORS.
2. **Modelos:** las 11 tablas con constraints y relaciones.
3. **Auth y usuarios:** hash de PIN, JWT, `deps.py`, router `auth` y `usuarios`.
4. **Catálogo y ubicaciones:** schemas, routers CRUD (desactivar en vez de borrar).
5. **Servicio de stock:** `registrar_movimiento`, transferencia, salida, ajuste.
6. **Facturas:** servicio (abrir, líneas, series, cerrar, anular) + router.
7. **Unidades:** servicio de estados + router.
8. **Inventario inicial:** servicios y router (incluido lote).
9. **Seed:** `seed.py` con `--reset` usando los services.
10. **README raíz** con setup del backend, credenciales de prueba y comandos (sin Docker).
11. **Handoff frontend:** `backend/scripts/export_openapi.py`, generar `docs/openapi.json`, redactar `docs/FRONTEND.md` (y opcional `docs/ejemplos.http`), enriquecer OpenAPI (tags, summaries, errores documentados), `frontend/README.md` placeholder.

> No implementar nada de la sección 12 (v2) durante v1.

## 11. Criterios de aceptación (v1)

- `admin` puede loguearse y operar; `bodega` (rol `user`) recibe 403 en cualquier POST/PATCH/DELETE y 200 en GET.
- Una factura abierta con líneas no altera `existencias`, `unidades` ni `movimientos`.
- Cerrar factura con series incompletas o repetidas falla y no deja cambios parciales.
- Cerrar factura correcta crea `unidades`, `movimientos` de `entrada` y actualiza `existencias`.
- Factura cerrada no se puede editar ni anular (409). No existe endpoint de reversa ni de edición de cerradas en v1.
- Transferencia, salida y ajuste actualizan `existencias`; una operación que dejaría saldo negativo falla y revierte.
- Asignar/devolver/reparar/baja/pérdida/reactivar actualizan `unidades` y dejan su movimiento en el historial.
- La carga inicial crea movimientos `carga_inicial` con factura nula.
- `seed.py --reset` deja las 11 tablas pobladas y los saldos de `existencias` coinciden con los movimientos.

---

## 12. Versión 2 (backlog) — Corrección de facturas mal ingresadas

> **No implementar en v1.** Se retoma cuando el MVP esté probado y en uso, y solo si estos casos aparecen en la práctica.

### 12.1 Problema

Si una factura se cierra con errores (duplicada, proveedor equivocado, producto/cantidad/serie/destino equivocados), en v1 no hay forma de corregirla dentro del sistema: una factura cerrada no se edita ni se anula. Mientras está **abierta** el problema no existe: se edita o se anula y se rehace.

### 12.2 Mecanismos previstos

1. **Reversa de factura cerrada** — `POST /facturas/{id}/revertir` (solo admin, `motivo` obligatorio):
   - Nuevo estado de factura: `revertida` (distinto de `anulada`, que es la que nunca surtió efecto).
   - Nuevo tipo de movimiento: `reversa` (origen obligatorio, `factura_id` obligatorio = factura original, `motivo` obligatorio, `unidad_id` si es serializado).
   - Condiciones para poder revertir (si no se cumplen, error claro indicando qué hacer primero):
     - Cada equipo de la factura debe estar `en_bodega` y en la ubicación destino original (si está asignado, primero `devolver_unidad`; si se movió, `mover_unidad`).
     - Para consumibles, `existencias` en el destino original debe alcanzar la cantidad facturada (si ya se consumió o movió, primero devolver/ajustar).
   - En una transacción:
     1. Un movimiento `reversa` por línea (consumibles) o por unidad (serializados) desde el destino original → `existencias` baja.
     2. Las unidades pasan a un nuevo estado terminal `anulada` (`ubicacion_actual_id = null`, `asignado_a = null`); se conservan para trazabilidad.
     3. Factura → `revertida` con usuario, fecha y motivo.
   - Índices únicos parciales en `unidades.numero_serie` y `unidades.codigo_activo` (`WHERE estado <> 'anulada'`) para que las series de unidades anuladas puedan reutilizarse al volver a ingresar la factura correctamente.
2. **`mover_unidad(unidad_id, ubicacion_id, motivo)`** — `POST /unidades/{id}/mover`: traslada un equipo `en_bodega` entre ubicaciones con movimiento `transferencia` (útil también para corregir destino).
3. **Correcciones administrativas en factura cerrada:** permitir editar solo campos que no afectan stock (fechas, número, observaciones, `costo_unitario`) validando unicidad de proveedor+número.
4. **Corrección de `numero_serie`** en `actualizar_datos_unidad`, validando unicidad, para errores de tipeo.
5. **Correcciones con herramientas existentes** (sin desarrollo nuevo): destino equivocado de consumibles → `transferencia`; cantidad/producto equivocado de consumible → `ajuste −` en el incorrecto y `ajuste +` en el correcto con motivo "corrección factura X"; equipo equivocado → baja con motivo + `carga_inicial` de la correcta.

### 12.3 Cambios de esquema que implicaría (solo v2)

- `facturas.estado`: + `revertida`.
- `movimientos.tipo`: + `reversa`.
- `unidades.estado`: + `anulada`.
- Índices únicos parciales de `numero_serie` y `codigo_activo` (excluyendo `anulada`).
- Endpoints nuevos: `POST /facturas/{id}/revertir`, `POST /unidades/{id}/mover`; PATCH de campos no-stock en factura cerrada; `numero_serie` editable en PATCH de unidad.

---

## 13. Recordatorio de comandos (sin Docker)

Todo corre local en tu PC con tu PostgreSQL instalado. Desde la raíz del repo `inventario/`:

```powershell
cd backend

# --- Solo la primera vez ---
psql -U postgres -c "CREATE DATABASE inventario;"   # crear la base (si no existe; se puede correr desde cualquier carpeta)
python -m venv .venv                                 # crear entorno virtual
.venv\Scripts\Activate.ps1                           # activarlo (CMD: .venv\Scripts\activate.bat)
pip install -r requirements.txt                      # instalar dependencias
copy .env.example .env                               # crear .env y editar DATABASE_URL
python seed.py --reset                               # crear tablas + datos mock

# --- Para levantar la app cada día (desde backend/) ---
.venv\Scripts\Activate.ps1                           # (si no está activado)
uvicorn app.main:app --reload                        # http://127.0.0.1:8000/docs

# --- Regenerar contrato para el frontend (desde backend/) ---
python scripts/export_openapi.py                     # escribe ../docs/openapi.json
```

- Sin activar el venv (desde `backend/`): `.venv\Scripts\python -m uvicorn app.main:app --reload`
- Reiniciar datos mock (desde `backend/`): `.venv\Scripts\python seed.py --reset`
- Detener la app: `Ctrl+C`
- Usuarios mock: `admin` / PIN `1234` (admin) y `bodega` / PIN `5678` (user)
- Si PowerShell bloquea `Activate.ps1`: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`
- El `frontend/` vive en la raíz del repo y consume `docs/FRONTEND.md` + `docs/openapi.json`; el `README.md` raíz llevará estos mismos comandos.
