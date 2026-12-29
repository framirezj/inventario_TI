"""Datos mock para el MVP de inventario (usa los services, no inserts directos).

Uso (desde backend/):
    python seed.py            # siembra solo si la base está vacía
    python seed.py --reset    # TRUNCATE ... RESTART IDENTITY CASCADE y vuelve a sembrar

Cubre las 11 tablas y todos los estados/tipos:
- usuarios: admin/1234 (admin) y bodega/5678 (user)
- facturas: 1 cerrada, 1 abierta (con series en staging, lista para completar y cerrar), 1 anulada
- unidades: en_bodega, asignado, en_reparo, dado_de_baja, perdido
- movimientos: entrada, carga_inicial, transferencia, salida, ajuste (+ y -) y carga_inicial por reactivación
"""

from __future__ import annotations

import argparse
from datetime import date, timedelta
from decimal import Decimal

from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

import app.models  # noqa: F401  (registra las 11 tablas en Base.metadata)
from app.core.config import settings
from app.core.db import Base, SessionLocal, engine
from app.features.categorias import service as categorias_service
from app.features.categorias.schemas import CategoriaCreate
from app.features.facturas import service as facturas_service
from app.features.facturas.schemas import FacturaCreate, FacturaLineaCreate
from app.features.inventario_inicial import service as inicial_service
from app.features.inventario_inicial.schemas import (
    CargarLoteRequest,
    CargarStockInicialRequest,
    CargarUnidadInicialRequest,
)
from app.features.productos import service as productos_service
from app.features.productos.schemas import ProductoCreate
from app.features.proveedores import service as proveedores_service
from app.features.proveedores.schemas import ProveedorCreate
from app.features.stock import service as stock_service
from app.features.ubicaciones import service as ubicaciones_service
from app.features.ubicaciones.schemas import UbicacionCreate
from app.features.unidades import service as unidades_service
from app.features.unidades.models import Unidad
from app.features.unidades.schemas import UnidadUpdate
from app.features.usuarios import service as usuarios_service
from app.features.usuarios.schemas import UsuarioCreate


# ---------------------------------------------------------------------------
# Helpers de reset / verificación
# ---------------------------------------------------------------------------


def _tablas_ordenadas() -> list[str]:
    return [f'"{tabla.name}"' for tabla in Base.metadata.sorted_tables]


def resetear_base(db: Session) -> None:
    """Vacía las 11 tablas y reinicia las secuencias."""
    tablas = _tablas_ordenadas()
    if db.get_bind().dialect.name == "postgresql":
        db.execute(text(f"TRUNCATE TABLE {', '.join(tablas)} RESTART IDENTITY CASCADE"))
    else:  # fallback para pruebas locales con SQLite
        for tabla in reversed(tablas):
            db.execute(text(f"DELETE FROM {tabla}"))
    db.commit()


def contar_tablas(db: Session) -> dict[str, int]:
    resumen: dict[str, int] = {}
    for tabla in Base.metadata.sorted_tables:
        resumen[tabla.name] = int(db.scalar(select(func.count()).select_from(tabla)) or 0)
    return resumen


def _imprimir_resumen(db: Session) -> None:
    resumen = contar_tablas(db)
    ancho = max(len(nombre) for nombre in resumen)
    print("\nFilas por tabla:")
    for nombre, total in resumen.items():
        print(f"  {nombre.ljust(ancho)}  {total:>4}")
    print(f"\nTotal de tablas con datos: {sum(1 for total in resumen.values() if total > 0)}/{len(resumen)}")


# ---------------------------------------------------------------------------
# Seed
# ---------------------------------------------------------------------------


def _unidad_por_serie(db: Session, numero_serie: str) -> Unidad:
    for unidad in unidades_service.listar_unidades(db, q=numero_serie):
        if unidad.numero_serie == numero_serie:
            return unidad
    raise RuntimeError(f"Unidad no encontrada durante el seed: {numero_serie}")


def _agregar_linea(
    db: Session,
    factura_id: int,
    producto_id: int,
    cantidad: int,
    costo: str,
    ubicacion_id: int,
    series: list[str] | None = None,
    observacion: str | None = None,
) -> None:
    facturas_service.agregar_linea(
        db,
        factura_id,
        FacturaLineaCreate(
            producto_id=producto_id,
            cantidad=cantidad,
            costo_unitario=Decimal(costo),
            ubicacion_destino_id=ubicacion_id,
            observacion=observacion,
            series=series or [],
        ),
    )


