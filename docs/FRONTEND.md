# Guía para construir el frontend — Inventario Bodega TI (MVP v1)

> Este documento es el handoff del backend al frontend. El contrato exacto (tipos, campos, códigos de respuesta) está en [`openapi.json`](./openapi.json), generado desde FastAPI. Si algo difiere entre este texto y `openapi.json`, manda `openapi.json`.

## 1. Resumen

- Backend local: `http://127.0.0.1:8000` (Swagger en `http://127.0.0.1:8000/docs`, contrato en `http://127.0.0.1:8000/openapi.json`).
- CORS permitido por defecto para `http://localhost:5173` (configurable con `CORS_ORIGINS` en `backend/.env`, orígenes separados por coma).
- API REST JSON, nombres de campos en `snake_case`, IDs numéricos, fechas `YYYY-MM-DD`, timestamps ISO 8601 con zona horaria, montos como string decimal (`"1150.00"`).
- No hay paginación: los listados devuelven todos los registros que cumplan los filtros (el catálogo mock es pequeño). Filtra en el backend con los query params documentados y luego ordena/filtra en el cliente si hace falta.
- No hay endpoints `DELETE` para catálogo (categorías, proveedores, productos, ubicaciones): se **desactivan** con `PATCH { activo: false }`. Sí existen `DELETE` para líneas y series de una factura **abierta**.

## 2. Autenticación y roles

### Login

`POST /auth/login` con `Content-Type: application/x-www-form-urlencoded` (no JSON):

```
username=admin&password=1234
```

> En el campo `password` va el **PIN de 4 dígitos**. Es el flujo OAuth2 password para que funcione el botón *Authorize* de Swagger.

Respuesta `200`:

```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIs...",
  "token_type": "bearer",
  "usuario": { "id": 1, "username": "admin", "nombre": "Administrador", "rol": "admin", "activo": true, "creado_en": "..." }
}
```

- Guarda `access_token` (localStorage/sessionStorage o memoria) y envíalo en cada petición: `Authorization: Bearer <token>`.
- El token expira a las `ACCESS_TOKEN_EXPIRE_MINUTES` (720 min por defecto). Si cualquier petición responde `401`, limpia la sesión y vuelve al login.
- `GET /auth/me` devuelve el usuario autenticado (útil al recargar la app para restaurar la sesión y saber el rol).

### Credenciales mock (las crea `seed.py`)

| username | PIN | rol | Puede |
|---|---|---|---|
| `admin` | `1234` | `admin` | Todo (GET + POST/PATCH/DELETE) |
| `bodega` | `5678` | `user` | Solo GET; también ve `/auth/me` |

### Matriz de permisos

| Recurso | GET | POST / PATCH / DELETE |
|---|---|---|
| `/auth/login`, `/` | público | — |
| `/auth/me` | cualquier usuario autenticado | — |
| `/usuarios` (incluye `/usuarios/{id}/pin`) | **solo admin** (si no, 403) | solo admin |
| `/categorias`, `/proveedores`, `/productos`, `/ubicaciones` | autenticado | solo admin |
| `/facturas` (cabecera, líneas, series, cerrar, anular) | autenticado | solo admin |
| `/stock`, `/stock/bajo-minimo`, `/productos/{id}/kardex` | autenticado | — |
| `/stock/transferir`, `/stock/salidas`, `/stock/ajustes` | — | solo admin |
| `/unidades`, `/unidades/{id}`, `/unidades/{id}/historial` | autenticado | — |
| `/unidades/{id}` (PATCH), `/asignar`, `/devolver`, `/reparar`, `/baja`, `/perdida`, `/reactivar` | — | solo admin |
| `/inventario-inicial/*` | — | solo admin |

**En la UI:** si `usuario.rol !== "admin"`, oculta o deshabilita todos los botones de acción (crear/editar/cerrar/anular/asignar/etc.), muestra solo vistas de consulta y oculta la sección de Usuarios. El backend igual responde `403` si un `user` intenta escribir.

## 3. Formato de errores

Los errores de negocio y de auth devuelven `{ "detail": "mensaje en español listo para mostrar" }`:

