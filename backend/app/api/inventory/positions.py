from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from typing import List, Optional

from app.db.session import get_db
from app.models.position import Position as PositionModel
from app.models.equipment import Equipment as EquipmentModel
from app.models.department import Department as DepartmentModel
from app.schemas.position import Position, PositionCreate, PositionUpdate

router = APIRouter(prefix="/puestos", tags=["puestos"])


@router.get("/", response_model=List[Position])
def list_positions(department_id: Optional[str] = Query(None), db: Session = Depends(get_db)):
    q = db.query(PositionModel)
    if department_id:
        q = q.filter(PositionModel.department_id == department_id)
    return q.order_by(PositionModel.created_at.desc()).all()


@router.post("/", response_model=Position)
def create_position(payload: PositionCreate, db: Session = Depends(get_db)):
    # validar departamento
    dep = db.query(DepartmentModel).get(payload.department_id)
    if not dep:
        raise HTTPException(status_code=404, detail="Departamento no encontrado")
    # mapear nivel_uso string a enum del modelo (con default 'medium')
    nivel_val = payload.nivel_uso or 'medium'
    try:
        nivel_enum = PositionModel.UsageLevelEnum(nivel_val)
    except Exception:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="nivel_uso inválido. Use: low, medium o high")

    obj = PositionModel(
        nombre=payload.nombre,
        department_id=payload.department_id,
        nivel_uso=nivel_enum,
    )
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.put("/{position_id}", response_model=Position)
def update_position(position_id: str, payload: PositionUpdate, db: Session = Depends(get_db)):
    obj = db.query(PositionModel).get(position_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Puesto no encontrado")

    data = payload.model_dump(exclude_unset=True)
    nivel_enum_to_set = None
    if 'nombre' in data and data['nombre'] is not None:
        obj.nombre = data['nombre']
    if 'nivel_uso' in data and data['nivel_uso'] is not None:
        try:
            nivel_enum_to_set = PositionModel.UsageLevelEnum(data['nivel_uso'])
            obj.nivel_uso = nivel_enum_to_set
        except Exception:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="nivel_uso inválido. Use: low, medium o high")

    # Permitir mover el puesto entre departamentos
    if 'department_id' in data and data['department_id'] is not None:
        dep = db.query(DepartmentModel).get(data['department_id'])
        if not dep:
            raise HTTPException(status_code=404, detail="Departamento destino no encontrado")
        obj.department_id = data['department_id']

    # Si cambió el nivel_uso, propagar a todos los equipos asignados a este puesto
    if nivel_enum_to_set is not None:
        # UPDATE equipments SET factor_uso_nivel = nivel_enum_to_set WHERE position_id = position_id
        db.query(EquipmentModel).filter(EquipmentModel.position_id == position_id).update(
            {EquipmentModel.factor_uso_nivel: nivel_enum_to_set}, synchronize_session=False
        )

    db.commit()
    db.refresh(obj)
    return obj
