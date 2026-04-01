from datetime import datetime, date
from typing import Optional
from uuid import UUID
from pydantic import BaseModel, Field

from app.models.maintenance import MaintenanceType, MaintenanceState


# Maintenance
class MaintenanceBase(BaseModel):
    equipment_id: UUID
    tipo: MaintenanceType
    fecha_programada: datetime
    periodo_id: Optional[UUID] = None
    subperiodo_id: Optional[UUID] = None


class MaintenanceCreate(MaintenanceBase):
    pass


class MaintenanceUpdate(BaseModel):
    fecha_programada: Optional[datetime] = None
    estado: Optional[MaintenanceState] = None
    periodo_id: Optional[UUID] = None
    subperiodo_id: Optional[UUID] = None


class Maintenance(BaseModel):
    id: UUID
    equipment_id: UUID
    tipo: MaintenanceType
    fecha_programada: datetime
    fecha_realizada: Optional[datetime]
    estado: MaintenanceState
    periodo_id: Optional[UUID]
    subperiodo_id: Optional[UUID]
    prioridad_score_snapshot: Optional[int]

    class Config:
        from_attributes = True


class MaintenanceWithDetails(Maintenance):
    equipo_numero_serie: Optional[str] = None
    puesto_nombre: Optional[str] = None
    usuario_nombre: Optional[str] = None
    department_nombre: Optional[str] = None
    practicante_nombre: Optional[str] = None


# KPIs
class MaintenanceKpis(BaseModel):
    week: str
    meta: int
    programados: int
    realizados: int
    restantes: int
    pendientes_semana_anterior: int | None = None