| Código | Significado | Ejemplo |
|---|---|---|
| `400` | Regla de negocio incumplida | cerrar una factura sin líneas; ajuste con motivo en blanco; operar stock de un serializado por `/stock` |
| `401` | No autenticado / token inválido o expirado / PIN incorrecto | → ir a login |
| `403` | Se requiere rol admin | usuario `user` intentando escribir, o `GET /usuarios` |
| `404` | Recurso no encontrado | producto/ubicación/factura/unidad inexistente |
| `409` | Conflicto con el estado actual o duplicado | editar factura cerrada; stock insuficiente; serie duplicada; SKU duplicado; transición de unidad no permitida |
| `422` | Error de validación de Pydantic/FastAPI | falta un campo, tipo incorrecto, PIN que no tiene 4 dígitos, `delta = 0`, cuerpo inválido |

- `400/401/403/404/409` → `detail` es un **string**.
- `422` → `detail` es un **array** de `{ loc, msg, type }` (formato estándar de FastAPI); mapéalo a un mensaje legible.

## 4. Enums y estados

| Campo | Valores |
|---|---|
| `usuarios.rol` | `admin`, `user` |
| `productos.tipo_seguimiento` | `cantidad` (consumibles, se controla por conteo), `serializado` (equipos con número de serie y unidad individual) |
| `ubicaciones.tipo` | `bodega`, `zona`, `estante`, `nivel`, `oficina`, `piso`, `escritorio`, `otro` |
| `facturas.estado` | `abierta`, `cerrada`, `anulada` |
| `movimientos.tipo` | `entrada`, `salida`, `transferencia`, `ajuste`, `carga_inicial` |
| `unidades.estado` | `en_bodega`, `asignado`, `en_reparo`, `dado_de_baja`, `perdido` |

### Máquina de estados — Factura

```
abierta ──(cerrar: ≥1 línea y series completas)──▶ cerrada   (solo lectura en v1)
abierta ──(anular + motivo)──────────────────────▶ anulada   (solo lectura)
```

| Estado | Cabecera/líneas/series | Cerrar | Anular |
|---|---|---|---|
| `abierta` | editable (PATCH, agregar/editar/eliminar líneas y series) | sí | sí (con motivo) |
| `cerrada` | solo lectura | no (409) | no (409) |
| `anulada` | solo lectura | no (409) | no (409) |

- **Una factura abierta NO afecta stock, existencias, unidades ni movimientos.** Solo al cerrarla se crean las unidades, los movimientos `entrada` y se actualiza `existencias`.
- Al anular una factura abierta se borran sus series en staging (esos números quedan libres) pero las líneas se conservan para consulta.
- En v1 **no existe reversa** de facturas cerradas. En la UI de una factura cerrada no muestres botones de editar/anular/cerrar; en una anulada no muestres acciones.

### Máquina de estados — Unidad (equipo serializado)

| Estado | Acciones disponibles (admin) |
|---|---|
| `en_bodega` | `asignar`, `reparar`, `baja`, `perdida` (+ PATCH metadatos) |
| `asignado` | `asignar` (reasignación directa), `devolver`, `reparar`, `baja`, `perdida` (+ PATCH) |
| `en_reparo` | `asignar` (reasignación directa), `devolver`, `baja`, `perdida` (+ PATCH) |
| `dado_de_baja` | `reactivar` (+ PATCH) |
| `perdido` | `reactivar` (+ PATCH) |

- Cada acción (salvo PATCH) genera un movimiento en el historial de la unidad: `transferencia` (asignar/devolver/reparar), `salida` (baja/pérdida), `carga_inicial` (reactivar).
- `asignar` exige `ubicacion_id` (normalmente una oficina/escritorio) y `asignado_a` no vacío. `devolver` exige `ubicacion_id` (normalmente un nivel/estante de bodega). `reparar` exige `ubicacion_id` (taller) y `motivo`. `baja`/`perdida` exigen `motivo`. `reactivar` exige `ubicacion_id` y `motivo`.
- Los estados terminales `dado_de_baja` y `perdido` dejan la unidad sin ubicación ni responsable (la UI debe mostrar "—" en ubicación/asignado).
- PATCH `/unidades/{id}` solo acepta `codigo_activo`, `garantia_hasta`, `observaciones`; enviar cualquier otro campo (p. ej. `numero_serie`) da `422`.

## 5. Mapa de pantallas y flujos sugeridos

