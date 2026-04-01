from fastapi import APIRouter, Depends, HTTPException, status, Query, UploadFile, File
from sqlalchemy.orm import Session
from sqlalchemy import or_
from typing import List, Optional
from uuid import UUID
from datetime import date, datetime
import calendar
import tempfile
import os

from app.db.session import get_db
from app.models.equipment import Equipment as EquipmentModel, EquipmentType, EquipmentState
from app.models.department import Department as DepartmentModel, PriorityEnum
from app.models.position import Position as PositionModel
from app.schemas.equipment import Equipment as EquipmentSchema, EquipmentCreate, EquipmentUpdate
from app.schemas.excel_import import ExcelImportResult, ExcelImportPreview
from app.utils.excel_processor import ExcelProcessor
from app.core.config import settings

router = APIRouter(prefix="/equipos", tags=["Equipos"])


@router.get("/", response_model=List[EquipmentSchema])
def list_equipments(
    db: Session = Depends(get_db),
    department_id: Optional[UUID] = Query(None),
    unassigned_only: bool = Query(False),
):
    q = db.query(EquipmentModel)
    if department_id is not None:
        q = q.filter(EquipmentModel.department_id == department_id)
    if unassigned_only:
        # Incluir equipos sin puesto (position_id NULL) y equipos con position_id huérfano (puesto inexistente)
        q = (
            q.outerjoin(PositionModel, EquipmentModel.position_id == PositionModel.id)
             .filter(or_(EquipmentModel.position_id.is_(None), PositionModel.id.is_(None)))
        )

    items = q.order_by(EquipmentModel.created_at.desc()).all()

    def _months_between(a: date, b: date) -> int:
        if a is None or b is None:
            return 0
        if a > b:
            a, b = b, a
        return (b.year - a.year) * 12 + (b.month - a.month) - (1 if b.day < a.day else 0)

    def _factor_from_priority(priority: Optional[PriorityEnum]) -> float:
        # Factores de DEPARTAMENTO (separados de uso por puesto)
        if priority == PriorityEnum.high:
            return settings.PRIORIDAD_FACTOR_DEPARTAMENTO_HIGH
        if priority == PriorityEnum.medium:
            return settings.PRIORIDAD_FACTOR_DEPARTAMENTO_MEDIUM
        if priority == PriorityEnum.low:
            return settings.PRIORIDAD_FACTOR_DEPARTAMENTO_LOW
        return settings.PRIORIDAD_FACTOR_DEPARTAMENTO_MEDIUM

    def _factor_from_usage_level(nivel_uso: Optional[object]) -> float:
        # nivel_uso puede ser enum (Position.UsageLevelEnum) o string ('low'/'medium'/'high')
        val = None
        if nivel_uso is None:
            val = None
        elif hasattr(nivel_uso, 'value'):
            val = getattr(nivel_uso, 'value')  # enum -> str
        else:
            val = str(nivel_uso)

        if val == 'high':
            return settings.PRIORIDAD_FACTOR_USO_HIGH
        if val == 'medium':
            return settings.PRIORIDAD_FACTOR_USO_MEDIUM
        if val == 'low':
            return settings.PRIORIDAD_FACTOR_USO_LOW
        return settings.PRIORIDAD_FACTOR_USO_MEDIUM

    def _get_equipment_priority(e: EquipmentModel) -> Optional[PriorityEnum]:
        """
        Prioridad de departamento con preferencia por Equipment.department_id si existe.
        Si no hay department_id en el equipo, se usa el departamento del puesto.
        Si no hay información suficiente, retorna None (excluido del cálculo por no tener puesto).
        """
        # 1) Preferir department_id del equipo si está presente y apunta a un Department válido
        try:
            if getattr(e, 'department_id', None):
                dept = db.query(DepartmentModel).get(e.department_id)
                if dept is not None and getattr(dept, 'prioridad', None) is not None:
                    return dept.prioridad
        except Exception:
            pass
        # 2) Fallback: usar el departamento del puesto
        if not e.position_id:
            return None
        pos = db.query(PositionModel).get(e.position_id)
        if pos and pos.department_id:
            dept = db.query(DepartmentModel).get(pos.department_id)
            if dept:
                return dept.prioridad
        return None

    def _get_position_usage_level(e: EquipmentModel):
        """
        Devuelve nivel_uso del puesto asignado (position.nivel_uso).
        Si no hay puesto, retorna None.
        """
        if not e.position_id:
            return None
        pos = db.query(PositionModel).get(e.position_id)
        if pos is not None:
            return getattr(pos, 'nivel_uso', None)
        return None

    # ----------------------
    # Modo sombra: helpers HW
    # ----------------------
    def _cpu_score_from_string(cpu_str: Optional[str]) -> float:
        """Devuelve un 'riesgo' 0-100 (alto = peor) basado en el tier del procesador deducido del string."""
        if not cpu_str:
            return 70.0  # Option B: desconocido más severo
        s = str(cpu_str).strip().lower()
        # Intel
        if ' i9' in f" {s}" or s.startswith('i9'):
            return 20.0
        if ' i7' in f" {s}" or s.startswith('i7'):
            return 45.0
        if ' i5' in f" {s}" or s.startswith('i5'):
            return 70.0
        if ' i3' in f" {s}" or s.startswith('i3') or 'celeron' in s or 'pentium' in s:
            return 90.0
        # AMD
        if 'ryzen 9' in s:
            return 20.0
        if 'ryzen 7' in s:
            return 45.0
        if 'ryzen 5' in s:
            return 70.0
        if 'ryzen 3' in s or 'athlon' in s or 'fx-' in s:
            return 90.0
        return 70.0

    def _ram_score_from_gb(ram_gb: Optional[int]) -> float:
        """Mapea RAM a un riesgo 0-100 (alto = peor)."""
        try:
            val = int(ram_gb) if ram_gb is not None else None
        except Exception:
            val = None
        if val is None:
            return 80.0  # Option B: desconocido más severo
        # Sanitización simple
        if val < 2:
            val = 2
        if val > 512:
            val = 512
        if val >= 64:
            return 20.0
        if val >= 32:
            return 30.0
        if val >= 16:
            # Ajuste: dar más crédito a 16GB para evitar marcar como obsoleto
            # equipos que aún rinden bien en la práctica
            return 45.0
        if val >= 8:
            return 85.0
        return 98.0  # <= 4 GB

    def _normalize_storage_type(s: Optional[str]) -> Optional[str]:
        if not s:
            return None
        t = str(s).strip().lower()
        if 'nvme' in t or 'nmve' in t:
            return 'nvme'
        if 'ssd' in t:
            return 'ssd'
        if 'hdd' in t or 'sata' in t or '5400' in t or '7200' in t:
            return 'hdd'
        return None

    def _storage_score(primary: Optional[str], secondary: Optional[str]) -> float:
        """Devuelve riesgo 0-100. Usa el tipo principal; si hay mezcla SSD+HDD y no sabemos SO, aplica recargo +5.
        primary/secondary son strings libres; se normalizan a {'hdd','ssd','nvme'}.
        """
        p = _normalize_storage_type(primary)
        s = _normalize_storage_type(secondary)

        def base_score(t: Optional[str]) -> float:
            if t == 'hdd':
                return 90.0  # Option B: HDD muy penalizado
            if t == 'ssd':
                # Ajuste: SSD ligeramente mejor puntuado
                return 45.0
            if t == 'nvme':
                # Ajuste: NVMe ligeramente mejor puntuado
                return 25.0
            # Option B: desconocido se trata como HDD
            return 90.0

        # Elegir primario
        chosen = p if p is not None else s
        score = base_score(chosen)
        # Mezcla SSD + HDD: asumir experiencia SSD con pequeño recargo
        types = {t for t in (p, s) if t is not None}
        if 'ssd' in types or 'nvme' in types:
            if 'hdd' in types and (chosen in {'ssd', 'nvme'}):
                score = min(100.0, score + 5.0)
        return score

    # Parámetros
    vida_util_max_meses = settings.PRIORIDAD_VIDA_UTIL_MAX_ANIOS * 12
    peso_cpu = settings.PRIORIDAD_PESO_CPU
    peso_disco = settings.PRIORIDAD_PESO_DISCO
    umbral = settings.PRIORIDAD_UMBRAL_REEMPLAZO
    clamp_final = settings.PRIORIDAD_CLAMP_FINAL
    # Pesos modo sombra (hardware)
    w_edad = settings.PRIORIDAD_W_EDAD
    w_cpu = settings.PRIORIDAD_W_CPU
    w_ram = settings.PRIORIDAD_W_RAM
    w_storage = settings.PRIORIDAD_W_STORAGE

    today = date.today()

    for e in items:
        # Excluir del cálculo si no está asignado a un puesto
        if not getattr(e, 'position_id', None):
            setattr(e, 'prioridad_score', None)
            setattr(e, 'prioridad_categoria', None)
            setattr(e, 'factor_uso', None)
            continue

        # Edad basada en fecha_compra (acepta date o ISO string 'YYYY-MM-DD')
        if isinstance(e.fecha_compra, date):
            edad_meses = _months_between(e.fecha_compra, today)
        elif isinstance(getattr(e, 'fecha_compra', None), str):
            try:
                fc = date.fromisoformat(getattr(e, 'fecha_compra'))
                edad_meses = _months_between(fc, today)
            except Exception:
                edad_meses = 0
        else:
            edad_meses = 0

        # Normalización a 0-100, vida útil máxima
        base_comp = min((edad_meses / vida_util_max_meses) * 100, 100) if vida_util_max_meses > 0 else 0

        # Ponderación CPU/Disco (mismo proxy: fecha_compra)
        puntuacion_cpu = base_comp
        puntuacion_disco = base_comp
        puntuacion_base = (puntuacion_cpu * peso_cpu) + (puntuacion_disco * peso_disco)

        # Factores: prioridad del departamento (por puesto) y nivel de uso del puesto
        priority = _get_equipment_priority(e)
        factor_departamento = _factor_from_priority(priority)
        # Resolver factor_uso estrictamente desde el puesto asignado
        nivel_uso = _get_position_usage_level(e)
        factor_uso = _factor_from_usage_level(nivel_uso)

        puntuacion_final = puntuacion_base * factor_departamento * factor_uso
        # Ajuste por último mantenimiento (mayor tiempo sin mantenimiento => mayor prioridad)
        try:
            if getattr(e, 'ultimo_mantenimiento_at', None):
                # Calcular semanas transcurridas desde el último mantenimiento
                delta_dias = (today - e.ultimo_mantenimiento_at.date()).days
                delta_sem = max(delta_dias // 7, 0)
                factor_ultimo = 1.0 + min(
                    (delta_sem / max(settings.ULTIMO_MANT_MAX_SEM, 1)),
                    settings.ULTIMO_MANT_FACTOR_MAX,
                )
                puntuacion_final = puntuacion_final * factor_ultimo
        except Exception:
            # Ante cualquier inconveniente con la fecha, ignorar el ajuste
            pass
        if clamp_final:
            puntuacion_final = max(0.0, min(100.0, float(puntuacion_final)))

        # Categorías por rangos
        if puntuacion_final >= umbral:
            categoria = "obsoleto"
        elif puntuacion_final >= 50:
            categoria = "por_cambiar_pronto"
        else:
            categoria = "optimo"

        # Adjuntar atributos dinámicos para pydantic
        setattr(e, 'prioridad_score', float(round(puntuacion_final, 2)))
        setattr(e, 'prioridad_categoria', categoria)
        # Asegurar que factor_uso vaya explícito en la respuesta
        setattr(e, 'factor_uso', float(factor_uso))
        # Diagnóstico del score actual
        try:
            setattr(e, 'diag_edad_meses', int(edad_meses))
            setattr(e, 'diag_base_comp', float(round(base_comp, 2)))
            setattr(e, 'diag_factor_departamento', float(round(factor_departamento, 2)))
            setattr(e, 'diag_factor_uso', float(round(factor_uso, 2)))
            setattr(e, 'diag_puntuacion_final', float(round(puntuacion_final, 2)))
        except Exception:
            pass

        # ----------------------
        # Modo sombra: score HW (PURO, sin multiplicadores de negocio)
        # ----------------------
        try:
            edad_score = base_comp  # ya está en 0-100
            cpu_score = _cpu_score_from_string(getattr(e, 'procesador', None))
            ram_score = _ram_score_from_gb(getattr(e, 'memoria_ram_gb', None))
            storage_score = _storage_score(
                getattr(e, 'almacenamiento_tipo', None),
                getattr(e, 'almacenamiento2_tipo', None),
            )
            score_base_hw = (
                (edad_score * w_edad)
                + (cpu_score * w_cpu)
                + (ram_score * w_ram)
                + (storage_score * w_storage)
            )
            # IMPORTANTE: en modo sombra reportamos el score de HARDWARE puro,
            # sin multiplicadores por prioridad de departamento ni nivel de uso,
            # ni ajuste por mantenimiento. Así comparamos "capacidad técnica"
            # entre equipos sin sesgo de negocio.
            puntuacion_final_hw = score_base_hw
            if clamp_final:
                puntuacion_final_hw = max(0.0, min(100.0, float(puntuacion_final_hw)))

            if puntuacion_final_hw >= umbral:
                categoria_hw = "obsoleto"
            elif puntuacion_final_hw >= 50:
                categoria_hw = "por_cambiar_pronto"
            else:
                categoria_hw = "optimo"

            setattr(e, 'prioridad_score_hw', float(round(puntuacion_final_hw, 2)))
            setattr(e, 'prioridad_categoria_hw', categoria_hw)
            # Componentes para diagnóstico
            setattr(e, 'hw_edad_score', float(round(edad_score, 2)))
            setattr(e, 'hw_cpu_score', float(round(cpu_score, 2)))
            setattr(e, 'hw_ram_score', float(round(ram_score, 2)))
            setattr(e, 'hw_storage_score', float(round(storage_score, 2)))

            # Variante: Hardware + Negocio (aplica multiplicadores de depto/uso)
            puntuacion_final_hw_biz = score_base_hw * factor_departamento * factor_uso
            if clamp_final:
                puntuacion_final_hw_biz = max(0.0, min(100.0, float(puntuacion_final_hw_biz)))
            if puntuacion_final_hw_biz >= umbral:
                categoria_hw_biz = "obsoleto"
            elif puntuacion_final_hw_biz >= 50:
                categoria_hw_biz = "por_cambiar_pronto"
            else:
                categoria_hw_biz = "optimo"
            setattr(e, 'prioridad_score_hw_biz', float(round(puntuacion_final_hw_biz, 2)))
            setattr(e, 'prioridad_categoria_hw_biz', categoria_hw_biz)

            # Uplift opcional de categoría según hardware bajo uso medio/alto
            # Regla: si la categoría actual es 'optimo' pero el hardware luce "justo",
            # y el puesto es de uso 'medium' o 'high', elevar a 'por_cambiar_pronto'.
            try:
                # Normalizar condiciones de hardware "justo"
                ram_gb = getattr(e, 'memoria_ram_gb', None)
                storage_primary = _normalize_storage_type(getattr(e, 'almacenamiento_tipo', None))
                # Ignorar secundario para uplift; solo importa si el PRIMARIO es HDD
                primary_is_hdd = (storage_primary == 'hdd')
                uso_val = _get_position_usage_level(e)
                uso_str = getattr(uso_val, 'value', uso_val) if uso_val is not None else None
                uso_str = str(uso_str) if uso_str is not None else None

                uplift_needed = False
                if categoria == 'optimo' and uso_str in ('medium', 'high'):
                    hw = float(puntuacion_final_hw)
                    if uso_str == 'high':
                        if hw >= 45.0 or (ram_gb is not None and ram_gb <= 8) or primary_is_hdd:
                            uplift_needed = True
                    else:  # medium
                        if hw >= 55.0 or (ram_gb is not None and ram_gb <= 8) or primary_is_hdd:
                            uplift_needed = True
                if uplift_needed:
                    categoria = 'por_cambiar_pronto'
                    setattr(e, 'prioridad_categoria', categoria)
            except Exception:
                pass
        except Exception:
            # No bloquear respuesta si algo falla en modo sombra
            setattr(e, 'prioridad_score_hw', None)
            setattr(e, 'prioridad_categoria_hw', None)
            setattr(e, 'hw_edad_score', None)
            setattr(e, 'hw_cpu_score', None)
            setattr(e, 'hw_ram_score', None)
            setattr(e, 'hw_storage_score', None)

    return items


@router.get("/count")
def count_equipments(db: Session = Depends(get_db)):
    """Devuelve el número total de equipos en la base de datos."""
    q = db.query(EquipmentModel)
    return q.count()


@router.get("/{equipo_id}", response_model=EquipmentSchema)
def get_equipment(equipo_id: UUID, db: Session = Depends(get_db)):
    e = db.query(EquipmentModel).get(equipo_id)
    if not e:
        raise HTTPException(status_code=404, detail="Equipo no encontrado")
    return e


def _normalize_tipo_estado(payload_dict: dict) -> None:
    # Mapear valores legibles del frontend a enums del modelo
    tipo_map = {
        'Desktop PC': EquipmentType.pc,
        'PC': EquipmentType.pc,
        'Laptop': EquipmentType.laptop,
        'desktop': EquipmentType.pc,
        'pc': EquipmentType.pc,
        'laptop': EquipmentType.laptop,
        'mac': EquipmentType.mac,
        'otro': EquipmentType.otro,
    }
    estado_map = {
        'Activo': EquipmentState.activo,
        'En Mantenimiento': EquipmentState.en_mantenimiento,
        'Obsoleto': EquipmentState.obsoleto,
        'Retirado': EquipmentState.retirado,
        'activo': EquipmentState.activo,
        'en_mantenimiento': EquipmentState.en_mantenimiento,
        'obsoleto': EquipmentState.obsoleto,
        'retirado': EquipmentState.retirado,
        # Compatibilidad con valores antiguos
        'disponible': EquipmentState.activo,
        'mantenimiento': EquipmentState.en_mantenimiento,
        'baja': EquipmentState.retirado,
        'operativo': EquipmentState.activo,
        'asignado': EquipmentState.activo,
    }
    if 'tipo' in payload_dict and payload_dict['tipo'] is not None:
        payload_dict['tipo'] = tipo_map.get(payload_dict['tipo'], payload_dict['tipo'])
    if 'estado' in payload_dict and payload_dict['estado'] is not None:
        payload_dict['estado'] = estado_map.get(payload_dict['estado'], payload_dict['estado'])


# Eliminado: plegado al JSON hardware. Ahora se guardan campos de columnas directas.


@router.post("/", response_model=EquipmentSchema, status_code=status.HTTP_201_CREATED)
def create_equipment(payload: EquipmentCreate, db: Session = Depends(get_db)):
    data = payload.model_dump(exclude_none=True)
    _normalize_tipo_estado(data)
    # Calcular fecha_cambio_planeada si no se envía y existen fecha_compra + vida_util_meses
    if 'fecha_cambio_planeada' not in data or data.get('fecha_cambio_planeada') is None:
        fc = data.get('fecha_compra')
        vum = data.get('vida_util_meses')
        if isinstance(fc, date) and isinstance(vum, int) and vum >= 0:
            # Sumar meses con control de fin de mes
            y = fc.year
            m = fc.month + vum
            y += (m - 1) // 12
            m = ((m - 1) % 12) + 1
            # Ajustar día al último del mes destino si es necesario
            last_day = calendar.monthrange(y, m)[1]
            d = min(fc.day, last_day)
            data['fecha_cambio_planeada'] = date(y, m, d)
    e = EquipmentModel(**data)
    db.add(e)
    db.commit()
    db.refresh(e)
    return e


@router.put("/{equipo_id}", response_model=EquipmentSchema)
def update_equipment(equipo_id: UUID, payload: EquipmentUpdate, db: Session = Depends(get_db)):
    e = db.query(EquipmentModel).get(equipo_id)
    if not e:
        raise HTTPException(status_code=404, detail="Equipo no encontrado")
    data = payload.model_dump(exclude_unset=True)
    _normalize_tipo_estado(data)
    # Calcular fecha_cambio_planeada si no viene en el payload y hay datos suficientes
    if 'fecha_cambio_planeada' not in data or data.get('fecha_cambio_planeada') is None:
        fc = data.get('fecha_compra', e.fecha_compra)
        vum = data.get('vida_util_meses', e.vida_util_meses)
        if isinstance(fc, date) and isinstance(vum, int) and vum >= 0:
            y = fc.year
            m = fc.month + vum
            y += (m - 1) // 12
            m = ((m - 1) % 12) + 1
            last_day = calendar.monthrange(y, m)[1]
            d = min(fc.day, last_day)
            data['fecha_cambio_planeada'] = date(y, m, d)
    for field, value in data.items():
        setattr(e, field, value)
    db.commit()
    db.refresh(e)
    return e


@router.delete("/{equipo_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_equipment(equipo_id: UUID, db: Session = Depends(get_db)):
    e = db.query(EquipmentModel).get(equipo_id)
    if not e:
        return
    db.delete(e)
    db.commit()


@router.post("/import/preview", response_model=ExcelImportPreview)
async def preview_excel_import(
    file: UploadFile = File(...),
    strict: bool = Query(True, description="Si es True, valida encabezados exactamente y mapea a campos canónicos"),
    required: Optional[str] = Query(None, description="Lista CSV de columnas requeridas. Ej: 'numero_serie,fecha_compra'"),
    db: Session = Depends(get_db)
):
    """Vista previa de un archivo Excel antes de importar"""
    if not file.filename.endswith(('.xlsx', '.xls')):
        raise HTTPException(
            status_code=400,
            detail="Solo se permiten archivos Excel (.xlsx, .xls)"
        )
    
    # Guardar archivo temporalmente
    with tempfile.NamedTemporaryFile(delete=False, suffix='.xlsx') as tmp_file:
        content = await file.read()
        tmp_file.write(content)
        tmp_file_path = tmp_file.name
    
    try:
        processor = ExcelProcessor(db)
        required_columns = [c.strip().lower() for c in required.split(',')] if required else None
        preview = processor.preview_excel(tmp_file_path, strict_columns=strict, required_columns=required_columns)
        return preview
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))
    finally:
        # Limpiar archivo temporal
        if os.path.exists(tmp_file_path):
            os.unlink(tmp_file_path)


