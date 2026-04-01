import os
from pydantic_settings import BaseSettings

# Genera una clase de configuración
class Settings(BaseSettings):
    API_V1_STR: str = "/api"
    PROJECT_NAME: str = "Programa de Mantenimiento Anual (PMA)"
    POSTGRES_SERVER: str = os.getenv("POSTGRES_SERVER", "db")
    POSTGRES_USER: str = os.getenv("POSTGRES_USER", "postgres")
    POSTGRES_PASSWORD: str = os.getenv("POSTGRES_PASSWORD", "postgres")
    POSTGRES_DB: str = os.getenv("POSTGRES_DB", "filavirtual")
    DATABASE_URL: str = f"postgresql+psycopg2://{POSTGRES_USER}:{POSTGRES_PASSWORD}@{POSTGRES_SERVER}:5432/{POSTGRES_DB}"

    # Parámetros para la puntuación de reemplazo de equipos (ajustables por entorno)
    PRIORIDAD_PESO_CPU: float = float(os.getenv("PRIORIDAD_PESO_CPU", "0.6"))
    PRIORIDAD_PESO_DISCO: float = float(os.getenv("PRIORIDAD_PESO_DISCO", "0.4"))
    PRIORIDAD_VIDA_UTIL_MAX_ANIOS: int = int(os.getenv("PRIORIDAD_VIDA_UTIL_MAX_ANIOS", "6"))

    # Pesos del score por hardware (modo sombra)
    PRIORIDAD_W_EDAD: float = float(os.getenv("PRIORIDAD_W_EDAD", "0.35"))
    PRIORIDAD_W_CPU: float = float(os.getenv("PRIORIDAD_W_CPU", "0.35"))
    PRIORIDAD_W_RAM: float = float(os.getenv("PRIORIDAD_W_RAM", "0.20"))
    PRIORIDAD_W_STORAGE: float = float(os.getenv("PRIORIDAD_W_STORAGE", "0.10"))

    # Flag opcional: preferir Equipment.department_id para prioridad de departamento
    USE_EQUIPMENT_DEPARTMENT_PRIORITY: bool = os.getenv("USE_EQUIPMENT_DEPARTMENT_PRIORITY", "false").lower() in ("1", "true", "yes")

    # Factores por prioridad del departamento (separados de uso por puesto)
    PRIORIDAD_FACTOR_DEPARTAMENTO_LOW: float = float(os.getenv("PRIORIDAD_FACTOR_DEPARTAMENTO_LOW", "0.5"))
    PRIORIDAD_FACTOR_DEPARTAMENTO_MEDIUM: float = float(os.getenv("PRIORIDAD_FACTOR_DEPARTAMENTO_MEDIUM", "1.0"))
    PRIORIDAD_FACTOR_DEPARTAMENTO_HIGH: float = float(os.getenv("PRIORIDAD_FACTOR_DEPARTAMENTO_HIGH", "1.5"))

    # Factores por nivel de uso del puesto
    PRIORIDAD_FACTOR_USO_LOW: float = float(os.getenv("PRIORIDAD_FACTOR_USO_LOW", "0.5"))
    PRIORIDAD_FACTOR_USO_MEDIUM: float = float(os.getenv("PRIORIDAD_FACTOR_USO_MEDIUM", "1.0"))
    PRIORIDAD_FACTOR_USO_HIGH: float = float(os.getenv("PRIORIDAD_FACTOR_USO_HIGH", "1.5"))

    # Umbral para decisión de reemplazo
    PRIORIDAD_UMBRAL_REEMPLAZO: float = float(os.getenv("PRIORIDAD_UMBRAL_REEMPLAZO", "80"))

    # Si se debe limitar la puntuación final a 100
    PRIORIDAD_CLAMP_FINAL: bool = os.getenv("PRIORIDAD_CLAMP_FINAL", "true").lower() in ("1", "true", "yes")

    # Horarios operativos y parámetros de mantenimiento
    OP_HORARIO_LV: str = os.getenv("OP_HORARIO_LV", "07:00-18:00")
    OP_HORARIO_SAB: str = os.getenv("OP_HORARIO_SAB", "07:00-13:00")
    OP_HORARIO_DOM: str = os.getenv("OP_HORARIO_DOM", "off")  # "off" o rango horario

    # Parámetros para factor de último mantenimiento
    ULTIMO_MANT_MAX_SEM: int = int(os.getenv("ULTIMO_MANT_MAX_SEM", "52"))
    ULTIMO_MANT_FACTOR_MAX: float = float(os.getenv("ULTIMO_MANT_FACTOR_MAX", "0.5"))

    class Config:
        case_sensitive = True

settings = Settings()
