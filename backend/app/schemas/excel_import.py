from pydantic import BaseModel
from typing import List, Optional, Dict, Any
from datetime import date


class ExcelImportResult(BaseModel):
    """Resultado de la importación de Excel"""
    success: bool
    total_rows: int
    imported_count: int
    updated_count: int = 0
    failed_count: int
    errors: List[Dict[str, Any]] = []
    warnings: List[Dict[str, Any]] = []


class ExcelImportPreview(BaseModel):
    """Vista previa de los datos del Excel antes de importar"""
    headers: List[str]
    sample_data: List[Dict[str, Any]]
    total_rows: int
    mapping_suggestions: Dict[str, str]


class EquipmentExcelRow(BaseModel):
    """Modelo para validar una fila de equipo del Excel"""
    numero_serie: Optional[str] = None
    tipo: Optional[str] = None
    marca: Optional[str] = None
    modelo: Optional[str] = None
    fecha_compra: Optional[date] = None
    fecha_cambio_planeada: Optional[date] = None
    anio_compra: Optional[int] = None
    mes_compra: Optional[int] = None
    vida_util_meses: Optional[int] = None
    estado: Optional[str] = None
    procesador: Optional[str] = None
    memoria_ram_gb: Optional[int] = None
    almacenamiento_marca: Optional[str] = None
    almacenamiento_tipo: Optional[str] = None
    almacenamiento_capacidad_gb: Optional[int] = None
    software: Optional[str] = None  # Se convertirá a JSON
    notas: Optional[str] = None
    
    # Campos para mapeo con usuarios/departamentos por nombre
    usuario_nombre: Optional[str] = None
    departamento_nombre: Optional[str] = None
    position_nombre: Optional[str] = None
