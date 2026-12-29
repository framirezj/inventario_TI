import type { components } from './schema'

export type Schemas = components['schemas']

// Auth & Usuarios
export type TokenResponse = Schemas['TokenResponse']
export type UsuarioRead = Schemas['UsuarioRead']
export type UsuarioCreate = Schemas['UsuarioCreate']
export type UsuarioUpdate = Schemas['UsuarioUpdate']
export type PinUpdate = Schemas['PinUpdate']
export type RolUsuario = UsuarioRead['rol']

// Catálogo
export type CategoriaRead = Schemas['CategoriaRead']
export type CategoriaCreate = Schemas['CategoriaCreate']
export type CategoriaUpdate = Schemas['CategoriaUpdate']

export type ProveedorRead = Schemas['ProveedorRead']
export type ProveedorCreate = Schemas['ProveedorCreate']
export type ProveedorUpdate = Schemas['ProveedorUpdate']

export type ProductoRead = Schemas['ProductoRead']
export type ProductoCreate = Schemas['ProductoCreate']
export type ProductoUpdate = Schemas['ProductoUpdate']
export type TipoSeguimiento = ProductoRead['tipo_seguimiento']

export type UbicacionRead = Schemas['UbicacionRead']
export type UbicacionCreate = Schemas['UbicacionCreate']
export type UbicacionUpdate = Schemas['UbicacionUpdate']
export type TipoUbicacion = UbicacionRead['tipo']

// Facturas
export type FacturaResumen = Schemas['FacturaResumen']
export type FacturaDetalle = Schemas['FacturaDetalle']
export type FacturaCreate = Schemas['FacturaCreate']
export type FacturaUpdate = Schemas['FacturaUpdate']
export type FacturaLineaRead = Schemas['FacturaLineaRead']
export type FacturaLineaCreate = Schemas['FacturaLineaCreate']
export type FacturaLineaUpdate = Schemas['FacturaLineaUpdate']
export type FacturaLineaSerieRead = Schemas['FacturaLineaSerieRead']
export type SeriesCreate = Schemas['SeriesCreate']
export type AnularFacturaRequest = Schemas['AnularFacturaRequest']
export type EstadoFactura = FacturaResumen['estado']

// Stock y Kardex
export type ExistenciaRead = Schemas['ExistenciaRead']
export type ProductoBajoMinimoRead = Schemas['ProductoBajoMinimoRead']
export type MovimientoRead = Schemas['MovimientoRead']
export type TipoMovimiento = MovimientoRead['tipo']
export type TransferenciaRequest = Schemas['TransferenciaRequest']
export type SalidaRequest = Schemas['SalidaRequest']
export type AjusteRequest = Schemas['AjusteRequest']

// Unidades
export type UnidadRead = Schemas['UnidadRead']
export type UnidadUpdate = Schemas['UnidadUpdate']
export type EstadoUnidad = UnidadRead['estado']
export type AsignarRequest = Schemas['AsignarRequest']
export type DevolverRequest = Schemas['DevolverRequest']
export type RepararRequest = Schemas['RepararRequest']
export type MotivoRequest = Schemas['MotivoRequest']
export type ReactivarRequest = Schemas['ReactivarRequest']

// Inventario Inicial
export type CargarUnidadInicialRequest = Schemas['CargarUnidadInicialRequest']
export type CargarStockInicialRequest = Schemas['CargarStockInicialRequest']
export type CargarLoteRequest = Schemas['CargarLoteRequest']
export type CargarLoteResponse = Schemas['CargarLoteResponse']
