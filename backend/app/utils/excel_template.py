import pandas as pd
from datetime import date, datetime
import os


def create_excel_template(file_path: str = "plantilla_equipos.xlsx"):
    """Crea una plantilla de Excel con ejemplos para importar equipos"""
    
    # Datos de ejemplo
    sample_data = [
        {
            'numero_serie': 'LAPTOP001',
            'tipo': 'laptop',
            'marca': 'Dell',
            'modelo': 'Latitude 5520',
            'fecha_compra': '2023-01-15',
            'fecha_cambio_planeada': '',
            'anio_compra': '',
            'mes_compra': '',
            'vida_util_meses': 36,
            'estado': 'activo',
            'procesador': 'Intel Core i5-11th Gen',
            'memoria_ram_gb': 16,
            'almacenamiento_marca': 'Samsung',
            'almacenamiento_tipo': 'SSD',
            'almacenamiento_capacidad_gb': 512,
            'software': 'Windows 11, Office 365, Chrome',
            'notas': 'Equipo asignado al departamento de IT',
            'usuario': 'Juan Pérez',
            'departamento': 'Tecnología',
            'posicion': 'Desarrollador Senior'
        },
        {
            'numero_serie': 'DESKTOP002',
            'tipo': 'desktop',
            'marca': 'HP',
            'modelo': 'EliteDesk 800',
            'fecha_compra': '2023-03-20',
            'fecha_cambio_planeada': '',
            'anio_compra': '',
            'mes_compra': '',
            'vida_util_meses': 48,
            'estado': 'activo',
            'procesador': 'Intel Core i7-12th Gen',
            'memoria_ram_gb': 32,
            'almacenamiento_marca': 'Western Digital',
            'almacenamiento_tipo': 'SSD',
            'almacenamiento_capacidad_gb': 1024,
            'software': 'Windows 11, AutoCAD, Photoshop',
            'notas': 'Equipo para diseño gráfico',
            'usuario': 'María González',
            'departamento': 'Diseño',
            'posicion': 'Diseñadora Gráfica'
        },
        {
            'numero_serie': 'LAPTOP003',
            'tipo': 'laptop',
            'marca': 'Lenovo',
            'modelo': 'ThinkPad X1',
            'fecha_compra': '2022-11-10',
            'fecha_cambio_planeada': '',
            'anio_compra': '',
            'mes_compra': '',
            'vida_util_meses': 36,
            'estado': 'en_mantenimiento',
            'procesador': 'Intel Core i7-11th Gen',
            'memoria_ram_gb': 16,
            'almacenamiento_marca': 'Samsung',
            'almacenamiento_tipo': 'NVMe',
            'almacenamiento_capacidad_gb': 512,
            'software': 'Windows 11, Office 365, Teams',
            'notas': 'En mantenimiento por problema de batería',
            'usuario': 'Carlos Rodríguez',
            'departamento': 'Ventas',
            'posicion': 'Gerente de Ventas'
        }
    ]
    
    # Crear DataFrame
    df = pd.DataFrame(sample_data)
    
    # Crear archivo Excel con múltiples hojas
    with pd.ExcelWriter(file_path, engine='openpyxl') as writer:
        # Hoja principal con datos de ejemplo
        df.to_excel(writer, sheet_name='Equipos', index=False)
        
        # Hoja de instrucciones
        instructions = pd.DataFrame({
            'Campo': [
                'numero_serie',
                'tipo',
                'marca',
                'modelo',
                'fecha_compra',
                'fecha_cambio_planeada',
                'anio_compra',
                'mes_compra',
                'vida_util_meses',
                'estado',
                'procesador',
                'memoria_ram_gb',
                'almacenamiento_marca',
                'almacenamiento_tipo',
                'almacenamiento_capacidad_gb',
                'software',
                'notas',
                'usuario',
                'departamento',
                'posicion'
            ],
            'Descripción': [
                'Número de serie único del equipo (REQUERIDO)',
                'Tipo de equipo: laptop, desktop, servidor, otro',
                'Marca del fabricante',
                'Modelo específico del equipo',
                'Fecha de compra (DD/MM/YYYY o YYYY-MM-DD). Si no la tienes, puedes usar anio_compra/mes_compra o fecha_cambio_planeada + vida_util_meses para inferirla.',
                'Fecha planeada de cambio/reemplazo (opcional). Se usa para inferir fecha_compra junto con vida_util_meses.',
                'Año de compra (opcional). Se usa para inferir fecha_compra si no está; por defecto mes=1 si mes_compra no se indica.',
                'Mes de compra (1-12, opcional). Se usa con anio_compra para inferir fecha_compra.',
                'Vida útil esperada en meses (opcional; se usa para cálculo y para inferir fecha_compra junto a fecha_cambio_planeada).',
                'Estado: activo, en_mantenimiento, obsoleto, retirado',
                'Especificación del procesador',
                'Memoria RAM en GB (solo números)',
                'Marca del almacenamiento',
                'Tipo de almacenamiento: HDD, SSD, NVMe',
                'Capacidad de almacenamiento en GB (solo números)',
                'Software instalado (separado por comas)',
                'Notas adicionales o comentarios',
                'Nombre del usuario asignado',
                'Nombre del departamento',
                'Nombre del puesto o posición'
            ],
            'Ejemplo': [
                'LAPTOP001',
                'laptop',
                'Dell',
                'Latitude 5520',
                '15/01/2023',
                '',
                '',
                '',
                '36',
                'activo',
                'Intel Core i5-11th Gen',
                '16',
                'Samsung',
                'SSD',
                '512',
                'Windows 11, Office 365, Chrome',
                'Equipo en buen estado',
                'Juan Pérez',
                'Tecnología',
                'Desarrollador Senior'
            ]
        })
        
        instructions.to_excel(writer, sheet_name='Instrucciones', index=False)
        
        # Hoja de valores válidos
        valid_values = pd.DataFrame({
            'Tipos de Equipo': ['laptop', 'desktop', 'servidor', 'otro', '', ''],
            'Estados': ['activo', 'en_mantenimiento', 'obsoleto', 'retirado', '', ''],
            'Tipos de Almacenamiento': ['HDD', 'SSD', 'NVMe', 'Híbrido', '', '']
        })
        
        valid_values.to_excel(writer, sheet_name='Valores Válidos', index=False)
    
    return file_path


def generate_template_endpoint():
    """Genera y retorna la plantilla de Excel como respuesta HTTP"""
    import tempfile
    from fastapi.responses import FileResponse
    
    # Crear archivo temporal
    temp_file = tempfile.NamedTemporaryFile(delete=False, suffix='.xlsx')
    template_path = create_excel_template(temp_file.name)
    
    return FileResponse(
        path=template_path,
        filename="plantilla_equipos.xlsx",
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )
