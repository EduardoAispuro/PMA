from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
from uuid import UUID

from app.db.session import get_db
from app.models.department import Department as DepartmentModel, PriorityEnum
from app.schemas.department import Department as DepartmentSchema, DepartmentCreate, DepartmentUpdate

router = APIRouter(prefix="/departamentos", tags=["Departamentos"])


@router.get("/", response_model=List[DepartmentSchema])
def list_departments(db: Session = Depends(get_db), prioridad: PriorityEnum | None = None):
    q = db.query(DepartmentModel)
    if prioridad:
        q = q.filter(DepartmentModel.prioridad == prioridad)
    return q.order_by(DepartmentModel.created_at.desc()).all()


@router.get("/{dept_id}", response_model=DepartmentSchema)
def get_department(dept_id: UUID, db: Session = Depends(get_db)):
    d = db.query(DepartmentModel).get(dept_id)
    if not d:
        raise HTTPException(status_code=404, detail="Departamento no encontrado")
    return d


@router.post("/", response_model=DepartmentSchema, status_code=status.HTTP_201_CREATED)
def create_department(payload: DepartmentCreate, db: Session = Depends(get_db)):
    d = DepartmentModel(
        nombre=payload.nombre,
        prioridad=payload.prioridad or PriorityEnum.low,
        proxima_revision=payload.proxima_revision,
        descripcion=payload.descripcion,
    )
    db.add(d)
    db.commit()
    db.refresh(d)
    return d


@router.put("/{dept_id}", response_model=DepartmentSchema)
def update_department(dept_id: UUID, payload: DepartmentUpdate, db: Session = Depends(get_db)):
    d = db.query(DepartmentModel).get(dept_id)
    if not d:
        raise HTTPException(status_code=404, detail="Departamento no encontrado")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(d, field, value)
    db.commit()
    db.refresh(d)
    return d


@router.delete("/{dept_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_department(dept_id: UUID, db: Session = Depends(get_db)):
    d = db.query(DepartmentModel).get(dept_id)
    if not d:
        return
    db.delete(d)
    db.commit()


@router.patch("/{dept_id}/prioridad", response_model=DepartmentSchema)
def change_priority(dept_id: UUID, prioridad: PriorityEnum, db: Session = Depends(get_db)):
    d = db.query(DepartmentModel).get(dept_id)
    if not d:
        raise HTTPException(status_code=404, detail="Departamento no encontrado")
    d.prioridad = prioridad
    db.commit()
    db.refresh(d)
    return d
