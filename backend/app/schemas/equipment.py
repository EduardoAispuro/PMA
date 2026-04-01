from datetime import date, datetime
from typing import Optional
from uuid import UUID
from pydantic import BaseModel


class EquipmentBase(BaseModel):
    numero_serie: str
    tipo: Optional[str] = 'laptop'
    marca: Optional[str] = None
    modelo: Optional[str] = None
    usuario_id: Optional[UUID] = None
    department_id: Optional[UUID] = None
    position_id: Optional[UUID] = None
    fecha_compra: Optional[date] = None
    fecha_cambio_planeada: Optional[date] = None
    vida_util_meses: Optional[int] = None
    estado: Optional[str] = 'activo'
    software: Optional[dict] = None
    notas: Optional[str] = None

    # Factor de uso: nivel categórico
    factor_uso_nivel: Optional[str] = None  # 'low' | 'medium' | 'high'

    # Campos opcionales derivados del frontend para hardware
    procesador: Optional[str] = None
    memoria_ram_gb: Optional[int] = None
    almacenamiento_marca: Optional[str] = None
    almacenamiento_tipo: Optional[str] = None  # HDD, SSD, Nvme
    almacenamiento_capacidad_gb: Optional[int] = None
    # Segundo dispositivo de almacenamiento (opcional)
    almacenamiento2_marca: Optional[str] = None
    almacenamiento2_tipo: Optional[str] = None  # HDD, SSD, Nvme
    almacenamiento2_capacidad_gb: Optional[int] = None

    model_config = {
        'from_attributes': True
    }


class EquipmentCreate(EquipmentBase):
    pass


class EquipmentUpdate(BaseModel):
    numero_serie: Optional[str] = None
    tipo: Optional[str] = None
    marca: Optional[str] = None
    modelo: Optional[str] = None
    usuario_id: Optional[UUID] = None
    department_id: Optional[UUID] = None
    position_id: Optional[UUID] = None
    fecha_compra: Optional[date] = None
    fecha_cambio_planeada: Optional[date] = None
    vida_util_meses: Optional[int] = None
    estado: Optional[str] = None
    software: Optional[dict] = None
    notas: Optional[str] = None

    # Campos opcionales derivados del frontend para hardware
    procesador: Optional[str] = None
    memoria_ram_gb: Optional[int] = None
    almacenamiento_marca: Optional[str] = None
    almacenamiento_tipo: Optional[str] = None  # HDD, SSD, Nvme
    almacenamiento_capacidad_gb: Optional[int] = None
    # Segundo dispositivo de almacenamiento (opcional)
    almacenamiento2_marca: Optional[str] = None
    almacenamiento2_tipo: Optional[str] = None  # HDD, SSD, Nvme
    almacenamiento2_capacidad_gb: Optional[int] = None


class Equipment(EquipmentBase):
    id: UUID
    created_at: datetime
    updated_at: datetime

    # Campos derivados (solo lectura)
    prioridad_score: Optional[float] = None
    prioridad_categoria: Optional[str] = None
    # Modo sombra (score por hardware para diagnóstico)
    prioridad_score_hw: Optional[float] = None
    prioridad_categoria_hw: Optional[str] = None
    # Variante: hardware con multiplicadores de negocio
    prioridad_score_hw_biz: Optional[float] = None
    prioridad_categoria_hw_biz: Optional[str] = None
    # Detalle de componentes del score HW (diagnóstico)
    hw_edad_score: Optional[float] = None
    hw_cpu_score: Optional[float] = None
    hw_ram_score: Optional[float] = None
    hw_storage_score: Optional[float] = None
    # Diagnóstico del score actual
    diag_edad_meses: Optional[int] = None
    diag_base_comp: Optional[float] = None
    diag_factor_departamento: Optional[float] = None
    diag_factor_uso: Optional[float] = None
    diag_puntuacion_final: Optional[float] = None