Rutas de frontend sugeridas (adapta al router que uses). Todas requieren sesión salvo `/login`.

| Pantalla | Endpoints que usa |
|---|---|
| **Login** | `POST /auth/login` |
| **Dashboard / inicio** | `GET /stock/bajo-minimo`, `GET /facturas?estado=abierta`, `GET /unidades?estado=en_reparo`, `GET /unidades?estado=asignado` (contadores) |
| **Facturas — lista** | `GET /facturas?estado=&proveedor_id=` |
| **Factura — detalle** | `GET /facturas/{id}`, y si está abierta: `PATCH /facturas/{id}`, `POST/PATCH/DELETE .../lineas`, `POST/DELETE .../series`, `POST .../cerrar`, `POST .../anular` |
| **Factura — nueva** | `POST /facturas` → redirigir al detalle (luego agregar líneas/series y cerrar) |
| **Stock / existencias** | `GET /stock?producto_id=&ubicacion_id=&solo_con_stock=true`; acciones admin: `POST /stock/transferir`, `POST /stock/salidas`, `POST /stock/ajustes` |
| **Stock bajo mínimo** | `GET /stock/bajo-minimo` |
| **Kardex** (desde producto o stock) | `GET /productos/{id}/kardex?tipo=&desde=&hasta=` |
| **Unidades — lista** | `GET /unidades?estado=&ubicacion_id=&producto_id=&q=` |
| **Unidad — detalle** | `GET /unidades/{id}`, `GET /unidades/{id}/historial`; acciones admin: `PATCH /unidades/{id}`, `POST /unidades/{id}/{asignar|devolver|reparar|baja|perdida|reactivar}` |
| **Inventario inicial** | `POST /inventario-inicial/unidades`, `POST /inventario-inicial/stock`, `POST /inventario-inicial/lote` (tabs: Unidad / Stock / Lote) |
| **Catálogo — categorías / proveedores / productos** | CRUD con `GET`, `POST`, `PATCH` (desactivar = `PATCH { activo: false }`) |
| **Catálogo — ubicaciones** | `GET /ubicaciones` (armar árbol con `parent_id`) + `POST`/`PATCH` |
| **Usuarios** (solo admin) | `GET/POST/PATCH /usuarios`, `PATCH /usuarios/{id}/pin` |

### Flujos clave

1. **Compra con factura**: crear factura (abierta) → agregar líneas (elegir producto, cantidad, costo, ubicación destino; si el producto es serializado, capturar los números de serie) → revisar total → **cerrar** → el stock y las unidades ya están disponibles. Si algo está mal antes de cerrar: editar o **anular con motivo**.
2. **Cierre rechazado**: si una línea serializada no tiene exactamente `cantidad` series (o una serie ya existe como unidad), `POST /facturas/{id}/cerrar` responde `409` con el detalle y **no deja cambios parciales**. En la UI indica qué línea/serie falta (el detalle del error lo dice; también puedes comparar `lineas[].series.length` vs `lineas[].cantidad`).
3. **Consumible**: `POST /stock/transferir` (entre ubicaciones), `POST /stock/salidas` (consumo, con `asignado_a` opcional), `POST /stock/ajustes` (`delta` positivo o negativo, `motivo` obligatorio).
4. **Equipo serializado**: usar siempre `/unidades/{id}/...` (nunca `/stock/*`, que rechaza serializados con 400).
5. **Carga inicial** (equipos/consumibles que ya existían sin factura): `POST /inventario-inicial/unidades` (estado real: `en_bodega`, `asignado` o `en_reparo`; si es `asignado`, `asignado_a` obligatorio), `POST /inventario-inicial/stock` (solo productos `cantidad`) o `POST /inventario-inicial/lote` (varias unidades y/o consumibles en una transacción: todo o nada).
6. **Sesión**: al montar la app, si hay token guardado llama `GET /auth/me`; si da 401 borra el token y muestra login.

## 6. Referencia rápida de endpoints

### Auth

| Método | Ruta | Rol | Notas |
|---|---|---|---|
| POST | `/auth/login` | público | form-urlencoded `username`, `password` (PIN) → `{access_token, token_type, usuario}` |
| GET | `/auth/me` | autenticado | `UsuarioRead` |
| GET | `/` | público | nombre, versión, links a docs |

### Usuarios (solo admin)

