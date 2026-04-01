from sqlalchemy import Column, String, Date, DateTime, Integer, Enum, ForeignKey, JSON, Float
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from datetime import datetime
import enum
import uuid

from app.db.base import Base
from app.models.position import Position


class EquipmentType(str, enum.Enum):
    pc = 'pc'
    laptop = 'laptop'
    mac = 'mac'
    otro = 'otro'


class EquipmentState(str, enum.Enum):
    activo = 'activo'
    en_mantenimiento = 'en_mantenimiento'
    obsoleto = 'obsoleto'
    retirado = 'retirado'


class Equipment(Base):
    __tablename__ = 'equipments'

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    numero_serie = Column(String(120), unique=True, nullable=False, index=True)
    tipo = Column(Enum(EquipmentType, name='equipment_type_enum'), nullable=False, default=EquipmentType.laptop)
    marca = Column(String(80), nullable=True)
    modelo = Column(String(120), nullable=True)

    usuario_id = Column(UUID(as_uuid=True), ForeignKey('users.id', ondelete='SET NULL'), nullable=True)
    department_id = Column(UUID(as_uuid=True), ForeignKey('departments.id', ondelete='SET NULL'), nullable=True)
    position_id = Column(UUID(as_uuid=True), ForeignKey('positions.id', ondelete='SET NULL'), nullable=True)

    fecha_compra = Column(Date, nullable=True)
    fecha_cambio_planeada = Column(Date, nullable=True)
    vida_util_meses = Column(Integer, nullable=True)
    # Nivel de uso persistido (opcional). Se deriva a factor con settings.
    factor_uso_nivel = Column(Enum(Position.UsageLevelEnum, name='usage_level_enum'), nullable=True)

    # Último mantenimiento realizado (fecha y hora). Puede ser nulo si nunca se ha realizado.
    ultimo_mantenimiento_at = Column(DateTime, nullable=True)

    estado = Column(Enum(EquipmentState, name='equipment_state_enum'), nullable=False, default=EquipmentState.activo)

    # Especificaciones de hardware explícitas
    procesador = Column(String(120), nullable=True)
    memoria_ram_gb = Column(Integer, nullable=True)
    almacenamiento_marca = Column(String(80), nullable=True)
    almacenamiento_tipo = Column(String(20), nullable=True)  # HDD, SSD, Nvme
    almacenamiento_capacidad_gb = Column(Integer, nullable=True)
    # Segundo dispositivo de almacenamiento (opcional)
    almacenamiento2_marca = Column(String(80), nullable=True)
    almacenamiento2_tipo = Column(String(20), nullable=True)  # HDD, SSD, Nvme
    almacenamiento2_capacidad_gb = Column(Integer, nullable=True)

    software = Column(JSON, nullable=True)
    notas = Column(String(500), nullable=True)

    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    usuario = relationship('User', back_populates='equipos')
    departamento = relationship('Department', back_populates='equipos')
    position = relationship('Position', back_populates='equipos')
