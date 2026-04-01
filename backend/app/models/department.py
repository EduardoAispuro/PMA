from sqlalchemy import Column, String, Enum, Date, DateTime
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from datetime import datetime
import enum
import uuid

from app.db.base import Base


class PriorityEnum(str, enum.Enum):
    low = 'low'
    medium = 'medium'
    high = 'high'


class Department(Base):
    __tablename__ = 'departments'

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    nombre = Column(String(120), nullable=False, index=True)
    prioridad = Column(Enum(PriorityEnum, name='priority_enum'), nullable=False, default=PriorityEnum.low)
    # Nivel de uso del departamento (low/medium/high) usado para heredar a los equipos vía puesto
    class UsageLevelEnum(str, enum.Enum):
        low = 'low'
        medium = 'medium'
        high = 'high'

    nivel_uso = Column(Enum(UsageLevelEnum, name='usage_level_enum'), nullable=False, default=UsageLevelEnum.medium)
    proxima_revision = Column(Date, nullable=True)
    descripcion = Column(String(255), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    usuarios = relationship('User', back_populates='departamento', cascade='all, delete-orphan')
    # No borrar equipos al eliminar el departamento: confiar en FK ondelete='SET NULL'
    equipos = relationship('Equipment', back_populates='departamento', cascade='save-update, merge', passive_deletes=True)
    # Mantener eliminación de puestos al borrar el departamento
    positions = relationship('Position', back_populates='departamento', cascade='all, delete-orphan')
