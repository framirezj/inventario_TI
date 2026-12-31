# Modelo de datos — Inventario Bodega TI

Diagrama entidad-relación (UML) de la base de datos PostgreSQL. Refleja el esquema real definido en los modelos SQLAlchemy (`backend/app/features/*/models.py`) y en la migración Alembic inicial (`backend/alembic/versions/d18e02732831_initial_schema.py`).

> El diagrama está en **Mermaid** (`erDiagram`): se renderiza directamente en GitHub, GitLab, VS Code (extensión Markdown Preview Mermaid) o pegándolo en <https://mermaid.live>.

## Diagrama ER

```mermaid
erDiagram
    categorias {
        bigint id PK
        varchar(120) nombre UK
        bool activo
        timestamptz creado_en
    }

    proveedores {
        bigint id PK
        varchar(180) nombre
        varchar(40) nit "nullable"
        varchar(150) contacto "nullable"
        varchar(40) telefono "nullable"
        varchar(150) email "nullable"
        bool activo
        timestamptz creado_en
    }

    ubicaciones {
        bigint id PK
        varchar(40) codigo UK "nullable"
        varchar(120) nombre
        varchar(20) tipo "bodega|zona|estante|nivel|oficina|piso|escritorio|otro"
        bigint parent_id FK "nullable, autorreferencia"
        bool activo
        timestamptz creado_en
    }

    usuarios {
        bigint id PK
        varchar(80) username UK
        varchar(150) nombre
        varchar(255) pin_hash
        varchar(20) rol "admin|user"
        bool activo
        timestamptz creado_en
    }

    productos {
        bigint id PK
        varchar(60) sku UK
        varchar(180) nombre
        text descripcion "nullable"
        bigint categoria_id FK
        varchar(40) unidad_medida
        varchar(20) tipo_seguimiento "cantidad|serializado"
        int stock_minimo
        bool activo
        timestamptz creado_en
        timestamptz actualizado_en "nullable"
    }

    facturas {
        bigint id PK
        bigint proveedor_id FK
        varchar(60) numero_factura
        date fecha_factura "nullable"
        date fecha_recepcion "nullable"
        varchar(20) estado "abierta|cerrada|anulada"
        varchar(3) moneda
        text observaciones "nullable"
        bigint creado_por FK
        timestamptz creada_en
        bigint cerrada_por FK "nullable"
        timestamptz cerrada_en "nullable"
        bigint anulada_por FK "nullable"
        timestamptz anulada_en "nullable"
        text motivo_anulacion "nullable"
    }

    factura_lineas {
        bigint id PK
        bigint factura_id FK "ON DELETE CASCADE"
        bigint producto_id FK
        int cantidad
        numeric_14_2 costo_unitario
        bigint ubicacion_destino_id FK
        text observacion "nullable"
        timestamptz creado_en
    }

    factura_linea_series {
        bigint id PK
        bigint factura_linea_id FK "ON DELETE CASCADE"
        varchar(120) numero_serie UK
    }

    unidades {
        bigint id PK
        bigint producto_id FK
        varchar(120) numero_serie UK
        varchar(80) codigo_activo UK "nullable"
        varchar(20) estado "en_bodega|asignado|en_reparo|dado_de_baja|perdido"
        bigint ubicacion_actual_id FK "nullable"
        varchar(150) asignado_a "nullable"
        bigint factura_linea_id FK "nullable"
        date fecha_ingreso
        date garantia_hasta "nullable"
        text observaciones "nullable"
        timestamptz creado_en
        timestamptz actualizado_en "nullable"
    }

    movimientos {
        bigint id PK
        varchar(20) tipo "entrada|salida|transferencia|ajuste|carga_inicial"
        bigint producto_id FK
        bigint unidad_id FK "nullable"
        int cantidad
        bigint ubicacion_origen_id FK "nullable"
        bigint ubicacion_destino_id FK "nullable"
        bigint factura_id FK "nullable"
        varchar(150) asignado_a "nullable"
        text motivo "nullable"
        bigint usuario_id FK
        timestamptz fecha
    }

    existencias {
        bigint producto_id PK, FK
        bigint ubicacion_id PK, FK
        int cantidad
        timestamptz actualizado_en "nullable"
    }

    %% --- Catálogo ---
    categorias ||--o{ productos : "clasifica"

    %% --- Árbol de ubicaciones ---
    ubicaciones ||--o{ ubicaciones : "padre de (parent_id)"
    ubicaciones ||--o{ existencias : "almacena"
    ubicaciones ||--o{ factura_lineas : "destino de línea"
    ubicaciones ||--o{ unidades : "ubicación actual"
    ubicaciones ||--o{ movimientos : "origen"
    ubicaciones ||--o{ movimientos : "destino"

    %% --- Compras / facturas ---
    proveedores ||--o{ facturas : "emite"
    facturas ||--o{ factura_lineas : "contiene"
    productos ||--o{ factura_lineas : "se compra en"
    factura_lineas ||--o{ factura_linea_series : "series (serializados)"
    factura_lineas ||--o{ unidades : "unidad originada"
    facturas ||--o{ movimientos : "genera entrada"

    %% --- Usuarios / auditoría ---
    usuarios ||--o{ facturas : "creada_por"
    usuarios ||--o{ facturas : "cerrada_por"
    usuarios ||--o{ facturas : "anulada_por"
    usuarios ||--o{ movimientos : "registra"

    %% --- Unidades y kardex ---
    productos ||--o{ unidades : "instancias serializadas"
    productos ||--o{ movimientos : "afectado por"
    productos ||--o{ existencias : "saldo por ubicación"
    unidades ||--o{ movimientos : "movimientos de la unidad"
```

