# Frontend — Inventario Bodega TI (MVP v1)

Interfaz web construida con **Vite + React + TypeScript**, **Tailwind CSS v4 + shadcn/ui**, **TanStack Query**, **TanStack Table**, **React Hook Form + Zod**, **React Router v7** y tipos generados desde OpenAPI (`docs/openapi.json`).

## Requisitos

- **Node.js 20+** (probado con v24.16.0)
- Backend FastAPI corriendo en `http://127.0.0.1:8000` (con `CORS_ORIGINS=http://localhost:5173`)

## Puesta en marcha

```powershell
cd frontend
npm install
copy .env.example .env    # ajusta VITE_API_URL si el backend corre en otra URL
npm run dev               # http://localhost:5173
```

## Scripts útiles

| Comando | Descripción |
|---|---|
| `npm run dev` | Levanta Vite en `http://localhost:5173` |
| `npm run build` | Verifica TypeScript (`tsc -b`) y compila para producción en `dist/` |
| `npm run preview` | Previsualiza el build de producción |
| `npm run gen:api` | Regenera `src/shared/api/schema.d.ts` desde `../docs/openapi.json` |

## Credenciales mock

- **Admin (escritura y lectura):** `admin` / PIN `1234`
- **Solo lectura:** `bodega` / PIN `5678`

## Arquitectura por features (`src/`)

- `app/` — router, layout (sidebar + topbar + toggle tema claro/oscuro), `queryClient`, `ThemeProvider`
- `shared/` — cliente `fetch` (`api/client.ts`), errores FastAPI (`api/errors.ts`), tipos OpenAPI (`api/schema.d.ts`, `api/types.ts`), primitivas shadcn/ui, `DataTable` (TanStack Table), `UbicacionSelect`, utilidades de formato y árbol de ubicaciones
- `features/` — `auth`, `dashboard`, `facturas`, `stock`, `unidades`, `inventario-inicial`, `catalogo` (productos, categorías, proveedores, ubicaciones), `usuarios`

## Contrato del backend

- Guía de integración: [`../docs/FRONTEND.md`](../docs/FRONTEND.md)
- Contrato OpenAPI 3: [`../docs/openapi.json`](../docs/openapi.json)

Si el backend cambia, regenera el contrato y los tipos:

```powershell
cd backend
.venv\Scripts\python scripts\export_openapi.py
cd ..\frontend
npm run gen:api
```
