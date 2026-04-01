from datetime import datetime
from typing import Optional
from uuid import UUID
from pydantic import BaseModel, EmailStr


class UserBase(BaseModel):
    nombre: str
    puesto: Optional[str] = None
    email: Optional[EmailStr] = None
    telefono: Optional[str] = None
    activo: bool = True
    department_id: Optional[UUID] = None

    model_config = {
        'from_attributes': True
    }


class UserCreate(UserBase):
    pass


class UserUpdate(BaseModel):
    nombre: Optional[str] = None
    puesto: Optional[str] = None
    email: Optional[EmailStr] = None
    telefono: Optional[str] = None
    activo: Optional[bool] = None
    department_id: Optional[UUID] = None


class User(UserBase):
    id: UUID
    created_at: datetime
    updated_at: datetime