| Método | Ruta | Notas |
|---|---|---|
| GET | `/usuarios` | lista |
| GET | `/usuarios/{id}` | detalle |
| POST | `/usuarios` | `{username, nombre, pin: "1234", rol: "admin"|"user"}` → 201 |
| PATCH | `/usuarios/{id}` | `{nombre?, rol?, activo?}`; un admin no puede desactivarse ni quitarse su rol (400) |
| PATCH | `/usuarios/{id}/pin` | `{pin: "1234"}` |

### Catálogo y ubicaciones

| Método | Ruta | Filtros / cuerpo |
|---|---|---|
| GET | `/categorias?activo=` | `{id, nombre, activo, creado_en}` |
| GET | `/categorias/{id}` | |
| POST | `/categorias` | `{nombre}` → 201 (409 si repite) |
| PATCH | `/categorias/{id}` | `{nombre?, activo?}` |
| GET | `/proveedores?activo=&q=` | `q` busca en nombre y NIT |
| GET | `/proveedores/{id}` | |
| POST | `/proveedores` | `{nombre, nit?, contacto?, telefono?, email?}` → 201 |
| PATCH | `/proveedores/{id}` | `{nombre?, nit?, contacto?, telefono?, email?, activo?}` |
| GET | `/productos?activo=&q=&categoria_id=&tipo_seguimiento=` | `q` busca en nombre y SKU |
| GET | `/productos/{id}` | |
| POST | `/productos` | `{sku, nombre, descripcion?, categoria_id, unidad_medida?="unidad", tipo_seguimiento, stock_minimo?=0}` → 201 |
| PATCH | `/productos/{id}` | `{sku?, nombre?, descripcion?, categoria_id?, unidad_medida?, stock_minimo?, activo?}` (no cambia `tipo_seguimiento`) |
| GET | `/ubicaciones?activo=&tipo=&parent_id=` | árbol plano con `parent_id` y `parent_nombre` |
| GET | `/ubicaciones/{id}` | |
| POST | `/ubicaciones` | `{codigo?, nombre, tipo, parent_id?}` → 201 (409 código duplicado) |
| PATCH | `/ubicaciones/{id}` | `{codigo?, nombre?, tipo?, parent_id?, activo?}` (evita ciclos → 400) |

### Facturas

| Método | Ruta | Rol | Notas |
|---|---|---|---|
| GET | `/facturas?estado=&proveedor_id=` | autenticado | `FacturaResumen[]` (incluye `total`) |
| GET | `/facturas/{id}` | autenticado | `FacturaDetalle` (cabecera + `lineas[]` con `series[]`) |
| POST | `/facturas` | admin | `{proveedor_id, numero_factura, fecha_factura?, fecha_recepcion?, moneda?="USD", observaciones?}` → 201, nace `abierta` |
| PATCH | `/facturas/{id}` | admin | cabecera (solo `abierta`) |
| POST | `/facturas/{id}/lineas` | admin | `{producto_id, cantidad>0, costo_unitario>=0, ubicacion_destino_id, observacion?, series?: string[]}` → 201 `FacturaLineaRead` |
| PATCH | `/facturas/{id}/lineas/{linea_id}` | admin | `{cantidad?, costo_unitario?, ubicacion_destino_id?, observacion?}` |
| DELETE | `/facturas/{id}/lineas/{linea_id}` | admin | 204 (borra también las series en staging de la línea) |
| POST | `/facturas/{id}/lineas/{linea_id}/series` | admin | `{numeros: ["SN-..."]}` → 201 `[{id, numero_serie}]` |
| DELETE | `/facturas/{id}/lineas/{linea_id}/series/{serie_id}` | admin | 204 |
| POST | `/facturas/{id}/cerrar` | admin | sin cuerpo → 200 `FacturaDetalle` |
| POST | `/facturas/{id}/anular` | admin | `{motivo}` → 200 `FacturaDetalle` |

Reglas de series:
- Solo productos `serializado` llevan series. Para productos `cantidad`, `series` debe ir vacío (enviar series → 400).
- Una línea serializada puede crearse con 0..`cantidad` series y completarse después con `POST .../series`. El total de series no puede superar `cantidad` (400) y no se puede bajar `cantidad` por debajo del número de series cargadas (400).
- Los números de serie se guardan sin espacios al inicio/fin; no pueden repetirse dentro de la petición (400), ni contra otra serie en staging o una unidad existente (409).
- Al cerrar se exige `series.length === cantidad` en cada línea serializada (409 si no).