def sembrar(db: Session) -> None:
    hoy = date.today()

    # ------------------------------------------------------------------ 1. Usuarios
    admin = usuarios_service.crear_usuario(
        db,
        UsuarioCreate(
            username=settings.admin_username,
            nombre=settings.admin_nombre,
            pin=settings.admin_pin,
            rol="admin",
        ),
    )
    usuarios_service.crear_usuario(
        db,
        UsuarioCreate(
            username="bodega",
            nombre="Encargado de Bodega",
            pin="5678",
            rol="user",
        ),
   )

    # ------------------------------------------------------------------ 2. Categorías
    categorias: dict[str, int] = {}
    for nombre in ("Laptops", "Monitores", "Periféricos", "Redes", "Consumibles"):
        cat = categorias_service.crear_categoria(db, CategoriaCreate(nombre=nombre))
        categorias[nombre] = cat.id

    # ------------------------------------------------------------------ 3. Proveedores
    proveedores: dict[str, int] = {}
    datos_proveedores = [
        ("TecnoImport S.A.", "900.123.456-7", "Laura Gómez", "+57 601 555 0101", "ventas@tecnoimport.example"),
        ("Distribuidora Andina", "900.987.654-3", "Andrés Ruiz", "+57 601 555 0202", "compras@distandina.example"),
        ("Redes del Sur", "901.222.333-1", "Paola Díaz", "+57 604 555 0303", "pedidos@redesdelsur.example"),
    ]
    for nombre, nit, contacto, telefono, email in datos_proveedores:
        prov = proveedores_service.crear_proveedor(
            db,
            ProveedorCreate(nombre=nombre, nit=nit, contacto=contacto, telefono=telefono, email=email),
        )
        proveedores[nombre] = prov.id

    # ------------------------------------------------------------------ 4. Ubicaciones (árbol)
    ubic: dict[str, int] = {}

    def crear_ubicacion(clave: str, nombre: str, tipo: str, codigo: str, padre: str | None = None) -> None:
        ubi = ubicaciones_service.crear_ubicacion(
            db,
            UbicacionCreate(
                nombre=nombre,
                tipo=tipo,
                codigo=codigo,
                parent_id=ubic[padre] if padre else None,
            ),
        )
        ubic[clave] = ubi.id

    crear_ubicacion("bodega", "Bodega TI", "bodega", "BOD")
    crear_ubicacion("estante_a", "Estante A", "estante", "BOD-A", "bodega")
    crear_ubicacion("a_nivel1", "Nivel 1", "nivel", "BOD-A-1", "estante_a")
    crear_ubicacion("a_nivel2", "Nivel 2", "nivel", "BOD-A-2", "estante_a")
    crear_ubicacion("estante_b", "Estante B", "estante", "BOD-B", "bodega")
    crear_ubicacion("b_nivel1", "Nivel 1", "nivel", "BOD-B-1", "estante_b")
    crear_ubicacion("edificio", "Edificio Central", "otro", "EDIF")
    crear_ubicacion("piso1", "Piso 1", "piso", "EDIF-P1", "edificio")
    crear_ubicacion("recepcion", "Recepción", "oficina", "EDIF-P1-REC", "piso1")
    crear_ubicacion("piso2", "Piso 2", "piso", "EDIF-P2", "edificio")
    crear_ubicacion("contabilidad", "Oficina Contabilidad", "oficina", "EDIF-P2-CONT", "piso2")
    crear_ubicacion("sistemas", "Oficina Sistemas", "oficina", "EDIF-P2-SIS", "piso2")
    crear_ubicacion("taller", "Servicio Técnico", "otro", "ST")

    # ------------------------------------------------------------------ 5. Productos
    productos: dict[str, int] = {}
    datos_productos = [
        ("LAP-T14", "Laptop Lenovo ThinkPad T14", "Laptops", "serializado", "unidad", 2,
         "Laptop 14\" Core i7, 16 GB RAM, 512 GB SSD"),
        ("MON-DELL24", "Monitor Dell 24\"", "Monitores", "serializado", "unidad", 2,
         "Monitor LED 24\" Full HD con HDMI y DisplayPort"),
        ("SW-CISCO24", "Switch Cisco 24 puertos", "Redes", "serializado", "unidad", 1,
         "Switch administrable Gigabit de 24 puertos"),
        ("RTR-MIKROTIK", "Router MikroTik hEX", "Redes", "serializado", "unidad", 1,
         "Router de 5 puertos Gigabit"),
        ("MOU-USB", "Mouse USB", "Periféricos", "cantidad", "unidad", 5, "Mouse óptico USB"),
        ("TEC-USB", "Teclado USB", "Periféricos", "cantidad", "unidad", 3, "Teclado USB estándar"),
        ("CAB-HDMI", "Cable HDMI 2m", "Consumibles", "cantidad", "unidad", 5, "Cable HDMI macho-macho de 2 metros"),
        ("TON-HP26A", "Toner HP 26A", "Consumibles", "cantidad", "unidad", 2, "Cartucho de tóner negro HP 26A"),
        ("PATCH-CAT6", "Patch cord Cat6", "Redes", "cantidad", "unidad", 10, "Patch cord UTP Cat6 de 1.5 metros"),
    ]
    for sku, nombre, categoria, tipo, unidad_medida, stock_minimo, descripcion in datos_productos:
        prod = productos_service.crear_producto(
            db,
            ProductoCreate(
                sku=sku,
                nombre=nombre,
                descripcion=descripcion,
                categoria_id=categorias[categoria],
                unidad_medida=unidad_medida,
                tipo_seguimiento=tipo,
                stock_minimo=stock_minimo,
            ),
        )
        productos[sku] = prod.id

    # ------------------------------------------------------------------ 6. Facturas
    # 6.1 Factura CERRADA (afecta stock al cerrarse)
    f1 = facturas_service.crear_factura(
        db,
        FacturaCreate(
            proveedor_id=proveedores["TecnoImport S.A."],
            numero_factura="F-0001",
            fecha_factura=hoy - timedelta(days=21),
            fecha_recepcion=hoy - timedelta(days=18),
            moneda="USD",
            observaciones="Compra trimestral de equipos y periféricos.",
        ),
        admin.id,
    )
    _agregar_linea(db, f1.id, productos["LAP-T14"], 3, "1150.00", ubic["a_nivel1"],
                   series=["SN-LAP-0001", "SN-LAP-0002", "SN-LAP-0003"])
    _agregar_linea(db, f1.id, productos["MON-DELL24"], 2, "190.00", ubic["a_nivel1"],
                   series=["SN-MON-0001", "SN-MON-0002"])
    _agregar_linea(db, f1.id, productos["MOU-USB"], 12, "8.50", ubic["a_nivel2"])
    _agregar_linea(db, f1.id, productos["TEC-USB"], 8, "14.00", ubic["a_nivel2"])
    _agregar_linea(db, f1.id, productos["CAB-HDMI"], 10, "4.20", ubic["a_nivel2"])
    facturas_service.cerrar_factura(db, f1.id, admin.id)

    # 6.2 Factura ABIERTA (no afecta stock; series en staging)
    #     Queda lista para demostrar el cierre: el router tiene 1 de 2 series cargadas,
    #     así que primero hay que agregar "SN-RTR-0002" y luego POST /facturas/{id}/cerrar.
    f2 = facturas_service.crear_factura(
        db,
        FacturaCreate(
            proveedor_id=proveedores["Distribuidora Andina"],
            numero_factura="F-0002",
            fecha_factura=hoy - timedelta(days=3),
            fecha_recepcion=hoy - timedelta(days=1),
            moneda="USD",
            observaciones="Compra de equipos de red y consumibles. Pendiente de recibir un router.",
        ),
        admin.id,
    )
    _agregar_linea(db, f2.id, productos["SW-CISCO24"], 2, "520.00", ubic["a_nivel1"],
                   series=["SN-SW-0001", "SN-SW-0002"])
    _agregar_linea(db, f2.id, productos["RTR-MIKROTIK"], 2, "75.00", ubic["a_nivel1"],
                   series=["SN-RTR-0001"], observacion="Falta recibir una unidad (serie SN-RTR-0002)")
    _agregar_linea(db, f2.id, productos["PATCH-CAT6"], 20, "2.30", ubic["a_nivel2"])
    _agregar_linea(db, f2.id, productos["TON-HP26A"], 4, "82.00", ubic["a_nivel2"])

    # 6.3 Factura ANULADA (nunca afectó stock; al anular se limpian sus series en staging)
    f3 = facturas_service.crear_factura(
        db,
        FacturaCreate(
            proveedor_id=proveedores["Redes del Sur"],
            numero_factura="F-0003",
            fecha_factura=hoy - timedelta(days=9),
            fecha_recepcion=None,
            moneda="USD",
            observaciones="Emitida por duplicado; se anula antes de recibir.",
        ),
        admin.id,
    )
    _agregar_linea(db, f3.id, productos["MON-DELL24"], 1, "185.00", ubic["a_nivel1"],
                   series=["SN-MON-9999"])
    _agregar_linea(db, f3.id, productos["PATCH-CAT6"], 5, "2.50", ubic["a_nivel2"])
    facturas_service.anular_factura(
        db, f3.id, "Factura duplicada emitida por el proveedor", admin.id
    )

    # ------------------------------------------------------------------ 7. Carga inicial (sin factura)
    lote = CargarLoteRequest(
        unidades=[
            CargarUnidadInicialRequest(
                producto_id=productos["LAP-T14"], numero_serie="SN-LAP-0100",
                ubicacion_id=ubic["b_nivel1"], estado="en_bodega",
                garantia_hasta=hoy + timedelta(days=180), fecha_ingreso=hoy - timedelta(days=400),
                observaciones="Equipo de bodega (stock de respaldo)", motivo="Inventario físico inicial",
            ),
            CargarUnidadInicialRequest(
                producto_id=productos["MON-DELL24"], numero_serie="SN-MON-0100",
                ubicacion_id=ubic["contabilidad"], estado="asignado", asignado_a="María López",
                codigo_activo="ACT-0001", fecha_ingreso=hoy - timedelta(days=500),
                motivo="Inventario físico inicial",
            ),
            CargarUnidadInicialRequest(
                producto_id=productos["LAP-T14"], numero_serie="SN-LAP-0101",
                ubicacion_id=ubic["sistemas"], estado="asignado", asignado_a="Carlos Pérez",
                codigo_activo="ACT-0002", garantia_hasta=hoy + timedelta(days=65),
                fecha_ingreso=hoy - timedelta(days=300), motivo="Inventario físico inicial",
            ),
            CargarUnidadInicialRequest(
                producto_id=productos["MON-DELL24"], numero_serie="SN-MON-0101",
                ubicacion_id=ubic["taller"], estado="en_reparo",
                fecha_ingreso=hoy - timedelta(days=250), observaciones="Sin señal por HDMI",
                motivo="Inventario físico inicial",
            ),
            CargarUnidadInicialRequest(
                producto_id=productos["LAP-T14"], numero_serie="SN-LAP-0102",
                ubicacion_id=ubic["b_nivel1"], estado="en_bodega",
                fecha_ingreso=hoy - timedelta(days=600), motivo="Inventario físico inicial",
            ),
            CargarUnidadInicialRequest(
                producto_id=productos["MON-DELL24"], numero_serie="SN-MON-0102",
                ubicacion_id=ubic["b_nivel1"], estado="en_bodega",
                fecha_ingreso=hoy - timedelta(days=450), motivo="Inventario físico inicial",
            ),
        ],
        stock=[
            CargarStockInicialRequest(
                producto_id=productos["MOU-USB"], ubicacion_id=ubic["a_nivel1"], cantidad=2,
                motivo="Inventario físico inicial",
            ),
            CargarStockInicialRequest(
                producto_id=productos["TON-HP26A"], ubicacion_id=ubic["a_nivel2"], cantidad=3,
                motivo="Inventario físico inicial",
            ),
            CargarStockInicialRequest(
                producto_id=productos["PATCH-CAT6"], ubicacion_id=ubic["a_nivel2"], cantidad=6,
                motivo="Inventario físico inicial",
            ),
        ],
    )
    inicial_service.cargar_inicial_lote(db, lote, admin.id)

    # ------------------------------------------------------------------ 8. Operaciones de unidades
    # asignar (en_bodega -> asignado)
    unidades_service.asignar_unidad(db, _unidad_por_serie(db, "SN-MON-0001").id, ubic["contabilidad"], "María López", admin.id)
    # asignar (en_bodega -> asignado) y devolver (asignado -> en_bodega)
    unidades_service.asignar_unidad(db, _unidad_por_serie(db, "SN-MON-0002").id, ubic["sistemas"], "Carlos Pérez", admin.id)
    unidades_service.devolver_unidad(db, _unidad_por_serie(db, "SN-MON-0002").id, ubic["a_nivel1"], admin.id)
    # asignar laptop y registrar metadatos (código de activo, garantía, observaciones)
    u_lap1 = _unidad_por_serie(db, "SN-LAP-0001")
    unidades_service.asignar_unidad(db, u_lap1.id, ubic["sistemas"], "Carlos Pérez", admin.id)
    unidades_service.actualizar_datos_unidad(
        db,
        u_lap1.id,
        UnidadUpdate(
            codigo_activo="ACT-0003",
            garantia_hasta=hoy + timedelta(days=300),
            observaciones="Equipo asignado al área de desarrollo",
        ),
    )
    # enviar a reparo y luego devolver (en_reparo -> en_bodega)
    u_lap2 = _unidad_por_serie(db, "SN-LAP-0002")
    unidades_service.enviar_a_reparo(db, u_lap2.id, ubic["taller"], "Batería hinchada", admin.id)
    unidades_service.devolver_unidad(db, u_lap2.id, ubic["a_nivel1"], admin.id)
    # baja definitiva (queda dado_de_baja)
    unidades_service.dar_de_baja(db, _unidad_por_serie(db, "SN-LAP-0100").id, "Equipo obsoleto; no enciende", admin.id)
    # baja y reactivación (dado_de_baja -> en_bodega con movimiento carga_inicial)
    u_lap102 = _unidad_por_serie(db, "SN-LAP-0102")
    unidades_service.dar_de_baja(db, u_lap102.id, "Pantalla dañada; pendiente de evaluación", admin.id)
    unidades_service.reactivar_unidad(db, u_lap102.id, ubic["b_nivel1"], "Reactivado tras diagnóstico favorable", admin.id)
    # pérdida (queda perdido)
    unidades_service.marcar_perdida(db, _unidad_por_serie(db, "SN-MON-0102").id, "No encontrado en conteo físico", admin.id)

    # ------------------------------------------------------------------ 9. Operaciones de stock (consumibles)
    stock_service.transferir_stock(
        db, producto_id=productos["MOU-USB"], ubicacion_origen_id=ubic["a_nivel2"],
        ubicacion_destino_id=ubic["sistemas"], cantidad=3, motivo="Reposición solicitud TI", usuario_id=admin.id,
    )
    stock_service.salida_stock(
        db, producto_id=productos["MOU-USB"], ubicacion_id=ubic["sistemas"], cantidad=2,
        asignado_a="Carlos Pérez", motivo="Entrega a usuario nuevo", usuario_id=admin.id,
    )
    stock_service.salida_stock(
        db, producto_id=productos["TEC-USB"], ubicacion_id=ubic["a_nivel2"], cantidad=1,
        asignado_a="María López", motivo="Reemplazo por daño", usuario_id=admin.id,
    )
    stock_service.transferir_stock(
        db, producto_id=productos["TEC-USB"], ubicacion_origen_id=ubic["a_nivel2"],
        ubicacion_destino_id=ubic["contabilidad"], cantidad=1, motivo="Solicitud Contabilidad", usuario_id=admin.id,
    )
    stock_service.ajustar_stock(
        db, producto_id=productos["CAB-HDMI"], ubicacion_id=ubic["a_nivel2"], delta=2,
        motivo="Conteo físico: sobrante", usuario_id=admin.id,
    )
    stock_service.ajustar_stock(
        db, producto_id=productos["CAB-HDMI"], ubicacion_id=ubic["a_nivel2"], delta=-1,
        motivo="Conteo físico: unidad defectuosa", usuario_id=admin.id,
    )
    stock_service.salida_stock(
        db, producto_id=productos["TON-HP26A"], ubicacion_id=ubic["a_nivel2"], cantidad=2,
        asignado_a="María López", motivo="Cambio de tóner impresora Contabilidad", usuario_id=admin.id,
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Carga datos mock en la base de inventario.")
    parser.add_argument(
        "--reset",
        action="store_true",
        help="Vacía todas las tablas (TRUNCATE ... RESTART IDENTITY CASCADE) antes de sembrar.",
    )
    args = parser.parse_args()

    Base.metadata.create_all(bind=engine)

    with SessionLocal() as db:
        if args.reset:
            print("Reiniciando tablas (TRUNCATE ... RESTART IDENTITY CASCADE)...")
            resetear_base(db)
        else:
            resumen = contar_tablas(db)
            if any(total > 0 for total in resumen.values()):
                print("La base ya contiene datos; no se sembró nada. Usa --reset para reiniciar y resembrar.")
                _imprimir_resumen(db)
                return

        print("Sembrando datos mock con los services...")
        sembrar(db)
        _imprimir_resumen(db)

    print("\nSeed completado.")
    print(f"  Usuario admin: {settings.admin_username} / PIN {settings.admin_pin} (rol admin)")
    print("  Usuario lectura: bodega / PIN 5678 (rol user)")


if __name__ == "__main__":
    main()
