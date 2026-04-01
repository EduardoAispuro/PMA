from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.db.init_db import init_db
from app.api.inventory.departments import router as departments_router
from app.api.inventory.users import router as users_router
from app.api.inventory.equipments import router as equipments_router
from app.api.inventory.maintenance import router as maintenance_router
from app.api.inventory.practicantes import router as practicantes_router
from app.api.inventory.positions import router as positions_router

app = FastAPI(title=settings.PROJECT_NAME)

# CORS: permitir cualquier origen con credenciales
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=".*",  # Permite todos los orígenes
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

api_prefix = settings.API_V1_STR

# Routers
app.include_router(departments_router, prefix=api_prefix)
app.include_router(users_router, prefix=api_prefix)
app.include_router(equipments_router, prefix=api_prefix)
app.include_router(positions_router, prefix=api_prefix)
app.include_router(maintenance_router, prefix=api_prefix)
app.include_router(practicantes_router, prefix=api_prefix)


@app.on_event("startup")
def on_startup():
    # Crea tablas si no existen
    init_db()


@app.get("/")
def root():
    return {"status": "ok", "name": settings.PROJECT_NAME}