### Stock y kardex

| Método | Ruta | Rol | Notas |
|---|---|---|---|
| GET | `/stock?producto_id=&ubicacion_id=&solo_con_stock=false` | autenticado | `ExistenciaRead[]` |
| GET | `/stock/bajo-minimo` | autenticado | productos `cantidad` activos con `stock_total < stock_minimo` |
| GET | `/productos/{id}/kardex?tipo=&desde=&hasta=` | autenticado | `MovimientoRead[]` ordenado por fecha asc; `desde`/`hasta` en `YYYY-MM-DD` (inclusivas) |
| POST | `/stock/transferir` | admin | `{producto_id, ubicacion_origen_id, ubicacion_destino_id, cantidad, motivo?}` → 201 `MovimientoRead` |
| POST | `/stock/salidas` | admin | `{producto_id, ubicacion_id, cantidad, asignado_a?, motivo?}` → 201 `MovimientoRead` |
| POST | `/stock/ajustes` | admin | `{producto_id, ubicacion_id, delta (≠0), motivo}` → 201 `MovimientoRead`; `delta>0` suma en esa ubicación, `delta<0` resta |

- Todos los POST de `/stock/*` son **solo para productos `cantidad`** (400 si el producto es serializado). Si el movimiento dejaría un saldo negativo → `409` y no se guarda nada.
- `motivo` en ajustes es obligatorio (en blanco → 400). En transferencias y salidas es opcional.
- No hay endpoints para editar o borrar movimientos: el kardex es inmutable.

`MovimientoRead`:

```json
{
  "id": 12, "tipo": "transferencia",
  "producto_id": 5, "producto_sku": "MOU-USB", "producto_nombre": "Mouse USB",
  "unidad_id": null, "unidad_numero_serie": null,
  "cantidad": 3,
  "ubicacion_origen_id": 4, "ubicacion_origen_nombre": "Nivel 2",
  "ubicacion_destino_id": 12, "ubicacion_destino_nombre": "Oficina Sistemas",
  "factura_id": null, "factura_numero": null,
  "asignado_a": null, "motivo": "Reposición solicitud TI",
  "usuario_id": 1, "usuario_username": "admin",
  "fecha": "2026-12-28T15:04:05.123456-03:00"
}
```

### Unidades

| Método | Ruta | Rol | Cuerpo |
|---|---|---|---|
| GET | `/unidades?estado=&ubicacion_id=&producto_id=&q=` | autenticado | `q` busca en `numero_serie`, `codigo_activo` y `asignado_a` |
| GET | `/unidades/{id}` | autenticado | — |
| GET | `/unidades/{id}/historial` | autenticado | `MovimientoRead[]` |
| PATCH | `/unidades/{id}` | admin | `{codigo_activo?, garantia_hasta?, observaciones?}` (campos extra → 422; `codigo_activo` único → 409) |
| POST | `/unidades/{id}/asignar` | admin | `{ubicacion_id, asignado_a}` |
| POST | `/unidades/{id}/devolver` | admin | `{ubicacion_id}` |
| POST | `/unidades/{id}/reparar` | admin | `{ubicacion_id, motivo}` |
| POST | `/unidades/{id}/baja` | admin | `{motivo}` |
| POST | `/unidades/{id}/perdida` | admin | `{motivo}` |
| POST | `/unidades/{id}/reactivar` | admin | `{ubicacion_id, motivo}` |

`UnidadRead`:

```json
{
  "id": 4, "producto_id": 1, "producto_sku": "LAP-T14", "producto_nombre": "Laptop Lenovo ThinkPad T14",
  "numero_serie": "SN-LAP-0001", "codigo_activo": "ACT-0003", "estado": "asignado",
  "ubicacion_actual_id": 11, "ubicacion_actual_nombre": "Oficina Sistemas",
  "asignado_a": "Carlos Pérez", "factura_linea_id": 1,
  "fecha_ingreso": "2026-12-10", "garantia_hasta": "2027-10-24", "observaciones": "Equipo asignado al área de desarrollo",
  "creado_en": "...", "actualizado_en": "..."
}
```