## Relaciones principales

| Desde | Hacia | Cardinalidad | FK | Regla |
|---|---|---|---|---|
| `productos` | `categorias` | N → 1 | `categoria_id` | Obligatoria |
| `ubicaciones` | `ubicaciones` | N → 0..1 | `parent_id` | Árbol (bodega → zona → estante → nivel, u oficina → piso → escritorio) |
| `facturas` | `proveedores` | N → 1 | `proveedor_id` | Obligatoria; `UNIQUE(proveedor_id, numero_factura)` |
| `facturas` | `usuarios` | N → 1 (×3) | `creado_por`, `cerrada_por`, `anulada_por` | Auditoría de estados |
| `factura_lineas` | `facturas` | N → 1 | `factura_id` | `ON DELETE CASCADE` |
| `factura_lineas` | `productos` | N → 1 | `producto_id` | Obligatoria |
| `factura_lineas` | `ubicaciones` | N → 1 | `ubicacion_destino_id` | Destino de la compra |
| `factura_linea_series` | `factura_lineas` | N → 1 | `factura_linea_id` | `ON DELETE CASCADE`; una fila por serie de un producto serializado |
| `unidades` | `productos` | N → 1 | `producto_id` | Obligatoria |
| `unidades` | `ubicaciones` | N → 0..1 | `ubicacion_actual_id` | Obligatoria salvo estado `dado_de_baja` o `perdido` |
| `unidades` | `factura_lineas` | N → 0..1 | `factura_linea_id` | NULL en carga inicial (sin factura) |
| `movimientos` | `productos` | N → 1 | `producto_id` | Obligatoria |
| `movimientos` | `unidades` | N → 0..1 | `unidad_id` | Solo para productos serializados |
| `movimientos` | `ubicaciones` | N → 0..1 (×2) | `ubicacion_origen_id`, `ubicacion_destino_id` | Según el tipo de movimiento |
| `movimientos` | `facturas` | N → 0..1 | `factura_id` | Obligatoria solo en `entrada` |
| `movimientos` | `usuarios` | N → 1 | `usuario_id` | Quién registró el movimiento |
| `existencias` | `productos` | N → 1 | `producto_id` (PK compuesta) | Saldo actual (caché del kardex) |
| `existencias` | `ubicaciones` | N → 1 | `ubicacion_id` (PK compuesta) | Saldo actual (caché del kardex) |

## Enumeraciones (CHECK constraints)

| Tabla.columna | Valores permitidos |
|---|---|
| `productos.tipo_seguimiento` | `cantidad`, `serializado` |
| `ubicaciones.tipo` | `bodega`, `zona`, `estante`, `nivel`, `oficina`, `piso`, `escritorio`, `otro` |
| `usuarios.rol` | `admin`, `user` |
| `facturas.estado` | `abierta`, `cerrada`, `anulada` |
| `unidades.estado` | `en_bodega`, `asignado`, `en_reparo`, `dado_de_baja`, `perdido` |
| `movimientos.tipo` | `entrada`, `salida`, `transferencia`, `ajuste`, `carga_inicial` |

## Restricciones de integridad destacadas

- **`movimientos` (kardex inmutable):**
  - `cantidad > 0`.
  - Reglas por tipo (`ck_movimientos_reglas_tipo`):
    - `entrada`: sin origen, con destino y con `factura_id`.
    - `salida`: con origen, sin destino y sin factura.
    - `transferencia`: con origen, con destino y sin factura.
    - `ajuste`: sin factura, con motivo y exactamente un lado (origen **o** destino).
    - `carga_inicial`: sin origen, con destino, sin factura y con motivo.
  - Solo `INSERT`: a nivel de ORM se bloquean `UPDATE` y `DELETE` (`MovimientoInmutableError`).
- **`unidades`:** `estado IN ('dado_de_baja','perdido') OR ubicacion_actual_id IS NOT NULL`.
- **`existencias`:** `cantidad >= 0`; PK compuesta `(producto_id, ubicacion_id)`; es caché del kardex y solo se modifica al registrar movimientos.
- **`factura_lineas`:** `cantidad > 0`, `costo_unitario >= 0`.
- **`productos`:** `stock_minimo >= 0`.
- **Unicidades:** `categorias.nombre`, `ubicaciones.codigo`, `usuarios.username`, `productos.sku`, `facturas(proveedor_id, numero_factura)`, `factura_linea_series.numero_serie`, `unidades.numero_serie`, `unidades.codigo_activo`.
- **Índices:** `usuarios.username` (único), `productos.sku` (único), `movimientos.tipo`, `movimientos.producto_id`, `movimientos.unidad_id`.

## Resumen de tablas (11)

| Tabla | Propósito |
|---|---|
| `categorias` | Catálogo de categorías de productos |
| `proveedores` | Catálogo de proveedores |
| `ubicaciones` | Árbol jerárquico de ubicaciones (bodega y destinos) |
| `usuarios` | Usuarios con PIN hasheado (Argon2) y rol |
| `productos` | Catálogo de productos (consumibles por cantidad o serializados) |
| `facturas` | Cabecera de factura de compra (`abierta` → `cerrada`/`anulada`) |
| `factura_lineas` | Detalle de productos comprados en cada factura |
| `factura_linea_series` | Números de serie declarados en una línea de factura |
| `unidades` | Equipos serializados individuales y su estado/ubicación |
| `movimientos` | Kardex inmutable de entradas, salidas, transferencias, ajustes y cargas iniciales |
| `existencias` | Saldo actual por producto y ubicación (caché del kardex) |
