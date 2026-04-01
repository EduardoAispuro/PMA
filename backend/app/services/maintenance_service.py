from datetime import datetime, timedelta, time, date
from typing import List, Optional, Tuple
from sqlalchemy.orm import Session
from sqlalchemy import and_, func

from app.core.config import settings
from app.models.equipment import Equipment as EquipmentModel
from app.models.maintenance import (
    Maintenance as MaintenanceModel,
    MaintenanceType,
    MaintenanceState,
)
from app.models.position import Position as PositionModel
from app.models.department import Department as DepartmentModel
from app.models.user import User as UserModel
from app.models.practicante import (
    PracticanteAsignacion as PracticanteAsignacionModel,
    Practicante as PracticanteModel,
)


def get_week_range(target: Optional[date] = None) -> Tuple[datetime, datetime]:
    if target is None:
        target = date.today()
    weekday = target.weekday()  # 0=lunes
    week_start_date = target - timedelta(days=weekday)
    week_start = datetime.combine(week_start_date, time(0, 0, 0))
    week_end = week_start + timedelta(days=7)
    return week_start, week_end


aSYNC_LIMIT_MAX = 500


def list_upcoming(db: Session, start: datetime, end: datetime, tipo: Optional[MaintenanceType], limit: int = 50, autogen: bool = True) -> List[dict]:
    limit = max(1, min(limit, aSYNC_LIMIT_MAX))
    # Subquery: latest practicante assignment per maintenance
    latest_asig_sq = (
        db.query(
            PracticanteAsignacionModel.maintenance_id.label("m_id"),
            func.max(PracticanteAsignacionModel.asignado_en).label("max_asig")
        )
        .group_by(PracticanteAsignacionModel.maintenance_id)
        .subquery()
    )

    q = (
        db.query(
            MaintenanceModel,
            EquipmentModel.numero_serie.label("equipo_numero_serie"),
            PositionModel.nombre.label("puesto_nombre"),
            UserModel.nombre.label("usuario_nombre"),
            DepartmentModel.nombre.label("department_nombre"),
            PracticanteModel.nombre.label("practicante_nombre"),
        )
        .join(EquipmentModel, MaintenanceModel.equipment_id == EquipmentModel.id)
        .outerjoin(PositionModel, EquipmentModel.position_id == PositionModel.id)
        .outerjoin(UserModel, EquipmentModel.usuario_id == UserModel.id)
        .outerjoin(DepartmentModel, EquipmentModel.department_id == DepartmentModel.id)
        # join latest assignment if any
        .outerjoin(latest_asig_sq, latest_asig_sq.c.m_id == MaintenanceModel.id)
        .outerjoin(
            PracticanteAsignacionModel,
            and_(
                PracticanteAsignacionModel.maintenance_id == MaintenanceModel.id,
                PracticanteAsignacionModel.asignado_en == latest_asig_sq.c.max_asig,
            ),
        )
        .outerjoin(PracticanteModel, PracticanteModel.id == PracticanteAsignacionModel.practicante_id)
        .filter(and_(MaintenanceModel.fecha_programada >= start, MaintenanceModel.fecha_programada < end))
    )
    if tipo:
        q = q.filter(MaintenanceModel.tipo == tipo)
    rows = q.order_by(MaintenanceModel.fecha_programada.asc()).limit(limit).all()
    if autogen:
        # Auto-generate weekly pool if none exists for requested range
        if not rows:
            try:
                created = schedule(db, start, end, 3, MaintenanceType.operacional)
                if created:
                    rows = q.order_by(MaintenanceModel.fecha_programada.asc()).limit(limit).all()
            except Exception:
                # In case scheduling fails, proceed with empty list
                pass
        # Top-up if we have fewer than 3 for the requested week
        try:
            if len(rows) < 3:
                added = schedule(db, start, end, 3 - len(rows), MaintenanceType.operacional)
                if added:
                    rows = q.order_by(MaintenanceModel.fecha_programada.asc()).limit(limit).all()
        except Exception:
            pass
    out: List[dict] = []
    for m, num_serie, puesto_nombre, usuario_nombre, department_nombre, practicante_nombre in rows:
        out.append({
            "id": m.id,
            "equipment_id": m.equipment_id,
            "tipo": m.tipo,
            "fecha_programada": m.fecha_programada,
            "fecha_realizada": m.fecha_realizada,
            "estado": m.estado,
            "periodo_id": m.periodo_id,
            "subperiodo_id": m.subperiodo_id,
            "prioridad_score_snapshot": m.prioridad_score_snapshot,
            "equipo_numero_serie": num_serie,
            "puesto_nombre": puesto_nombre,
            "usuario_nombre": usuario_nombre,
            "department_nombre": department_nombre,
            "practicante_nombre": practicante_nombre,
        })
    return out


def parse_range(r: str) -> Optional[tuple[time, time]]:
    try:
        if not r or r.lower() == "off":
            return None
        a, b = r.split("-")
        return time.fromisoformat(a), time.fromisoformat(b)
    except Exception:
        return None


def daily_slots(day_start: datetime, rng: tuple[time, time]) -> List[datetime]:
    t0 = datetime.combine(day_start.date(), rng[0])
    t1 = datetime.combine(day_start.date(), rng[1])
    if t1 <= t0:
        return []
    total = (t1 - t0).total_seconds()
    thirds = [0.1, 0.5, 0.8]
    out: List[datetime] = []
    for frac in thirds:
        dt = t0 + timedelta(seconds=int(total * frac))
        out.append(dt)
    return out


