from datetime import datetime
from typing import Optional
from uuid import UUID
from pydantic import BaseModel


class PositionBase(BaseModel):
    nombre: str
    department_id: UUID
    # low | medium | high
    nivel_uso: str = 'medium'

    model_config = {
        'from_attributes': True
    }


class PositionCreate(PositionBase):
    pass


class PositionUpdate(BaseModel):
    nombre: Optional[str] = None
    # low | medium | high
    nivel_uso: Optional[str] = None
    # permitir mover el puesto entre departamentos
    department_id: Optional[UUID] = None


class Position(PositionBase):
    id: UUID
    created_at: datetime
    updated_at: datetime
