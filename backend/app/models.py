"""Registro central de modelos.

Importar este módulo garantiza que las 11 tablas queden registradas en ``Base.metadata``
(necesario para ``Base.metadata.create_all``, para ``seed.py`` y para el reset de tablas).
"""

from app.features.categorias.models import Categoria
from app.features.facturas.models import Factura, FacturaLinea, FacturaLineaSerie
from app.features.productos.models import Producto
from app.features.proveedores.models import Proveedor
from app.features.stock.models import Existencia, Movimiento
from app.features.ubicaciones.models import Ubicacion
from app.features.unidades.models import Unidad
from app.features.usuarios.models import Usuario

__all__ = [
    "Categoria",
    "Existencia",
    "Factura",
    "FacturaLinea",
    "FacturaLineaSerie",
    "Movimiento",
    "Producto",
    "Proveedor",
    "Ubicacion",
    "Unidad",
    "Usuario",
]
