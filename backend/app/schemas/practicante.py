from datetime import time
from typing import Optional, List
from uuid import UUID
from pydantic import BaseModel

from app.models.practicante import PracticantePriority


class PracticanteBase(BaseModel):
    nombre: str
    cuatrimestre: Optional[str] = None
    prioridad: PracticantePriority = PracticantePriority.media
    activo: bool = True


class PracticanteCreate(PracticanteBase):
    pass


class PracticanteUpdate(BaseModel):
    nombre: Optional[str] = None
    cuatrimestre: Optional[str] = None
    prioridad: Optional[PracticantePriority] = None
    activo: Optional[bool] = None


class Practicante(BaseModel):
    id: UUID
    nombre: str
    cuatrimestre: Optional[str] = None
    prioridad: PracticantePriority
    activo: bool

    class Config:
        from_attributes = True


# Replace payload for bulk upsert (Option B)
class PracticanteDisponibilidadReplaceItem(BaseModel):
    day_of_week: int
    hora_inicio: time
    hora_fin: time
    disponible_en_vacaciones: bool = False
    disponible_fin_de_semana: bool = False


class PracticanteDisponibilidadesReplace(BaseModel):
    items: List[PracticanteDisponibilidadReplaceItem]


class PracticanteDisponibilidadBase(BaseModel):
    practicante_id: UUID
    day_of_week: int
    hora_inicio: time
    hora_fin: time
    disponible_en_vacaciones: bool = False
    disponible_fin_de_semana: bool = False


class PracticanteDisponibilidadCreate(PracticanteDisponibilidadBase):
    pass


class PracticanteDisponibilidad(BaseModel):
    id: UUID
    practicante_id: UUID
    day_of_week: int
    hora_inicio: time
    hora_fin: time
    disponible_en_vacaciones: bool
    disponible_fin_de_semana: bool

    class Config:
        from_attributes = True
