from sqlalchemy import Column, String, DateTime, ForeignKey, Enum
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from datetime import datetime
import uuid
import enum

from app.db.base import Base


class Position(Base):
    __tablename__ = 'positions'

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    nombre = Column(String(120), nullable=False, index=True)
    department_id = Column(UUID(as_uuid=True), ForeignKey('departments.id', ondelete='CASCADE'), nullable=False, index=True)
    # Nivel de uso del puesto para priorización fina dentro del departamento
    # Valores: low, medium, high
    class UsageLevelEnum(str, enum.Enum):
        low = 'low'
        medium = 'medium'
        high = 'high'

    nivel_uso = Column(Enum(UsageLevelEnum, name='usage_level_enum'), nullable=False, default=UsageLevelEnum.medium)

    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    departamento = relationship('Department', back_populates='positions')
    equipos = relationship('Equipment', back_populates='position')