- `factura_linea_id` es `null` si la unidad vino de carga inicial; `ubicacion_actual_id` es `null` en `dado_de_baja`/`perdido`.
- Errores típicos de acciones: `409` si la transición no está permitida desde el estado actual (p. ej. `devolver` una unidad `en_bodega`), `400` si un texto obligatorio va vacío o la ubicación está inactiva, `404` si la ubicación o la unidad no existen.

### Inventario inicial (solo admin)

| Método | Ruta | Cuerpo | Respuesta |
|---|---|---|---|
| POST | `/inventario-inicial/unidades` | `{producto_id, numero_serie, ubicacion_id, estado?="en_bodega", asignado_a?, codigo_activo?, garantia_hasta?, fecha_ingreso?, observaciones?, motivo}` | 201 `UnidadRead` |
| POST | `/inventario-inicial/stock` | `{producto_id, ubicacion_id, cantidad>0, motivo}` | 201 `MovimientoRead` |
| POST | `/inventario-inicial/lote` | `{unidades: [CargarUnidadInicial], stock: [CargarStockInicial]}` (al menos un ítem) | 201 `{unidades_creadas: UnidadRead[], movimientos_creados: MovimientoRead[]}` |

- `motivo` es obligatorio (en blanco → 400).
- Unidad: el producto debe ser `serializado` (400 si no); `estado` solo `en_bodega` | `asignado` | `en_reparo` (422 para otros); si `estado = "asignado"`, `asignado_a` es obligatorio (400); si el estado no es `asignado`, no envíes `asignado_a` (400). `numero_serie` y `codigo_activo` únicos (409). `fecha_ingreso` por defecto hoy.
- Stock: el producto debe ser `cantidad` (400 si no).
- Lote: si cualquier ítem falla, no se guarda ninguno (todo o nada).

## 7. Notas de UI y trampas comunes

- **Nunca edites `existencias`**: todo cambio de stock se hace con los endpoints de acción; después refresca `GET /stock` o el kardex.
- **Factura abierta no mueve stock**: después de cerrar, refresca `/stock`, `/unidades` y `/facturas/{id}`.
- **Montos**: `costo_unitario`, `subtotal` y `total` son strings decimales (`"1150.00"`). Muéstralos con 2 decimales; para sumar en el cliente usa una librería decimal o `Number(...)` con cuidado.
- **Fechas**: `fecha_factura`, `fecha_recepcion`, `fecha_ingreso`, `garantia_hasta`, `desde`, `hasta` son `YYYY-MM-DD` (inputs tipo `date`). Los timestamps (`creada_en`, `cerrada_en`, `fecha`, etc.) son ISO 8601 con zona horaria.
- **Ubicaciones**: `GET /ubicaciones` trae `parent_id` y `parent_nombre`; arma el árbol en el cliente (no hay endpoint de árbol anidado). No permitas elegir ubicaciones con `activo=false` como destino de operaciones nuevas.
- **Ubicaciones sugeridas por acción**: asignar → oficinas/escritorios; devolver → niveles/estantes de bodega; reparar → taller (`Servicio Técnico` en el seed); carga inicial → cualquier ubicación activa. El backend no restringe el tipo de ubicación, solo que exista y esté activa.
- **Selects de productos**: filtra `GET /productos?activo=true&tipo_seguimiento=cantidad` para stock/consumibles y `tipo_seguimiento=serializado` para inventario inicial de unidades. Recuerda que `tipo_seguimiento` no se puede cambiar después de crear el producto.
- **Series**: en el formulario de línea serializada, permite pegar varias series (una por línea de texto) y envíalas como array. Valida en cliente que no haya duplicados ni más de `cantidad`, pero muestra los errores 400/409 del backend.
- **Unidades y `numero_serie`**: no es editable en v1 (solo `codigo_activo`, `garantia_hasta`, `observaciones`).
- **Catálogo**: "eliminar" = `PATCH { activo: false }`; los listados por defecto incluyen inactivos, usa `?activo=true` para selects.
- **Usuarios**: sección solo para `admin`; `PIN` siempre 4 dígitos.
- **CORS**: el frontend local debe servirse desde un origen listado en `CORS_ORIGINS` (por defecto `http://localhost:5173`).
- **Contrato**: si el backend cambia, regenera `docs/openapi.json` con `cd backend && .venv\Scripts\python scripts\export_openapi.py` (o `python scripts/export_openapi.py` con el venv activado) y vuelve a generar tipos si usas generador desde OpenAPI.