@router.post("/import", response_model=ExcelImportResult)
async def import_excel_equipments(
    file: UploadFile = File(...),
    strict: bool = Query(True, description="Si es True, valida encabezados exactamente y mapea a campos canónicos"),
    required: Optional[str] = Query(None, description="Lista CSV de columnas requeridas. Ej: 'numero_serie,fecha_compra'"),
    update_mode: bool = Query(False, description="Si es True, actualiza equipos existentes por numero_serie en lugar de fallar"),
    db: Session = Depends(get_db)
):
    """Importa equipos desde un archivo Excel"""
    if not file.filename.endswith(('.xlsx', '.xls')):
        raise HTTPException(
            status_code=400,
            detail="Solo se permiten archivos Excel (.xlsx, .xls)"
        )
    
    # Guardar archivo temporalmente
    with tempfile.NamedTemporaryFile(delete=False, suffix='.xlsx') as tmp_file:
        content = await file.read()
        tmp_file.write(content)
        tmp_file_path = tmp_file.name
    
    try:
        processor = ExcelProcessor(db)
        required_columns = [c.strip().lower() for c in required.split(',')] if required else None
        result = processor.import_excel(tmp_file_path, strict_columns=strict, required_columns=required_columns, update_mode=update_mode)
        return result
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))
    finally:
        # Limpiar archivo temporal
        if os.path.exists(tmp_file_path):
            os.unlink(tmp_file_path)


@router.get("/import/template")
async def download_excel_template():
    """Descarga una plantilla de Excel con ejemplos para importar equipos"""
    from app.utils.excel_template import generate_template_endpoint
    return generate_template_endpoint()
