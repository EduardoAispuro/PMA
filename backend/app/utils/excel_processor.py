import pandas as pd
import openpyxl
from typing import List, Dict, Any, Optional, Tuple
from datetime import datetime, date
import json
import re
import unicodedata
from sqlalchemy.orm import Session
from uuid import UUID

from app.models.equipment import Equipment, EquipmentType, EquipmentState
from app.models.user import User
from app.models.department import Department
from app.models.position import Position
from app.schemas.excel_import import ExcelImportResult, ExcelImportPreview, EquipmentExcelRow
from app.core.config import settings


class ExcelProcessor:
    """Procesador de archivos Excel para importación de equipos"""
    
    # Mapeo de columnas comunes en español/inglés a campos del modelo
    COLUMN_MAPPING = {
        # Identificación básica
        'numero_serie': [
            'numero_serie', 'número_serie', 'número de serie', 'numero de serie',
            'serial_number', 'serial number', 'serial_no', 'serial no', 'serial', 'serie',
            'no_serie', 'no. serie', 'nro_serie', 'nº serie', 'num_serie', 'num. serie'
        ],
        'tipo': ['tipo', 'type', 'equipment_type', 'tipo_equipo'],
        'marca': ['marca', 'brand', 'fabricante', 'manufacturer'],
        'modelo': ['modelo', 'model'],
        # IDs directos (cuando ya se tienen los UUIDs)
        'usuario_id': ['usuario_id', 'user_id'],
        'department_id': ['department_id', 'departamento_id'],
        'position_id': ['position_id', 'posicion_id', 'puesto_id'],

        # Factor de uso directo (persistido en equipments)
        'factor_uso': ['factor_uso', 'usage_factor', 'factor uso', 'factor-de-uso'],
        
        # Fechas y vida útil
        'fecha_compra': ['fecha_compra', 'purchase_date', 'fecha_adquisicion', 'compra'],
        'fecha_cambio_planeada': ['fecha_cambio_planeada', 'planned_change_date', 'replacement_date', 'fecha_reemplazo'],
        # Campos auxiliares para inferir fecha_compra cuando no está incluida
        'anio_compra': ['anio_compra', 'anio', 'year', 'purchase_year'],
        'mes_compra': ['mes_compra', 'mes', 'month', 'purchase_month'],
        'vida_util_meses': ['vida_util_meses', 'useful_life_months', 'vida_util', 'meses_vida'],
        
        # Estado
        'estado': ['estado', 'status', 'state', 'condicion'],
        
        # Hardware
        'procesador': ['procesador', 'processor', 'cpu'],
        'memoria_ram_gb': ['memoria_ram_gb', 'ram_gb', 'memoria', 'ram'],
        'almacenamiento_marca': ['almacenamiento_marca', 'storage_brand', 'disco_marca'],
        'almacenamiento_tipo': ['almacenamiento_tipo', 'storage_type', 'tipo_disco'],
        'almacenamiento_capacidad_gb': ['almacenamiento_capacidad_gb', 'storage_capacity_gb', 'capacidad_gb'],
        # Segundo dispositivo de almacenamiento (opcional)
        'almacenamiento2_marca': ['almacenamiento2_marca', 'storage2_brand', 'disco2_marca'],
        'almacenamiento2_tipo': ['almacenamiento2_tipo', 'storage2_type', 'tipo_disco2'],
        'almacenamiento2_capacidad_gb': ['almacenamiento2_capacidad_gb', 'storage2_capacity_gb', 'capacidad2_gb'],
        
        # Otros
        'software': ['software', 'programas', 'applications'],
        'notas': ['notas', 'notes', 'observaciones', 'comentarios'],
        
        # Asignaciones (por nombre, se resolverán a IDs)
        'usuario_nombre': ['usuario', 'user', 'assigned_user', 'usuario_asignado'],
        'departamento_nombre': ['departamento', 'department', 'area'],
        'position_nombre': ['posicion', 'position', 'cargo', 'puesto']
    }
    
    def __init__(self, db: Session):
        self.db = db
    
    def preview_excel(self, file_path: str, strict_columns: bool = False, required_columns: Optional[List[str]] = None) -> ExcelImportPreview:
        """Genera una vista previa del archivo Excel"""
        try:
            # Leer el archivo Excel
            df = pd.read_excel(file_path, sheet_name=0)
            
            # Limpiar nombres de columnas
            df.columns = df.columns.str.strip().str.lower()

            # Detectar si la primera fila contiene nombres de campos y usarla como header real
            df = self._maybe_use_first_row_as_header(df)
            
            # Obtener headers y datos de muestra
            headers = df.columns.tolist()
            sample_data = df.head(5).fillna('').to_dict('records')
            
            # Validación estricta opcional
            if strict_columns:
                issues = self._validate_headers(headers, required_columns)
                if issues['missing'] or issues['unknown']:
                    # Mantener tipo Dict[str, str] para cumplir con el schema
                    missing_str = ','.join(issues['missing']) if issues['missing'] else ''
                    unknown_str = ','.join(issues['unknown']) if issues['unknown'] else ''
                    mapping_suggestions = {}
                    if missing_str:
                        mapping_suggestions['__STRICT_missing__'] = missing_str
                    if unknown_str:
                        mapping_suggestions['__STRICT_unknown__'] = unknown_str
                else:
                    # Mapear a campos canónicos usando COLUMN_MAPPING (si aplica)
                    mapping_suggestions = {}
                    for h in headers:
                        canonical = None
                        for field, aliases in self.COLUMN_MAPPING.items():
                            if h in [a.lower() for a in aliases] or h == field:
                                canonical = field
                                break
                        mapping_suggestions[h] = canonical or h
            else:
                # Generar sugerencias de mapeo
                mapping_suggestions = self._suggest_column_mapping(headers)
            
            return ExcelImportPreview(
                headers=headers,
                sample_data=sample_data,
                total_rows=len(df),
                mapping_suggestions=mapping_suggestions
            )
            
        except Exception as e:
            raise ValueError(f"Error al leer el archivo Excel: {str(e)}")
    
    def _suggest_column_mapping(self, headers: List[str]) -> Dict[str, str]:
        """Sugiere mapeo automático de columnas"""
        suggestions = {}
        
        # Intentamos una coincidencia robusta sin acentos y sin símbolos
        for header in headers:
            h_norm = self._normalize_text(header)
            for field, possible_names in self.COLUMN_MAPPING.items():
                if h_norm == self._normalize_text(field) or any(
                    h_norm == self._normalize_text(name) for name in possible_names
                ):
                    suggestions[header] = field
                    break
        
        return suggestions

    def _normalize_text(self, s: str) -> str:
        """Normaliza texto para comparación: minúsculas, sin acentos ni símbolos."""
        if s is None:
            return ''
        s = str(s).strip().lower()
        # quitar acentos
        s = ''.join(ch for ch in unicodedata.normalize('NFD', s) if unicodedata.category(ch) != 'Mn')
        # eliminar todo lo que no sea alfanumérico
        s = re.sub(r'[^a-z0-9]+', '', s)
        return s

    def _maybe_use_first_row_as_header(self, df: pd.DataFrame) -> pd.DataFrame:
        """Si la primera fila parece contener nombres de campos, usarla como encabezado real.
        Criterio: si al menos 5 valores de la primera fila coinciden (normalizados) con campos conocidos o alias.
        """
        try:
            if df.empty:
                return df
            first_row = df.iloc[0]
            match_count = 0
            for v in first_row.values:
                v_norm = self._normalize_text(str(v))
                if not v_norm:
                    continue
                # ¿coincide con algún campo conocido o alias?
                for field, aliases in self.COLUMN_MAPPING.items():
                    if v_norm == self._normalize_text(field) or any(
                        v_norm == self._normalize_text(a) for a in aliases
                    ):
                        match_count += 1
                        break
            if match_count >= 5:
                # usar la primera fila como encabezados
                new_cols = [str(v).strip().lower() for v in first_row.values]
                df = df.iloc[1:].copy()
                df.columns = new_cols
                # normalizar por consistencia
                df.columns = df.columns.str.strip().str.lower()
            return df
        except Exception:
            return df
    
    def import_excel(self, file_path: str, column_mapping: Dict[str, str] = None, strict_columns: bool = False, required_columns: Optional[List[str]] = None, update_mode: bool = False) -> ExcelImportResult:
        """Importa equipos desde un archivo Excel"""
        try:
            # Leer el archivo Excel
            df = pd.read_excel(file_path, sheet_name=0)
            df.columns = df.columns.str.strip().str.lower()

            # Detectar si la primera fila contiene nombres de campos y usarla como header real
            df = self._maybe_use_first_row_as_header(df)
            
            # Validar/definir mapeo
            if strict_columns:
                # En modo estricto: validar y mapear a campos canónicos cuando posible
                issues = self._validate_headers(df.columns.tolist(), required_columns)
                if issues['missing'] or issues['unknown']:
                    raise ValueError(f"Columnas inválidas en modo estricto. Faltan: {issues['missing'] or []}. Desconocidas: {issues['unknown'] or []}")
                column_mapping = {}
                for h in df.columns:
                    canonical = None
                    h_norm = self._normalize_text(h)
                    for field, aliases in self.COLUMN_MAPPING.items():
                        # comparar con normalización y también con el propio nombre del campo
                        if h_norm == self._normalize_text(field) or any(h_norm == self._normalize_text(a) for a in aliases):
                            canonical = field
                            break
                    column_mapping[h] = canonical or h
            else:
                # Usar mapeo automático si no se proporciona uno
                if column_mapping is None:
                    column_mapping = self._suggest_column_mapping(df.columns.tolist())
            
            # Invertir el mapeo para facilitar el procesamiento
            reverse_mapping = {v: k for k, v in column_mapping.items()}
            
            total_rows = len(df)
            imported_count = 0
            updated_count = 0
            failed_count = 0
            errors = []
            warnings = []
            
            # Procesar cada fila
            for index, row in df.iterrows():
                try:
                    # Mapear datos de la fila
                    equipment_data = self._map_row_data(row, reverse_mapping)
                    
                    # Validar datos requeridos
                    validation_result = self._validate_equipment_data(equipment_data, index + 2)
                    if validation_result['errors']:
                        errors.extend(validation_result['errors'])
                        failed_count += 1
                        continue
                    
                    if validation_result['warnings']:
                        warnings.extend(validation_result['warnings'])
                    
                    # Resolver IDs de usuario, departamento y posición
                    self._resolve_foreign_keys(equipment_data)
                    
                    # Crear o actualizar el equipo
                    existing = None
                    if equipment_data.get('numero_serie'):
                        existing = self.db.query(Equipment).filter(Equipment.numero_serie == equipment_data['numero_serie']).first()

                    if existing and update_mode:
                        self._update_equipment(existing, equipment_data)
                        updated_count += 1
                    elif existing and not update_mode:
                        errors.append({
                            'row': index + 2,
                            'field': 'numero_serie',
                            'error': f'El número de serie {equipment_data["numero_serie"]} ya existe'
                        })
                        failed_count += 1
                        continue
                    else:
                        self._create_equipment(equipment_data)
                        imported_count += 1
                    
                except Exception as e:
                    errors.append({
                        'row': index + 2,
                        'error': f"Error al procesar fila: {str(e)}"
                    })
                    failed_count += 1
            
            # Confirmar transacción
            self.db.commit()
            
            return ExcelImportResult(
                success=failed_count == 0,
                total_rows=total_rows,
                imported_count=imported_count,
                updated_count=updated_count,
                failed_count=failed_count,
                errors=errors,
                warnings=warnings
            )
            
        except Exception as e:
            self.db.rollback()
            raise ValueError(f"Error durante la importación: {str(e)}")

    def _validate_headers(self, headers: List[str], required_columns: Optional[List[str]] = None) -> Dict[str, List[str]]:
        """Valida encabezados contra el conjunto de campos válidos y requeridos."""
        # Campos válidos que el importador entiende (coinciden con los nombres de modelo)
        valid_fields = {
            'numero_serie', 'tipo', 'marca', 'modelo', 'usuario_nombre', 'departamento_nombre', 'position_nombre',
            'usuario', 'departamento', 'posicion',
            'fecha_compra', 'fecha_cambio_planeada', 'anio_compra', 'mes_compra', 'vida_util_meses',
            'estado', 'procesador', 'memoria_ram_gb', 'almacenamiento_marca', 'almacenamiento_tipo', 'almacenamiento_capacidad_gb',
            'almacenamiento2_marca', 'almacenamiento2_tipo', 'almacenamiento2_capacidad_gb',
            'software', 'notas',
            'factor_uso', 'factor_uso_nivel',
            # IDs directos
            'usuario_id', 'department_id', 'position_id'
        }
        headers_set = set([h.strip().lower() for h in headers])
        unknown = sorted([h for h in headers_set if h not in valid_fields])
        missing = []
        if required_columns:
            req = set([c.strip().lower() for c in required_columns])
            missing = sorted(list(req - headers_set))
        return {'unknown': unknown, 'missing': missing}
    
    def _map_row_data(self, row: pd.Series, reverse_mapping: Dict[str, str]) -> Dict[str, Any]:
        """Mapea los datos de una fila según el mapeo de columnas"""
        mapped_data = {}
        local_warnings: List[Dict[str, Any]] = []
        
        for excel_col, model_field in reverse_mapping.items():
            if excel_col in row.index and pd.notna(row[excel_col]):
                value = row[excel_col]
                
                # Procesar según el tipo de campo
                if model_field in ['fecha_compra', 'fecha_cambio_planeada']:
                    mapped_data[model_field] = self._parse_date(value)
                elif model_field in ['vida_util_meses', 'memoria_ram_gb', 'almacenamiento_capacidad_gb', 'almacenamiento2_capacidad_gb']:
                    mapped_data[model_field] = self._parse_integer(value)
                elif model_field in ['factor_uso']:
                    nivel = self._parse_factor_uso_nivel_only(value, local_warnings)
                    if nivel is not None:
                        mapped_data['factor_uso_nivel'] = nivel
                elif model_field in ['anio_compra', 'mes_compra']:
                    mapped_data[model_field] = self._parse_integer(value)
                elif model_field == 'software':
                    mapped_data[model_field] = self._parse_software(value)
                elif model_field in ['usuario_id', 'department_id', 'position_id']:
                    # Validar/parsing de UUID
                    try:
                        mapped_data[model_field] = UUID(str(value))
                    except Exception:
                        local_warnings.append({'field': model_field, 'warning': f'UUID inválido: {value!s}. Se omitirá este campo.'})
                else:
                    mapped_data[model_field] = str(value).strip()
        
        # Intentar inferir fecha_compra si no viene explícita
        if not mapped_data.get('fecha_compra'):
            # 1) a partir de anio_compra y mes_compra
            anio = mapped_data.get('anio_compra')
            mes = mapped_data.get('mes_compra') or 1
            if anio:
                try:
                    mapped_data['fecha_compra'] = date(int(anio), int(mes if 1 <= int(mes) <= 12 else 1), 1)
                    local_warnings.append({'field': 'fecha_compra', 'warning': 'fecha_compra inferida desde anio_compra/mes_compra'})
                except Exception:
                    pass

        # 2) a partir de fecha_cambio_planeada y vida_util_meses
        if not mapped_data.get('fecha_compra') and mapped_data.get('fecha_cambio_planeada') and mapped_data.get('vida_util_meses'):
            try:
                fc = mapped_data['fecha_cambio_planeada']
                meses = int(mapped_data['vida_util_meses'])
                mapped_data['fecha_compra'] = self._subtract_months(fc, meses)
                local_warnings.append({'field': 'fecha_compra', 'warning': 'fecha_compra inferida desde fecha_cambio_planeada - vida_util_meses'})
            except Exception:
                pass

        # Adjuntar advertencias locales para que el validador las agregue al resultado
        if local_warnings:
            mapped_data['_warnings'] = local_warnings

        return mapped_data
    
    def _parse_date(self, value: Any) -> Optional[date]:
        """Convierte un valor a fecha"""
        if pd.isna(value):
            return None
        
        if isinstance(value, datetime):
            return value.date()
        elif isinstance(value, date):
            return value
        
        # Intentar parsear string
        try:
            return pd.to_datetime(value).date()
        except:
            return None

    def _parse_float(self, value: Any) -> Optional[float]:
        """Convierte un valor a float"""
        if pd.isna(value):
            return None
        try:
            return float(str(value).replace(',', '.'))
        except:
            return None

    def _parse_factor_uso_nivel_only(self, value: Any, warnings: List[Dict[str, Any]]) -> Optional[str]:
        """Devuelve solo el nivel ('low'|'medium'|'high').
        - Si viene label LOW/MEDIUM/HIGH (o equivalentes), retorna ese nivel.
        - Si viene numérico 0.5/1.0/1.5, mapea a low/medium/high.
        - Otros numéricos: se ignoran y se advierte.
        """
        if pd.isna(value) or value is None:
            return None
        # Intentar como etiqueta
        sval = str(value).strip().strip('"').strip("'").lower()
        if sval in ['high', 'alto', 'alta']:
            return 'high'
        if sval in ['medium', 'mediano', 'medio']:
            return 'medium'
        if sval in ['low', 'bajo', 'baja']:
            return 'low'
        # Intentar numérico común
        try:
            f = float(sval.replace(',', '.'))
            if abs(f - 1.5) < 1e-6:
                return 'high'
            if abs(f - 1.0) < 1e-6:
                return 'medium'
            if abs(f - 0.5) < 1e-6:
                return 'low'
            warnings.append({'field': 'factor_uso', 'warning': f'Valor numérico {f} no mapeable a nivel; se omitirá.'})
        except:
            pass
        return None

    def _subtract_months(self, d: date, months: int) -> date:
        """Resta meses conservando fin de mes cuando aplica."""
        if not isinstance(d, (date, datetime)):
            return None
        if isinstance(d, datetime):
            d = d.date()
        year = d.year
        month = d.month - months
        # Normalizar año/mes
        while month <= 0:
            month += 12
            year -= 1
        day = min(d.day, [31, 29 if year % 4 == 0 and (year % 100 != 0 or year % 400 == 0) else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month-1])
        return date(year, month, day)
    
    def _parse_integer(self, value: Any) -> Optional[int]:
        """Convierte un valor a entero"""
        if pd.isna(value):
            return None
        
        try:
            return int(float(value))
        except:
            return None
    
    def _parse_software(self, value: Any) -> Optional[dict]:
        """Convierte software a JSON"""
        if pd.isna(value) or not value:
            return None
        
        software_str = str(value).strip()
        if not software_str:
            return None
        
        # Si parece JSON, intentar parsearlo
        if software_str.startswith('{') or software_str.startswith('['):
            try:
                return json.loads(software_str)
            except:
                pass
        
        # Convertir lista separada por comas a array
        software_list = [s.strip() for s in software_str.split(',') if s.strip()]
        return {"aplicaciones": software_list} if software_list else None
    
    def _validate_equipment_data(self, data: Dict[str, Any], row_number: int) -> Dict[str, List]:
        """Valida los datos de un equipo"""
        errors = []
        warnings = []
        
        # Propagar advertencias de inferencias realizadas en el mapeo
        if data.get('_warnings'):
            for w in data['_warnings']:
                warnings.append({'row': row_number, **w})
            del data['_warnings']

        # Validar campos requeridos
        if not data.get('numero_serie'):
            errors.append({
                'row': row_number,
                'field': 'numero_serie',
                'error': 'Número de serie es requerido'
            })
        
        # Verificar si el número de serie ya existe
        if data.get('numero_serie'):
            existing = self.db.query(Equipment).filter(
                Equipment.numero_serie == data['numero_serie']
            ).first()
            if existing:
                errors.append({
                    'row': row_number,
                    'field': 'numero_serie',
                    'error': f'El número de serie {data["numero_serie"]} ya existe'
                })
        
        # Validar tipo de equipo
        if data.get('tipo'):
            tipo_map = {
                'desktop': EquipmentType.pc,
                'pc': EquipmentType.pc,
                'laptop': EquipmentType.laptop,
                'otro': EquipmentType.otro,
                'desktop pc': EquipmentType.pc,
                'computadora': EquipmentType.pc,
                'portatil': EquipmentType.laptop,
                'server': EquipmentType.otro,
                'other': EquipmentType.otro,
                'mac': EquipmentType.mac
            }
            tipo_lower = data['tipo'].lower()
            if tipo_lower not in tipo_map:
                warnings.append({
                    'row': row_number,
                    'field': 'tipo',
                    'warning': f'Tipo "{data["tipo"]}" no reconocido, se usará "laptop" por defecto'
                })
                data['tipo'] = EquipmentType.laptop
            else:
                data['tipo'] = tipo_map[tipo_lower]
        
        # Validar estado
        if data.get('estado'):
            estado_map = {
                'activo': EquipmentState.activo,
                'en_mantenimiento': EquipmentState.en_mantenimiento,
                'obsoleto': EquipmentState.obsoleto,
                'retirado': EquipmentState.retirado,
                'disponible': EquipmentState.activo,
                'operativo': EquipmentState.activo,
                'mantenimiento': EquipmentState.en_mantenimiento,
                'baja': EquipmentState.retirado
            }
            estado_lower = data['estado'].lower()
            if estado_lower not in estado_map:
                warnings.append({
                    'row': row_number,
                    'field': 'estado',
                    'warning': f'Estado "{data["estado"]}" no reconocido, se usará "activo" por defecto'
                })
                data['estado'] = EquipmentState.activo
            else:
                data['estado'] = estado_map[estado_lower]
        
        return {'errors': errors, 'warnings': warnings}
    
    def _resolve_foreign_keys(self, data: Dict[str, Any]):
        """Resuelve nombres a IDs para relaciones foráneas"""
        # Resolver usuario
        if data.get('usuario_nombre'):
            user = self.db.query(User).filter(
                User.nombre.ilike(f"%{data['usuario_nombre']}%")
            ).first()
            if user:
                data['usuario_id'] = user.id
            del data['usuario_nombre']
        
        # Resolver departamento
        if data.get('departamento_nombre'):
            dept = self.db.query(Department).filter(
                Department.nombre.ilike(f"%{data['departamento_nombre']}%")
            ).first()
            if dept:
                data['department_id'] = dept.id
            del data['departamento_nombre']
        
        # Resolver posición
        if data.get('position_nombre'):
            pos = self.db.query(Position).filter(
                Position.nombre.ilike(f"%{data['position_nombre']}%")
            ).first()
            if pos:
                data['position_id'] = pos.id
            del data['position_nombre']
    
    def _create_equipment(self, data: Dict[str, Any]):
        """Crea un nuevo equipo en la base de datos"""
        # Filtrar campos que no pertenecen al modelo
        valid_fields = {
            'numero_serie', 'tipo', 'marca', 'modelo', 'usuario_id', 'department_id', 
            'position_id', 'fecha_compra', 'fecha_cambio_planeada', 'vida_util_meses',
            'estado', 'procesador', 'memoria_ram_gb', 'almacenamiento_marca',
            'almacenamiento_tipo', 'almacenamiento_capacidad_gb',
            'almacenamiento2_marca', 'almacenamiento2_tipo', 'almacenamiento2_capacidad_gb',
            'software', 'notas', 'factor_uso_nivel'
        }
        
        filtered_data = {k: v for k, v in data.items() if k in valid_fields and v is not None}
        
        equipment = Equipment(**filtered_data)
        self.db.add(equipment)
        self.db.flush()  # Para obtener el ID sin hacer commit

    def _update_equipment(self, equipment: Equipment, data: Dict[str, Any]):
        """Actualiza campos permitidos de un equipo existente"""
        # No permitimos cambiar numero_serie en update por seguridad
        updatable_fields = {
            'tipo', 'marca', 'modelo', 'usuario_id', 'department_id', 'position_id',
            'fecha_compra', 'fecha_cambio_planeada', 'vida_util_meses', 'estado',
            'procesador', 'memoria_ram_gb', 'almacenamiento_marca', 'almacenamiento_tipo',
            'almacenamiento_capacidad_gb', 'almacenamiento2_marca', 'almacenamiento2_tipo',
            'almacenamiento2_capacidad_gb', 'software', 'notas', 'factor_uso_nivel'
        }
        for k, v in data.items():
            if k in updatable_fields and v is not None:
                setattr(equipment, k, v)
        # Si viene vida_util_meses y no viene fecha_cambio_planeada, intentar recalcular
        if ('vida_util_meses' in data or 'fecha_compra' in data) and 'fecha_cambio_planeada' not in data:
            fc = data.get('fecha_compra', equipment.fecha_compra)
            vum = data.get('vida_util_meses', equipment.vida_util_meses)
            if isinstance(fc, date) and isinstance(vum, int) and vum >= 0:
                equipment.fecha_cambio_planeada = self._subtract_months(fc, -vum)  # sumar meses
