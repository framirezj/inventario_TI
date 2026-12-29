"""Respuestas de error comunes para documentar en OpenAPI.

Uso en routers:
    @router.post("/algo", responses=errores(401, 403, 404, 409))
Las respuestas de validación (422) las agrega FastAPI automáticamente cuando el endpoint
tiene parámetros o cuerpo validados por Pydantic.
"""

from pydantic import BaseModel

DESCRIPCIONES_ERROR = {
    400: "Regla de negocio incumplida (datos inválidos, estado incorrecto, etc.).",
    401: "No autenticado: falta el token o es inválido/expirado.",
    403: "Prohibido: se requiere rol admin.",
    404: "Recurso no encontrado.",
    409: "Conflicto con el estado actual del recurso o registro duplicado.",
}


class ErrorResponse(BaseModel):
    detail: str


def errores(*codigos: int) -> dict[int | str, dict]:
    """Devuelve el diccionario `responses` de FastAPI para los códigos HTTP indicados."""
    return {
        codigo: {"model": ErrorResponse, "description": DESCRIPCIONES_ERROR[codigo]}
        for codigo in codigos
    }
