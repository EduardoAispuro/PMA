from sqlalchemy import Column, String, DateTime, Boolean, ForeignKey
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from datetime import datetime
import uuid

from app.db.base import Base


class User(Base):
    __tablename__ = 'users'

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    nombre = Column(String(120), nullable=False, index=True)
    puesto = Column(String(120), nullable=True)
    email = Column(String(120), nullable=True, unique=True)
    telefono = Column(String(50), nullable=True)
    activo = Column(Boolean, default=True, nullable=False)
    department_id = Column(UUID(as_uuid=True), ForeignKey('departments.id', ondelete='SET NULL'), nullable=True)

    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    departamento = relationship('Department', back_populates='usuarios')
    equipos = relationship('Equipment', back_populates='usuario')