## 8. Ejemplos de request/response

### 8.1 Login

```http
POST /auth/login HTTP/1.1
Content-Type: application/x-www-form-urlencoded

username=admin&password=1234
```

```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "token_type": "bearer",
  "usuario": {"id": 1, "username": "admin", "nombre": "Administrador", "rol": "admin", "activo": true, "creado_en": "2026-12-28T15:00:00-03:00"}
}
```

### 8.2 Crear factura, agregar líneas y series, cerrar

```http
POST /facturas
Authorization: Bearer <token>
Content-Type: application/json

{"proveedor_id": 2, "numero_factura": "F-0100", "fecha_factura": "2026-12-20", "fecha_recepcion": "2026-12-27", "observaciones": "Compra de prueba"}
```

→ `201` `FacturaDetalle` con `estado: "abierta"`, `lineas: []`, `total: "0"`.

```http
POST /facturas/4/lineas
Authorization: Bearer <token>
Content-Type: application/json

{"producto_id": 3, "cantidad": 2, "costo_unitario": "520.00", "ubicacion_destino_id": 3, "series": ["SN-SW-0100"]}
```

→ `201` (línea serializada con 1 de 2 series; falta la otra):

```json
{
  "id": 12, "producto_id": 3, "producto_sku": "SW-CISCO24", "producto_nombre": "Switch Cisco 24 puertos",
  "cantidad": 2, "costo_unitario": "520.00",
  "ubicacion_destino_id": 3, "ubicacion_destino_nombre": "Nivel 1", "observacion": null,
  "subtotal": "1040.00", "series": [{"id": 9, "numero_serie": "SN-SW-0100"}]
}
```

```http
POST /facturas/4/lineas/12/series
Authorization: Bearer <token>
Content-Type: application/json

{"numeros": ["SN-SW-0101"]}
```

→ `201` `[{"id": 10, "numero_serie": "SN-SW-0101"}]`

```http
POST /facturas/4/lineas
Authorization: Bearer <token>
Content-Type: application/json

{"producto_id": 5, "cantidad": 12, "costo_unitario": "8.50", "ubicacion_destino_id": 4}
```

→ `201`

```http
POST /facturas/4/cerrar
Authorization: Bearer <token>
```

→ `200`:

```json
{
  "id": 4, "proveedor_id": 2, "proveedor_nombre": "Distribuidora Andina",
  "numero_factura": "F-0100", "fecha_factura": "2026-12-20", "fecha_recepcion": "2026-12-27",
  "estado": "cerrada", "moneda": "USD", "total": "1142.00",
  "creada_en": "...", "cerrada_en": "2026-12-28T15:10:00-03:00", "anulada_en": null,
  "observaciones": "Compra de prueba", "creado_por": 1, "cerrada_por": 1, "anulada_por": null,
  "motivo_anulacion": null,
  "lineas": [
    {"id": 12, "producto_id": 3, "producto_sku": "SW-CISCO24", "producto_nombre": "Switch Cisco 24 puertos", "cantidad": 2, "costo_unitario": "520.00", "ubicacion_destino_id": 3, "ubicacion_destino_nombre": "Nivel 1", "observacion": null, "subtotal": "1040.00", "series": []},
    {"id": 13, "producto_id": 5, "producto_sku": "MOU-USB", "producto_nombre": "Mouse USB", "cantidad": 12, "costo_unitario": "8.50", "ubicacion_destino_id": 4, "ubicacion_destino_nombre": "Nivel 2", "observacion": null, "subtotal": "102.00", "series": []}
  ]
}
```

> Tras cerrar, `lineas[].series` queda vacío (se limpió el staging). Las series ahora existen como **unidades** (`GET /unidades?q=SN-SW-0100`) y hay movimientos `entrada` en el kardex de cada producto.

### 8.3 Anular factura abierta

```http
POST /facturas/4/anular
Authorization: Bearer <token>
Content-Type: application/json

{"motivo": "Factura duplicada"}
```

