from sqlalchemy import text
from app.db.session import engine
from app.db.base import Base as CoreBase
from app.models import department, user, equipment

# Inicializa la base de datos
def init_db():
    """Crea todas las tablas en la base de datos de forma síncrona."""
    from app.db.session import engine
    from sqlalchemy import text
    # Importar modelos nuevos para registrar mapeos
    from app.models import department, user, equipment, position  # noqa: F401
    # Importar modelos de mantenimiento para registrar sus tablas
    from app.models import maintenance  # noqa: F401
    with engine.begin() as conn:
        CoreBase.metadata.create_all(bind=conn)
        result = conn.execute(text("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'"))
        tables = [row[0] for row in result]
        print(f"Tablas creadas: {', '.join(tables)}")
    print("✅ Base de datos inicializada correctamente")
