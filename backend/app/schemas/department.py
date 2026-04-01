from datetime import date, datetime
from typing import Optional
from uuid import UUID
from pydantic import BaseModel


class DepartmentBase(BaseModel):
    nombre: str
    prioridad: Optional[str] = 'low'
    nivel_uso: Optional[str] = 'medium'
    proxima_revision: Optional[date] = None
    descripcion: Optional[str] = None

    model_config = {
        'from_attributes': True
    }


class DepartmentCreate(DepartmentBase):
    pass


class DepartmentUpdate(BaseModel):
    nombre: Optional[str] = None
    prioridad: Optional[str] = None
    nivel_uso: Optional[str] = None
    proxima_revision: Optional[date] = None
    descripcion: Optional[str] = None


class Department(DepartmentBase):
    id: UUID
    created_at: datetime
    updated_at: datetime