→ `200` `FacturaDetalle` con `estado: "anulada"`, `motivo_anulacion: "Factura duplicada"`, `anulada_por`, `anulada_en`.

### 8.4 Salida y ajuste de stock (consumibles)

```http
POST /stock/salidas
Authorization: Bearer <token>
Content-Type: application/json

{"producto_id": 8, "ubicacion_id": 4, "cantidad": 2, "asignado_a": "María López", "motivo": "Cambio de tóner"}
```

```http
POST /stock/ajustes
Authorization: Bearer <token>
Content-Type: application/json

{"producto_id": 7, "ubicacion_id": 4, "delta": -1, "motivo": "Conteo físico: unidad defectuosa"}
```

Ambos responden `201` `MovimientoRead`.

### 8.5 Asignar unidad

```http
POST /unidades/9/asignar
Authorization: Bearer <token>
Content-Type: application/json

{"ubicacion_id": 11, "asignado_a": "Carlos Pérez"}
```

→ `200` `UnidadRead` con `estado: "asignado"`, `ubicacion_actual_nombre: "Oficina Sistemas"`, `asignado_a: "Carlos Pérez"`.

### 8.6 Carga inicial en lote

```http
POST /inventario-inicial/lote
Authorization: Bearer <token>
Content-Type: application/json

{
  "unidades": [
    {"producto_id": 1, "numero_serie": "SN-LAP-9001", "ubicacion_id": 6, "estado": "en_bodega", "motivo": "Inventario físico inicial"}
  ],
  "stock": [
    {"producto_id": 5, "ubicacion_id": 6, "cantidad": 10, "motivo": "Inventario físico inicial"}
  ]
}
```

→ `201`:

```json
{
  "unidades_creadas": [ { "id": 12, "numero_serie": "SN-LAP-9001", "estado": "en_bodega", "factura_linea_id": null, "...": "..." } ],
  "movimientos_creados": [
    { "id": 51, "tipo": "carga_inicial", "unidad_id": 12, "unidad_numero_serie": "SN-LAP-9001", "cantidad": 1, "factura_id": null, "motivo": "Inventario físico inicial", "...": "..." },
    { "id": 52, "tipo": "carga_inicial", "unidad_id": null, "producto_sku": "MOU-USB", "cantidad": 10, "factura_id": null, "motivo": "Inventario físico inicial", "...": "..." }
  ]
}
```

## 9. Datos mock del seed (útiles para diseñar pantallas)

- **Usuarios**: `admin` / `1234` (admin), `bodega` / `5678` (user).
- **Categorías**: Laptops, Monitores, Periféricos, Redes, Consumibles.
- **Proveedores**: TecnoImport S.A., Distribuidora Andina, Redes del Sur.
- **Ubicaciones**: Bodega TI → Estante A → Nivel 1 / Nivel 2; Estante B → Nivel 1; Edificio Central → Piso 1 → Recepción; Piso 2 → Oficina Contabilidad / Oficina Sistemas; Servicio Técnico.
- **Productos serializados**: Laptop Lenovo ThinkPad T14 (`LAP-T14`), Monitor Dell 24" (`MON-DELL24`), Switch Cisco 24 puertos (`SW-CISCO24`), Router MikroTik hEX (`RTR-MIKROTIK`).
- **Productos por cantidad**: Mouse USB (`MOU-USB`), Teclado USB (`TEC-USB`), Cable HDMI 2m (`CAB-HDMI`), Toner HP 26A (`TON-HP26A`), Patch cord Cat6 (`PATCH-CAT6`).
- **Facturas**: `F-0001` cerrada; `F-0002` **abierta** (2 switches con series completas, 2 routers con 1 de 2 series, patch cord y tóner por cantidad) lista para probar el cierre agregando `SN-RTR-0002`; `F-0003` anulada.
- **Unidades**: 11 en total, cubriendo `en_bodega`, `asignado`, `en_reparo`, `dado_de_baja` y `perdido` (incluye equipos asignados a "María López" en Oficina Contabilidad y "Carlos Pérez" en Oficina Sistemas).
- **Stock bajo mínimo**: Toner HP 26A (1 de 2) y Patch cord Cat6 (6 de 10).
- **Movimientos**: hay ejemplos de los 5 tipos (`entrada`, `salida`, `transferencia`, `ajuste` + y −, `carga_inicial`).
