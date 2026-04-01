from typing import List
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.practicante import (
    Practicante as PracticanteModel,
    PracticanteDisponibilidad as PracticanteDisponibilidadModel,
)
from app.schemas.practicante import (
    Practicante as PracticanteSchema,
    PracticanteCreate,
    PracticanteUpdate,
    PracticanteDisponibilidad as PracticanteDisponibilidadSchema,
    PracticanteDisponibilidadCreate,
    PracticanteDisponibilidadesReplace,
)

router = APIRouter(prefix="/practicantes", tags=["Practicantes"])  # rutas RESTful propias


@router.post("/", response_model=PracticanteSchema)
def create_practicante(payload: PracticanteCreate, db: Session = Depends(get_db)):
    p = PracticanteModel(**payload.model_dump())
    db.add(p)
    db.commit()
    db.refresh(p)
    return p


@router.get("/", response_model=List[PracticanteSchema])
def list_practicantes(db: Session = Depends(get_db)):
    return db.query(PracticanteModel).order_by(PracticanteModel.created_at.desc()).all()


@router.put("/{practicante_id}", response_model=PracticanteSchema)
def update_practicante(practicante_id: UUID, payload: PracticanteUpdate, db: Session = Depends(get_db)):
    p = db.query(PracticanteModel).get(practicante_id)
    if not p:
        raise HTTPException(status_code=404, detail="Practicante no encontrado")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(p, k, v)
    db.commit()
    db.refresh(p)
    return p


@router.post("/disponibilidades", response_model=PracticanteDisponibilidadSchema)
def create_disponibilidad(payload: PracticanteDisponibilidadCreate, db: Session = Depends(get_db)):
    d = PracticanteDisponibilidadModel(**payload.model_dump())
    db.add(d)
    db.commit()
    db.refresh(d)
    return d


@router.get("/{practicante_id}/disponibilidades", response_model=List[PracticanteDisponibilidadSchema])
def list_disponibilidades(practicante_id: UUID, db: Session = Depends(get_db)):
    return (
        db.query(PracticanteDisponibilidadModel)
        .filter(PracticanteDisponibilidadModel.practicante_id == practicante_id)
        .all()
    )


@router.put("/{practicante_id}/disponibilidades", response_model=List[PracticanteDisponibilidadSchema])
def replace_disponibilidades(practicante_id: UUID, payload: PracticanteDisponibilidadesReplace, db: Session = Depends(get_db)):
    # Ensure practicante exists
    p = db.query(PracticanteModel).get(practicante_id)
    if not p:
        raise HTTPException(status_code=404, detail="Practicante no encontrado")

    # Delete existing
    db.query(PracticanteDisponibilidadModel).filter(
        PracticanteDisponibilidadModel.practicante_id == practicante_id
    ).delete(synchronize_session=False)

    created: list[PracticanteDisponibilidadModel] = []
    for it in payload.items:
        d = PracticanteDisponibilidadModel(
            practicante_id=practicante_id,
            day_of_week=it.day_of_week,
            hora_inicio=it.hora_inicio,
            hora_fin=it.hora_fin,
            disponible_en_vacaciones=it.disponible_en_vacaciones,
            disponible_fin_de_semana=it.disponible_fin_de_semana,
        )
        db.add(d)
        created.append(d)

    db.commit()
    for d in created:
        db.refresh(d)
    return created