def schedule(db: Session, start: datetime, end: datetime, payload_count: int, tipo: MaintenanceType) -> List[MaintenanceModel]:
    """Create a weekly pool of maintenances without specific hour.

    - Picks up to `payload_count` equipments by priority/age (same ordering as before).
    - Sets `fecha_programada` to the week's start (00:00 Monday) to mark they belong to that week
      without enforcing a specific day/hour within the week.
    - Skips equipments that already have a programmed maintenance in the same week.
    """
    # Enforce weekly cap of 3 maintenances per week
    already_in_week = db.query(MaintenanceModel).filter(
        and_(
            MaintenanceModel.fecha_programada >= start,
            MaintenanceModel.fecha_programada < end,
        )
    ).count()
    cap_remaining = max(0, 3 - already_in_week)
    payload_count = max(0, min(payload_count, cap_remaining))
    if payload_count == 0:
        return []

    equipments_q = (
        db.query(EquipmentModel)
        .filter(EquipmentModel.position_id.isnot(None))
        .order_by(EquipmentModel.ultimo_mantenimiento_at.asc().nullsfirst(), EquipmentModel.fecha_compra.asc().nullslast())
    )
    already_prog = {
        m.equipment_id
        for m in db.query(MaintenanceModel).filter(
            and_(
                MaintenanceModel.fecha_programada >= start,
                MaintenanceModel.fecha_programada < end,
            )
        ).all()
    }

    created: List[MaintenanceModel] = []
    count = 0
    for e in equipments_q:
        if count >= payload_count:
            break
        if e.id in already_prog:
            continue
        when = start  # week pool marker (Monday 00:00)
        m = MaintenanceModel(
            equipment_id=e.id,
            tipo=tipo,
            fecha_programada=when,
            estado=MaintenanceState.en_espera,
        )
        db.add(m)
        created.append(m)
        count += 1

    db.commit()
    for m in created:
        db.refresh(m)
    return created


def mark_complete(db: Session, maintenance_id) -> MaintenanceModel:
    m = db.query(MaintenanceModel).get(maintenance_id)
    if not m:
        return None
    if m.estado == MaintenanceState.realizado:
        return m
    m.estado = MaintenanceState.realizado
    m.fecha_realizada = datetime.utcnow()
    e = db.query(EquipmentModel).get(m.equipment_id)
    if e:
        e.ultimo_mantenimiento_at = m.fecha_realizada
    db.commit()
    db.refresh(m)
    return m


def compute_kpis(db: Session, start: datetime, end: datetime) -> dict:
    meta = 3
    # Programados = en_espera + en_curso (pool semanal y asignados pendientes de completar)
    programados = (
        db.query(MaintenanceModel)
        .filter(
            and_(
                MaintenanceModel.fecha_programada >= start,
                MaintenanceModel.fecha_programada < end,
                MaintenanceModel.estado.in_([MaintenanceState.en_espera, MaintenanceState.en_curso]),
            )
        )
        .count()
    )
    realizados = (
        db.query(MaintenanceModel)
        .filter(
            and_(
                MaintenanceModel.fecha_programada >= start,
                MaintenanceModel.fecha_programada < end,
                MaintenanceModel.estado == MaintenanceState.realizado,
            )
        )
        .count()
    )
    # Pendientes de la semana anterior (en_espera o en_curso en rango [start-7d, start))
    prev_start = start - timedelta(days=7)
    prev_end = start
    pendientes_prev = (
        db.query(MaintenanceModel)
        .filter(
            and_(
                MaintenanceModel.fecha_programada >= prev_start,
                MaintenanceModel.fecha_programada < prev_end,
                MaintenanceModel.estado.in_([MaintenanceState.en_espera, MaintenanceState.en_curso]),
            )
        )
        .count()
    )
    restantes = max(meta - realizados, 0)
    return {
        "meta": meta,
        "programados": programados,
        "realizados": realizados,
        "restantes": restantes,
        "pendientes_semana_anterior": pendientes_prev,
    }


def can_advance_week(db: Session, start: datetime, end: datetime) -> bool:
    meta = 3
    realizados = (
        db.query(MaintenanceModel)
        .filter(
            and_(
                MaintenanceModel.fecha_programada >= start,
                MaintenanceModel.fecha_programada < end,
                MaintenanceModel.estado == MaintenanceState.realizado,
            )
        )
        .count()
    )
    return realizados >= meta


def compute_yearly_stats(db: Session) -> dict:
    """Compute totals for the last 365 days across all equipment.
    - total_equipos: total equipment rows
    - completados_ultimo_anio: equipments with ultimo_mantenimiento_at >= now-365d
    - restantes_ultimo_anio: total - completados_ultimo_anio
    """
    now = datetime.utcnow()
    since = now - timedelta(days=365)
    total = db.query(EquipmentModel).count()
    completed = (
        db.query(EquipmentModel)
        .filter(EquipmentModel.ultimo_mantenimiento_at.isnot(None))
        .filter(EquipmentModel.ultimo_mantenimiento_at >= since)
        .count()
    )
    remaining = max(total - completed, 0)
    return {
        "total_equipos": total,
        "completados_ultimo_anio": completed,
        "restantes_ultimo_anio": remaining,
        "since": since.isoformat(),
        "until": now.isoformat(),
    }
