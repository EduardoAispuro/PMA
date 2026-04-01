from typing import List, Optional
from uuid import UUID
from sqlalchemy.orm import Session

from app.models.practicante import (
    Practicante as PracticanteModel,
    PracticanteDisponibilidad as PracticanteDisponibilidadModel,
)


def create_practicante(db: Session, *, nombre: str, prioridad, activo: bool = True) -> PracticanteModel:
    p = PracticanteModel(nombre=nombre, prioridad=prioridad, activo=activo)
    db.add(p)
    db.commit()
    db.refresh(p)
    return p


def list_practicantes(db: Session) -> List[PracticanteModel]:
    return db.query(PracticanteModel).order_by(PracticanteModel.created_at.desc()).all()


def update_practicante(db: Session, practicante_id: UUID, *, nombre: Optional[str] = None, prioridad=None, activo: Optional[bool] = None) -> Optional[PracticanteModel]:
    p = db.query(PracticanteModel).get(practicante_id)
    if not p:
        return None
    if nombre is not None:
        p.nombre = nombre
    if prioridad is not None:
        p.prioridad = prioridad
    if activo is not None:
        p.activo = activo
    db.commit()
    db.refresh(p)
    return p


def create_disponibilidad(db: Session, *, practicante_id: UUID, day_of_week: int, hora_inicio, hora_fin, disponible_en_vacaciones: bool = False, disponible_fin_de_semana: bool = False) -> PracticanteDisponibilidadModel:
    d = PracticanteDisponibilidadModel(
        practicante_id=practicante_id,
        day_of_week=day_of_week,
        hora_inicio=hora_inicio,
        hora_fin=hora_fin,
        disponible_en_vacaciones=disponible_en_vacaciones,
        disponible_fin_de_semana=disponible_fin_de_semana,
    )
    db.add(d)
    db.commit()
    db.refresh(d)
    return d


def list_disponibilidades(db: Session, practicante_id: UUID) -> List[PracticanteDisponibilidadModel]:
    return (
        db.query(PracticanteDisponibilidadModel)
        .filter(PracticanteDisponibilidadModel.practicante_id == practicante_id)
        .all()
    )
