from datetime import datetime
import enum
from sqlalchemy import (Column, String, DateTime, Enum, ForeignKey, Time, Boolean, Integer)
from sqlalchemy.dialects.postgresql import UUID
import uuid

from app.db.base import Base


class PracticantePriority(str, enum.Enum):
    alta = "alta"
    media = "media"
    baja = "baja"


class Practicante(Base):
    __tablename__ = "practicantes"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    nombre = Column(String(200), nullable=False)
    cuatrimestre = Column(String(50), nullable=True)
    prioridad = Column(Enum(PracticantePriority, name="practicante_priority_enum"), nullable=False, default=PracticantePriority.media)
    activo = Column(Boolean, nullable=False, default=True)

    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)


class PracticanteDisponibilidad(Base):
    __tablename__ = "practicante_disponibilidades"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    practicante_id = Column(UUID(as_uuid=True), ForeignKey("practicantes.id", ondelete="CASCADE"), nullable=False, index=True)
    day_of_week = Column(Integer, nullable=False)  # 0 = domingo, 6 = sábado
    hora_inicio = Column(Time, nullable=False)
    hora_fin = Column(Time, nullable=False)
    disponible_en_vacaciones = Column(Boolean, nullable=False, default=False)
    disponible_fin_de_semana = Column(Boolean, nullable=False, default=False)


class PracticanteAsignacion(Base):
    __tablename__ = "practicante_asignaciones"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    maintenance_id = Column(UUID(as_uuid=True), ForeignKey("maintenances.id", ondelete="CASCADE"), nullable=False, index=True)
    practicante_id = Column(UUID(as_uuid=True), ForeignKey("practicantes.id", ondelete="CASCADE"), nullable=False, index=True)
    asignado_en = Column(DateTime, default=datetime.utcnow, nullable=False)
