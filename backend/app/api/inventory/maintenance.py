from datetime import datetime, timedelta, date
from typing import List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import and_

from app.db.session import get_db
from app.core.config import settings
from app.models.maintenance import (
    Maintenance as MaintenanceModel,
    MaintenanceType,
    MaintenanceState,
)
from app.models.equipment import Equipment as EquipmentModel
from app.models.practicante import (
    Practicante as PracticanteModel,
    PracticanteDisponibilidad as PracticanteDisponibilidadModel,
    PracticanteAsignacion as PracticanteAsignacionModel,
)
from app.services.maintenance_service import (
    get_week_range as svc_get_week_range,
    list_upcoming as svc_list_upcoming,
    schedule as svc_schedule,
    mark_complete as svc_mark_complete,
    compute_kpis as svc_compute_kpis,
    can_advance_week as svc_can_advance_week,
    compute_yearly_stats as svc_compute_yearly_stats,
)
from app.schemas.maintenance import (
    Maintenance as MaintenanceSchema,
    MaintenanceWithDetails as MaintenanceWithDetailsSchema,
    MaintenanceCreate,
    MaintenanceUpdate,
    MaintenanceKpis,
)
from app.schemas.practicante import (
    Practicante as PracticanteSchema,
    PracticanteCreate,
    PracticanteUpdate,
    PracticanteDisponibilidad as PracticanteDisponibilidadSchema,
    PracticanteDisponibilidadCreate,
)

router = APIRouter(prefix="/maintenance", tags=["Mantenimiento"])


def get_week_range(target: Optional[date] = None) -> tuple[datetime, datetime]:
    """Wrapper a service para mantener compatibilidad interna."""
    return svc_get_week_range(target)


@router.get("/upcoming", response_model=List[MaintenanceWithDetailsSchema])
def upcoming(
    db: Session = Depends(get_db),
    week: Optional[str] = Query(None, description="YYYY-Www, p.ej. 2025-W36"),
    tipo: Optional[MaintenanceType] = Query(None),
    limit: int = Query(50, ge=1, le=500),
    autogen: bool = Query(True, description="Generar automáticamente si no hay pool semanal"),
):
    # Calcular rango semanal
    if week:
        try:
            year_str, w = week.split("-W")
            year = int(year_str)
            week_num = int(w)
            # Primer día de la semana ISO: lunes
            d = date.fromisocalendar(year, week_num, 1)
            start, end = get_week_range(d)
        except Exception:
            raise HTTPException(status_code=400, detail="Formato de 'week' inválido. Use YYYY-Www")
    else:
        start, end = get_week_range()

    out = svc_list_upcoming(db, start, end, tipo, limit, autogen)
    return out


@router.post("/schedule", response_model=List[MaintenanceSchema])
def schedule(
    payload_count: int = Query(3, alias="count", ge=1, le=50),
    tipo: MaintenanceType = Query(MaintenanceType.operacional),
    db: Session = Depends(get_db),
):
    """Programa mantenimientos en la semana actual respetando horarios operativos.
    Genera slots en L-V (OP_HORARIO_LV), Sábado (OP_HORARIO_SAB) y Domingo si OP_HORARIO_DOM != 'off'.
    """
    start, end = get_week_range()
    created = svc_schedule(db, start, end, payload_count, tipo)
    return created


@router.post("/{maintenance_id}/complete", response_model=MaintenanceSchema)
def complete(maintenance_id: UUID, db: Session = Depends(get_db)):
    m = svc_mark_complete(db, maintenance_id)
    if not m:
        raise HTTPException(status_code=404, detail="Mantenimiento no encontrado")
    return m


@router.get("/kpis", response_model=MaintenanceKpis)
def kpis(db: Session = Depends(get_db), week: Optional[str] = Query(None)):
    if week:
        try:
            year_str, w = week.split("-W")
            year = int(year_str)
            week_num = int(w)
            d = date.fromisocalendar(year, week_num, 1)
            start, end = get_week_range(d)
        except Exception:
            raise HTTPException(status_code=400, detail="Formato de 'week' inválido. Use YYYY-Www")
    else:
        start, end = get_week_range()

    data = svc_compute_kpis(db, start, end)
    return {
        "week": f"{start.date().isocalendar().year}-W{start.date().isocalendar().week:02d}",
        **data,
    }


@router.get("/stats-yearly")
def stats_yearly(db: Session = Depends(get_db)):
    """Devuelve totales anuales: total de equipos, completados y restantes en el último año."""
    return svc_compute_yearly_stats(db)


@router.post("/advance-week")
def advance_week(db: Session = Depends(get_db), week: Optional[str] = Query(None)):
    """Permite avanzar de semana cuando se cumpla la meta. MVP: valida condición y devuelve resultado.
    En futuras iteraciones puede mover mantenimientos no realizados o generar automáticamente la nueva semana.
    """
    # Reutilizar lógica de kpis
    if week:
        try:
            year_str, w = week.split("-W")
            year = int(year_str)
            week_num = int(w)
            d = date.fromisocalendar(year, week_num, 1)
            start, end = get_week_range(d)
        except Exception:
            raise HTTPException(status_code=400, detail="Formato de 'week' inválido. Use YYYY-Www")
    else:
        start, end = get_week_range()

    if not svc_can_advance_week(db, start, end):
        raise HTTPException(status_code=400, detail="La meta semanal aún no se cumple")

    # Programar automáticamente el pool de la próxima semana si aún no existe.
    next_week_start = end
    next_week_end = end + timedelta(days=7)
    scheduled = False
    try:
        # Intentar crear 3 mantenimientos en_espera para la próxima semana (tipo "operacional" por defecto)
        created = svc_schedule(db, next_week_start, next_week_end, 3, MaintenanceType.operacional)
        scheduled = len(created) > 0
    except Exception:
        scheduled = False

    return {
        "status": "ok",
        "current_week": f"{start.date().isocalendar().year}-W{start.date().isocalendar().week:02d}",
        "next_week": f"{next_week_start.date().isocalendar().year}-W{next_week_start.date().isocalendar().week:02d}",
        "range": {"start": start.isoformat(), "end": end.isoformat()},
        "next_range": {"start": next_week_start.isoformat(), "end": next_week_end.isoformat()},
        "scheduled_next": scheduled,
    }


@router.post("/reset-equipments-last-maintenance")
def reset_equipments_last_maintenance(db: Session = Depends(get_db)):
    """Resetea ultimo_mantenimiento_at de todos los equipos a NULL.
    Útil para reiniciar los KPIs anuales cuando se limpian las tablas de mantenimiento.
    """
    updated = db.query(EquipmentModel).update({EquipmentModel.ultimo_mantenimiento_at: None})
    db.commit()
    return {"status": "ok", "updated": updated}


# Practicantes endpoints moved to app/api/inventory/practicantes.py


@router.post("/{maintenance_id}/assign-practicante")
def assign_practicante(maintenance_id: UUID, practicante_id: UUID, db: Session = Depends(get_db)):
    m = db.query(MaintenanceModel).get(maintenance_id)
    if not m:
        raise HTTPException(status_code=404, detail="Mantenimiento no encontrado")
    p = db.query(PracticanteModel).get(practicante_id)
    if not p:
        raise HTTPException(status_code=404, detail="Practicante no encontrado")
    a = PracticanteAsignacionModel(maintenance_id=maintenance_id, practicante_id=practicante_id)
    db.add(a)
    # Set maintenance to 'en_curso' now that it has an assignment
    m.estado = MaintenanceState.en_curso
    db.commit()
    return {"status": "ok"}
