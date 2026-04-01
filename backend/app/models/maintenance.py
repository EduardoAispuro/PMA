from datetime import datetime, time
import enum
from sqlalchemy import (
    Column,
    String,
    Date,
    DateTime,
    Enum,
    ForeignKey,
    Integer,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
import uuid

from app.db.base import Base


class MaintenanceType(str, enum.Enum):
    operacional = "operacional"
    laboratorio = "laboratorio"


class MaintenanceState(str, enum.Enum):
    en_espera = "en_espera"        # sorteado para la semana, sin asignación
    en_curso = "en_curso"          # asignado a un practicante y en ejecución
    realizado = "realizado"        # completado
    cancelado = "cancelado"        # cancelado


class MaintenancePeriod(Base):
    __tablename__ = "maintenance_periods"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    year = Column(Integer, nullable=False, index=True)
    numero = Column(Integer, nullable=False)  # 1..3
    fecha_inicio = Column(Date, nullable=False)
    fecha_fin = Column(Date, nullable=False)


class MaintenanceSubperiod(Base):
    __tablename__ = "maintenance_subperiods"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    year = Column(Integer, nullable=False, index=True)
    numero = Column(Integer, nullable=False)  # 1..3
    fecha_inicio = Column(Date, nullable=False)
    fecha_fin = Column(Date, nullable=False)


class Maintenance(Base):
    __tablename__ = "maintenances"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    equipment_id = Column(UUID(as_uuid=True), ForeignKey("equipments.id", ondelete="CASCADE"), nullable=False, index=True)
    tipo = Column(Enum(MaintenanceType, name="maintenance_type_enum"), nullable=False)
    fecha_programada = Column(DateTime, nullable=False, index=True)
    fecha_realizada = Column(DateTime, nullable=True)
    estado = Column(Enum(MaintenanceState, name="maintenance_state_enum"), nullable=False, default=MaintenanceState.en_espera, index=True)

    periodo_id = Column(UUID(as_uuid=True), ForeignKey("maintenance_periods.id", ondelete="SET NULL"), nullable=True)
    subperiodo_id = Column(UUID(as_uuid=True), ForeignKey("maintenance_subperiods.id", ondelete="SET NULL"), nullable=True)

    prioridad_score_snapshot = Column(Integer, nullable=True)

    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    # Relationships
    periodo = relationship("MaintenancePeriod")
    subperiodo = relationship("MaintenanceSubperiod")

