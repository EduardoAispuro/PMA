import { useEffect, useRef, useState } from 'react';
import { api } from '../../../../lib/api';
import EditIcon from '../../../../assets/Icons/edit1.svg';
import DeleteIcon from '../../../../assets/Icons/delete1.svg';
import AddIcon from '../../../../assets/Icons/add.png';
import DoneIcon from '../../../../assets/Icons/done2.png';
import ToolboxIcon from '../../../../assets/Icons/toolbox.png';
import ReassignIcon from '../../../../assets/Icons/reasing.png';
import { PromptModal } from '../../../../components/ui/PromptModal/PromptModal';
import styles from './ControlPage.module.css';

// Module-scope mutex to avoid double auto-scheduling across StrictMode remounts
let __schedulingMutex = false;

  // Helpers to format day ranges like L-V, J-D
  const dayLabel = (d: number) => ['D','L','M','Mi','J','V','S'][d];
  function compactDayRanges(days: number[]): string[] {
    if (!days.length) return [];
    const normalized = Array.from(new Set(days)).sort((a,b) => (a===0?7:a) - (b===0?7:b)).map(d=> d===0?7:d);
    const ranges: Array<[number,number]> = [];
    let start = normalized[0], prev = normalized[0];
    for (let i=1;i<normalized.length;i++){
      const curr = normalized[i];
      if (curr === prev+1) { prev = curr; continue; }
      ranges.push([start, prev]);
      start = prev = curr;
    }
    ranges.push([start, prev]);
    return ranges.map(([a,b])=>{
      const lab = (x:number)=> dayLabel(x===7?0:x);
      return a===b? lab(a) : `${lab(a)}-${lab(b)}`;
    });
  }

  const formatTime12 = (t: string) => {
    // accepts 'HH:MM' or 'HH:MM:SS'
    if (!t) return t;
    const [hh, mm] = t.split(':');
    let h = parseInt(hh, 10);
    const minutes = (mm ?? '00').padStart(2, '0');
    const isPM = h >= 12;
    const period = isPM ? 'p.m.' : 'a.m.';
    h = h % 12;
    if (h === 0) h = 12;
    return `${h}:${minutes} ${period}`;
  };
  

  // (moved below toMinutes)

  const toParts12 = (t: string): { h12: number; m: string; ampm: 'AM'|'PM' } => {
    // returns { h12: number 1..12, m: string '00'..'59', ampm: 'AM'|'PM' }
    if (!t) return { h12: 12, m: '00', ampm: 'AM' };
    const [hh, mm] = t.split(':');
    let h = parseInt(hh || '0', 10);
    const ampm: 'AM'|'PM' = h >= 12 ? 'PM' : 'AM';
    h = h % 12; if (h === 0) h = 12;
    const m = (mm ?? '00').padStart(2, '0');
    return { h12: h, m, ampm };
  };

  const fromParts12 = (h12: number, m: string, ampm: 'AM'|'PM') => {
    let h = h12 % 12;
    if (ampm === 'PM') h += 12;
    const hh = String(h).padStart(2, '0');
    const mm = (m ?? '00').padStart(2, '0');
    return `${hh}:${mm}`;
  };

  function summarizeDisponibilidad(disp: Array<{ day_of_week: number; hora_inicio: string; hora_fin: string }>) {
    if (!disp || !disp.length) return { daysText: '—', horario: '—' };
    // Agrupar por par horario para poder mostrar un par y sus días
    const groups = new Map<string, number[]>();
    for (const d of disp) {
      const key = `${d.hora_inicio}-${d.hora_fin}`;
      const arr = groups.get(key) || [];
      arr.push(d.day_of_week);
      groups.set(key, arr);
    }
    // Si todos comparten el mismo horario, mostrar un único resumen L-V 09:00–13:00
    if (groups.size === 1) {
      const [[key, days]] = Array.from(groups.entries());
      const [hi,hf] = key.split('-');
      const daysText = compactDayRanges(days).join(', ');
      return { daysText, horario: `${formatTime12(hi)} – ${formatTime12(hf)}` };
    }
    // Si hay varios horarios, mostrar primero y luego 'varios'
    const first = Array.from(groups.entries())[0];
    const [key, days] = first;
    const [hi,hf] = key.split('-');
    const daysText = compactDayRanges(days).join(', ') + ' (+ otros)';
    return { daysText, horario: `${formatTime12(hi)} – ${formatTime12(hf)}` };
  }

type Maint = {
  id: string;
  equipment_id: string;
  tipo: 'operacional' | 'laboratorio';
  fecha_programada: string;
  fecha_realizada?: string | null;
  estado: 'en_espera' | 'en_curso' | 'realizado' | 'cancelado';
  equipo_numero_serie?: string | null;
  puesto_nombre?: string | null;
  usuario_nombre?: string | null;
  department_nombre?: string | null;
  practicante_nombre?: string | null;
};

export default function ControlPage() {
  const [kpis, setKpis] = useState<any | null>(null);
  const [items, setItems] = useState<Maint[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [weekStart, setWeekStart] = useState<Date | null>(null); // agenda week start (may be next week when adelantando)
  const [advancing, setAdvancing] = useState(false);
  const [practicantes, setPracticantes] = useState<Array<{ id: string; nombre: string; prioridad?: string; activo?: boolean }> | null>(null);
  const [dispByPract, setDispByPract] = useState<Record<string, Array<{ day_of_week: number; hora_inicio: string; hora_fin: string }>>>({});
  const [yearStats, setYearStats] = useState<{ total_equipos: number; completados_ultimo_anio: number; restantes_ultimo_anio: number } | null>(null);
  const [adelantando, setAdelantando] = useState(false);
  const [pendingPrev, setPendingPrev] = useState<Maint[] | null>(null);
  // Modal state for creating a Practicante
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newNombre, setNewNombre] = useState('');
  const [newCuatrimestre, setNewCuatrimestre] = useState('1');
  const [days, setDays] = useState<Set<number>>(new Set()); // 1..7 ISO? backend expects 0..6 (0 domingo)
  const [horaInicio, setHoraInicio] = useState('09:00');
  const [horaFin, setHoraFin] = useState('13:00');
  const [editingPracticanteId, setEditingPracticanteId] = useState<string | null>(null);
  const [editAvail, setEditAvail] = useState<Record<number, { enabled: boolean; start: string; end: string }>>({});
  const [deleteModal, setDeleteModal] = useState<{ open: boolean; target: any | null }>({ open: false, target: null });
  const [pracView, setPracView] = useState<'todos' | 'disponibles'>('disponibles');
  // Placeholder for future assignment modal
  const [assignTarget, setAssignTarget] = useState<{ id: string; when: string | null } | null>(null);
  const [assigningId, setAssigningId] = useState<string | null>(null);
  // Guard to avoid double auto-scheduling in StrictMode or concurrent refreshes
  const schedulingRef = useRef(false);
  function openAssignPracticante(mId: string) {
    const m = items?.find((x:any) => x.id === mId);
    setAssignTarget(m ? { id: mId, when: m.fecha_programada || null } : { id: mId, when: null });
    // TODO: open modal to pick a practicante and assign
  }

  async function doAssign(practicanteId: string) {
    if (!assignTarget) return;
    try {
      setAssigningId(practicanteId);
      await api.maintenance.assignPracticante(assignTarget.id, practicanteId);
      await refresh();
      setAssignTarget(null);
    } catch (e: any) {
      setError(e?.message || 'No se pudo asignar el practicante');
    } finally {
      setAssigningId(null);
    }
  }

  // Presets for edit availability (L-V, S-D, Todos, Limpiar, Copiar horario)
  const presetWeekdays = () => setEditAvail(prev => {
    const base = { ...prev } as Record<number, { enabled: boolean; start: string; end: string }>;
    for (const d of [1,2,3,4,5]) base[d] = { ...(base[d] || { start: '09:00', end: '13:00' }), enabled: true };
    return base;
  });
  const presetWeekend = () => setEditAvail(prev => {
    const base = { ...prev } as Record<number, { enabled: boolean; start: string; end: string }>;
    for (const d of [6,0]) base[d] = { ...(base[d] || { start: '09:00', end: '13:00' }), enabled: true };
    return base;
  });
  const presetAll = () => setEditAvail(prev => {
    const base = { ...prev } as Record<number, { enabled: boolean; start: string; end: string }>;
    for (const d of [1,2,3,4,5,6,0]) base[d] = { ...(base[d] || { start: '09:00', end: '13:00' }), enabled: true };
    return base;
  });
  const clearAll = () => setEditAvail({});
  const copyFirstToAll = () => setEditAvail(prev => {
    const order = [1,2,3,4,5,6,0];
    const first = order.map(d => prev[d]).find(r => r && r.enabled);
    if (!first) return prev;
    const base: Record<number, { enabled: boolean; start: string; end: string }> = { ...prev };
    for (const d of order) {
      const row = base[d] || { enabled: false, start: first.start, end: first.end };
      if (row.enabled) base[d] = { ...row, start: first.start, end: first.end };
    }
    return base;
  });

  // Helpers for week math
  const toMonday = (dIn: Date) => {
    const d = new Date(dIn);
    const day = d.getDay(); // 0 Sun..6 Sat
    const diffToMonday = (day === 0 ? -6 : 1) - day;
    d.setDate(d.getDate() + diffToMonday);
    d.setHours(0, 0, 0, 0);
    return d;
  };
  const isoWeek = (d: Date) => {
    // ISO week string YYYY-Www from given date
    const tmp = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    // Thursday in current week decides the year
    const dayNum = tmp.getUTCDay() || 7;
    tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil((((tmp.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
    const yyyy = tmp.getUTCFullYear();
    const ww = String(weekNo).padStart(2, '0');
    return `${yyyy}-W${ww}`;
  };
  const nextWeek = (monday: Date) => {
    const d = new Date(monday);
    d.setDate(d.getDate() + 7);
    return d;
  };
  const weekRangeLabel = (monday: Date) => {
    const fmtDay = (d: Date) => d.toLocaleDateString('es-MX', { weekday: 'long', year: 'numeric', month: '2-digit', day: '2-digit' });
    const cap = (s: string) => s ? (s.charAt(0).toUpperCase() + s.slice(1)) : s;
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    return `De ${cap(fmtDay(monday))} a ${cap(fmtDay(sunday))}`;
  };

  // Build a list of consecutive Mondays starting at given date
  const buildWeeks = (startMonday: Date, count: number) => {
    const out: Date[] = [];
    let d = new Date(startMonday);
    for (let i = 0; i < count; i++) {
      out.push(new Date(d));
      d = nextWeek(d);
    }
    return out;
  };

  // Find earliest week with open items within a lookahead window (no autogeneration)
  async function findEarliestOpenWeek(baseMonday: Date, maxLookahead = 52): Promise<Date> {
    const weeks = buildWeeks(baseMonday, maxLookahead + 1); // include current + N
    const chunkSize = 6;
    for (let i = 0; i < weeks.length; i += chunkSize) {
      const slice = weeks.slice(i, i + chunkSize);
      const lists = await Promise.all(
        slice.map(w => api.maintenance.upcoming({ week: isoWeek(w), limit: 10, autogen: false }))
      );
      for (let j = 0; j < lists.length; j++) {
        const list = lists[j] || [];
        const hasOpen = list.some((m: any) => m && (m.estado === 'en_espera' || m.estado === 'en_curso'));
        if (hasOpen) {
          return weeks[i + j];
        }
      }
    }
    return baseMonday;
  }
  // Persistencia en localStorage eliminada por preferencia: se detecta estado desde servidor

  async function refresh(targetMonday?: Date | null) {
    try {
      setLoading(true);
      // Determinar lunes base de KPIs y agenda
      const currentMonday = toMonday(new Date());
      const agendaMonday = targetMonday ?? weekStart ?? currentMonday;
      // Cuando se adelanta trabajo, los KPIs deben resetearse a la semana mostrada (agenda)
      const kBaseMonday = agendaMonday;
      const kWeekIso = isoWeek(kBaseMonday);
      const aWeekIso = isoWeek(agendaMonday);
      const [k, ys, u, ps] = await Promise.all([
        api.maintenance.kpis(kWeekIso),
        api.maintenance.statsYearly(),
        api.maintenance.upcoming({ week: aWeekIso, limit: 50, autogen: false }),
        api.practicantes.list(),
      ]);
      setKpis(k);
      setYearStats(ys);
      let agendaItems = u;
      // Auto-programación controlada SOLO para semana actual cuando esté vacía y sin pendientes previos
      const isAgendaCurrentWeek = aWeekIso === isoWeek(currentMonday);
      // Importante: solo auto-programar si la semana actual está realmente vacía (sin realizados todavía)
      // Evita recrear pool en la semana actual después de haber cumplido la meta y avanzar
      if (isAgendaCurrentWeek && (!agendaItems || agendaItems.length === 0) && (k?.pendientes_semana_anterior ?? 0) === 0 && (k?.realizados ?? 0) === 0) {
        if (!schedulingRef.current && !__schedulingMutex) {
          schedulingRef.current = true;
          __schedulingMutex = true;
          try {
            // Re-verificar estado actual antes de programar para evitar condiciones de carrera
            const latest = await api.maintenance.upcoming({ week: aWeekIso, limit: 50, autogen: false });
            const existing = (latest || []).length;
            const remaining = Math.max(0, 3 - existing);
            if (remaining > 0) {
              await api.maintenance.schedule(remaining);
            }
            agendaItems = await api.maintenance.upcoming({ week: aWeekIso, limit: 50, autogen: false });
          } catch {
            // ignorar fallo de schedule; mostramos vacío
          } finally {
            schedulingRef.current = false;
            __schedulingMutex = false;
          }
        }
      }
      setItems(agendaItems);
      setPracticantes(ps || []);
      // cargar disponibilidades por practicante
      if (ps && ps.length) {
        const pairs = await Promise.all(
          ps.map(async (p: any) => {
            try {
              const d = await api.practicantes.disponibilidades.listByPracticante(p.id);
              return [p.id, d || []] as const;
            } catch {
              return [p.id, []] as const;
            }
          })
        );
        setDispByPract(Object.fromEntries(pairs));
      } else {
        setDispByPract({});
      }
      if (!weekStart) setWeekStart(agendaMonday);

      // Si hay pendientes de semana anterior según KPIs, obtenerlos para panel (relativo a la semana base de KPIs)
      try {
        if (k && typeof k.pendientes_semana_anterior === 'number' && k.pendientes_semana_anterior > 0) {
          const prevMonday = new Date(kBaseMonday);
          prevMonday.setDate(prevMonday.getDate() - 7);
          const prevWeekIso = isoWeek(prevMonday);
          const prevItems = await api.maintenance.upcoming({ week: prevWeekIso, limit: 50, autogen: false });
          const pend = (prevItems || []).filter((m: Maint) => m.estado === 'en_espera' || m.estado === 'en_curso');
          setPendingPrev(pend);
        } else {
          setPendingPrev([]);
        }
      } catch {
        // no bloquear UI si falla
      }
    } catch (e: any) {
      setError(e?.message || 'Error al cargar datos de mantenimiento');
    } finally {
      setLoading(false);
    }
  }

  function openCreatePracticante() {
    setNewNombre('');
    setNewCuatrimestre('1');
    setDays(new Set());
    setHoraInicio('09:00');
    setHoraFin('13:00');
    setShowCreateModal(true);
    setEditingPracticanteId(null);
  }

  async function openEditPracticante(p: any) {
    setNewNombre(p?.nombre || '');
    setNewCuatrimestre((p?.cuatrimestre as string) || '1');
    try {
      const disp = await api.practicantes.disponibilidades.listByPracticante(p.id);
      const ds = new Set<number>((disp || []).map((d: any) => d.day_of_week));
      setDays(ds);
      // construir editor por día
      const base: Record<number, { enabled: boolean; start: string; end: string }> = {
        1: { enabled: false, start: '09:00', end: '13:00' },
        2: { enabled: false, start: '09:00', end: '13:00' },
        3: { enabled: false, start: '09:00', end: '13:00' },
        4: { enabled: false, start: '09:00', end: '13:00' },
        5: { enabled: false, start: '09:00', end: '13:00' },
        6: { enabled: false, start: '09:00', end: '13:00' },
        0: { enabled: false, start: '09:00', end: '13:00' },
      };
      for (const d of disp || []) {
        base[d.day_of_week] = {
          enabled: true,
          start: (d.hora_inicio as string).slice(0,5),
          end: (d.hora_fin as string).slice(0,5),
        };
      }
      setEditAvail(base);
      if (disp && disp.length) {
        const allSame = disp.every((d: any) => d.hora_inicio === disp[0].hora_inicio && d.hora_fin === disp[0].hora_fin);
        setHoraInicio(allSame ? disp[0].hora_inicio : '09:00');
        setHoraFin(allSame ? disp[0].hora_fin : '13:00');
      } else {
        setHoraInicio('09:00');
        setHoraFin('13:00');
      }
    } catch {
      setDays(new Set());
      setHoraInicio('09:00');
      setHoraFin('13:00');
      setEditAvail({});
    }
    setEditingPracticanteId(p.id);
    setShowCreateModal(true);
  }

  async function deletePracticante(p: any) {
    setDeleteModal({ open: true, target: p });
  }

  const handleConfirmDelete = async (value: string) => {
    const target = deleteModal.target;
    if (!target) { setDeleteModal({ open: false, target: null }); return; }
    // Require typing the exact name
    if (value !== String(target.nombre)) {
      setError('El texto no coincide con el nombre del practicante. Intenta de nuevo.');
      return;
    }
    try {
      await api.practicantes.update(target.id, { activo: false });
      setDeleteModal({ open: false, target: null });
      await refresh();
    } catch (e: any) {
      setError(e?.message || 'No se pudo eliminar el practicante');
    }
  };

  const handleCancelDelete = () => setDeleteModal({ open: false, target: null });

  // Helpers: availability now
  const toMinutes = (t: string) => {
    if (!t) return -1;
    const [hh, mm] = t.split(':');
    const h = parseInt(hh || '0', 10);
    const m = parseInt((mm || '0').slice(0,2), 10);
    return h * 60 + m;
  };
  const isDisponibleAhora = (pId: string) => {
    const slots = dispByPract[pId] || [];
    if (!slots.length) return false;
    const now = new Date();
    const dow = now.getDay(); // 0=Dom..6=Sab
    const mins = now.getHours() * 60 + now.getMinutes();
    return slots.some((s: any) => {
      const day = s.day_of_week; // backend 0..6 Sunday..Saturday
      if (day !== dow) return false;
      const start = toMinutes(String(s.hora_inicio));
      const end = toMinutes(String(s.hora_fin));
      if (start < 0 || end < 0) return false;
      // include start, exclude end to avoid overlap
      return mins >= start && mins < end;
    });
  };

  async function submitCreatePracticante(e?: React.FormEvent) {
    e?.preventDefault();
    try {
      const nombre = newNombre.trim();
      if (!nombre) {
        setError('El nombre es obligatorio');
        return;
      }
      let practicanteId: string | undefined;
      if (editingPracticanteId) {
        await api.practicantes.update(editingPracticanteId, { nombre, cuatrimestre: newCuatrimestre });
        practicanteId = editingPracticanteId;
      } else {
        const created = await api.practicantes.create({ nombre, cuatrimestre: newCuatrimestre });
        practicanteId = created?.id;
      }
      if (!editingPracticanteId) {
        // Crear disponibilidades simples (mismo horario para todos los días seleccionados)
        const selectedDays = Array.from(days);
        const validRange = horaInicio && horaFin && horaFin > horaInicio;
        if (practicanteId && selectedDays.length > 0 && validRange) {
          await Promise.all(
            selectedDays.map((d) =>
              api.practicantes.disponibilidades.create({
                practicante_id: practicanteId!,
                day_of_week: d, // 0=domingo..6=sábado
                hora_inicio: horaInicio,
                hora_fin: horaFin,
                disponible_en_vacaciones: false,
                disponible_fin_de_semana: d === 0 || d === 6,
              })
            )
          );
        }
      } else if (editingPracticanteId) {
        // Reemplazar disponibilidades con control por día
        const items: Array<{ day_of_week: number; hora_inicio: string; hora_fin: string; disponible_en_vacaciones?: boolean; disponible_fin_de_semana?: boolean }> = [];
        const src = editAvail && Object.keys(editAvail).length ? editAvail : {} as Record<number, { enabled: boolean; start: string; end: string }>;
        for (const d of [1,2,3,4,5,6,0]) {
          const row = (src as any)[d];
          if (row && row.enabled && row.start && row.end && row.end > row.start) {
            items.push({
              day_of_week: d,
              hora_inicio: row.start,
              hora_fin: row.end,
              disponible_en_vacaciones: false,
              disponible_fin_de_semana: d === 0 || d === 6,
            });
          }
        }
        await api.practicantes.disponibilidades.replace(editingPracticanteId, items);
      }
      setShowCreateModal(false);
      setEditingPracticanteId(null);
      await refresh();
    } catch (e: any) {
      setError(e?.message || 'No se pudo crear el practicante');
    }
  }

  function closeCreatePracticante() {
    setShowCreateModal(false);
  }

  useEffect(() => {
    // Elegir semana a mostrar según servidor, sin autogeneración; buscar hasta 52 semanas adelante
    (async () => {
      const currentMon = toMonday(new Date());
      try {
        const baseMonday = await findEarliestOpenWeek(currentMon, 52);
        setWeekStart(baseMonday);
        setAdelantando(baseMonday.getTime() !== currentMon.getTime());
        await refresh(baseMonday);
      } catch {
        // Fallback a semana actual
        setWeekStart(currentMon);
        setAdelantando(false);
        await refresh(currentMon);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // schedule() and related UI were removed per request

  async function complete(id: string) {
    try {
      await api.maintenance.complete(id);
      await refresh();
    } catch (e: any) {
      setError(e?.message || 'Error al completar mantenimiento');
    }
  }

  const allThreeCompleted = (() => {
    if (!items) return false;
    if (items.length !== 3) return false;
    return items.every(i => i.estado === 'realizado');
  })();

  async function advanceWeek() {
    if (!weekStart) return;
    try {
      setAdvancing(true);
      const weekIso = isoWeek(weekStart);
      await api.maintenance.advanceWeek(weekIso);
      const next = nextWeek(weekStart);
      setWeekStart(next);
      setAdelantando(true);
      await refresh(next);
    } catch (e: any) {
      setError(e?.message || 'No se pudo avanzar de semana');
    } finally {
      setAdvancing(false);
    }
  }

  if (loading) return <div style={{ padding: '1rem' }}>Cargando…</div>;

  return (
    <div className={styles.section}>

      {error && <div style={{ color: 'crimson' }}>{error}</div>}

      {/* KPIs (Dashboard-style summary cards) */}
      {/* Sección: Estado Anual */}
      <div className={styles.kpisSection}>
        <div className={styles.kpisTitle}>Estado Anual</div>
        <div className={styles.kpisGrid}>
          {/* Total de equipos (último año) */}
          <div className={styles.summaryCard}>
          <div className={styles.summaryCardRow}>
            <div className={styles.summaryAccent} />
            <div className={styles.summaryIconPill} aria-hidden>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                <path d="M4 5c-1.103 0-2 .897-2 2v7c0 1.103.897 2 2 2h6v1H8a1 1 0 100 2h8a1 1 0 100-2h-2v-1h6c1.103 0 2-.897 2-2V7c0-1.103-.897-2-2-2H4zm16 9H4V7h16v7z"/>
              </svg>
            </div>
            <div className={styles.summaryContent}>
              <div className={styles.summaryCount}>{yearStats?.total_equipos ?? '—'}</div>
              <div className={styles.summaryLabel}>Total de equipos</div>
            </div>
          </div>
        </div>

        {/* Mantenimientos Completados (último año) */}
          <div className={styles.summaryCard}>
          <div className={styles.summaryCardRow}>
            <div className={styles.summaryAccentGreen} />
            <div className={styles.summaryIconPillGreen} aria-hidden>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                <path d="M12 2C6.486 2 2 6.486 2 12s4.486 10 10 10 10-4.486 10-10S17.514 2 12 2zm-1.293 14.293l-4-4 1.414-1.414L10.707 13.586l5.586-5.586 1.414 1.414-7 7z"/>
              </svg>
            </div>
            <div className={styles.summaryContent}>
              <div className={styles.summaryCount}>{yearStats?.completados_ultimo_anio ?? '—'}</div>
              <div className={styles.summaryLabel}>Mantenimientos Completados</div>
              {!!yearStats && (
                <>
                  <div className={styles.summarySub}>
                    {Math.round((yearStats.completados_ultimo_anio / Math.max(1, yearStats.total_equipos)) * 100)}% ({yearStats.completados_ultimo_anio}/{yearStats.total_equipos})
                  </div>
                  <div className={styles.progress}>
                    <div className={styles.progressTrack}>
                      <div className={styles.progressFill} style={{ width: `${(yearStats.completados_ultimo_anio / Math.max(1, yearStats.total_equipos)) * 100}%` }} />
                    </div>
                  </div>
                </>
              )}
      {/* Modal: Confirmar eliminación de practicante */}
      <PromptModal
        open={deleteModal.open}
        title="Eliminar practicante"
        description={deleteModal.target ? `Para confirmar, escribe el nombre exacto: ${deleteModal.target.nombre}` : 'Para confirmar, escribe el nombre exacto'}
        placeholder={deleteModal.target ? deleteModal.target.nombre : 'Nombre del practicante'}
        confirmLabel="Eliminar"
        cancelLabel="Cancelar"
        onConfirm={handleConfirmDelete}
        onCancel={handleCancelDelete}
      />
      {/* Modal: Asignar practicante */}
      {assignTarget && (
        <div className={styles.modalOverlay} onClick={() => setAssignTarget(null)}>
          <div className={styles.assignModal} onClick={(e) => e.stopPropagation()}>
            <div className={styles.assignHeader}>
              <div className={styles.assignTitle}>Asignar practicante</div>
            </div>
            <div className={styles.assignBody}>
              <div className={styles.helpText}>
                Selecciona un practicante. La disponibilidad horaria se muestra solo como referencia.
              </div>
              {(() => {
                const list = (practicantes || [])
                  .filter(p => p.activo !== false)
                  .map(p => {
                    const disponibleAhora = isDisponibleAhora(p.id);
                    return { p, disponibleAhora };
                  })
                  .sort((a, b) => Number(b.disponibleAhora) - Number(a.disponibleAhora) || a.p.nombre.localeCompare(b.p.nombre));
                if (!list.length) {
                  return <div className={styles.empty}>No hay practicantes registrados.</div>;
                }
                return (
                  <div className={styles.assignList} role="listbox" aria-label="Practicantes para asignar">
                    {list.map(({ p, disponibleAhora }) => (
                      <button
                        key={p.id}
                        role="option"
                        className={`${styles.assignItem} ${disponibleAhora ? styles.assignItemOk : styles.assignItemMuted}`}
                        disabled={assigningId === p.id}
                        aria-busy={assigningId === p.id}
                        onClick={() => doAssign(p.id)}
                        title={disponibleAhora ? 'Disponible ahora' : 'Fuera de horario ahora'}
                      >
                        <div className={styles.assignRow}>
                          <div className={styles.assignItemMain}>{p.nombre}</div>
                          <span className={`${styles.assignBadge} ${disponibleAhora ? styles.assignOk : styles.assignNo}`}>
                            {disponibleAhora ? 'Disponible ahora' : 'No disponible ahora'}
                          </span>
                        </div>
                        {(p as any).cuatrimestre ? (
                          <div className={styles.assignItemSub}>{`Cuatrimestre ${ (p as any).cuatrimestre }`}</div>
                        ) : null}
                      </button>
                    ))}
                  </div>
                );
              })()}
            </div>
            <div className={styles.assignActions}>
              <button type="button" className={`${styles.btn} ${styles.btnGhost}`} onClick={() => setAssignTarget(null)}>Cancelar</button>
              <button type="button" className={`${styles.btn} ${styles.btnSoft}`} onClick={() => setAssignTarget(null)}>Cerrar</button>
            </div>
          </div>
        </div>
      )}
            </div>
          </div>
        </div>

        {/* Mantenimientos Restantes (último año) */}
          <div className={styles.summaryCard}>
          <div className={styles.summaryCardRow}>
            <div className={styles.summaryAccentOrange} />
            <div className={styles.summaryIconPillOrange} aria-hidden>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                <path d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2zm1 11h-4V7h2v4h2v2z"/>
              </svg>
            </div>
            <div className={styles.summaryContent}>
              <div className={styles.summaryCount}>{yearStats?.restantes_ultimo_anio ?? '—'}</div>
              <div className={styles.summaryLabel}>Mantenimientos Restantes</div>
              {!!yearStats && (
                <>
                  <div className={styles.summarySub}>
                    {Math.round((yearStats.restantes_ultimo_anio / Math.max(1, yearStats.total_equipos)) * 100)}% ({yearStats.restantes_ultimo_anio}/{yearStats.total_equipos})
                  </div>
                  <div className={styles.progress}>
                    <div className={styles.progressTrack}>
                      <div className={`${styles.progressFill} ${styles.progressFillOrange}`} style={{ width: `${(yearStats.restantes_ultimo_anio / Math.max(1, yearStats.total_equipos)) * 100}%` }} />
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
        </div>
      </div>

      {/* Sección: Semana Actual */}
      <div className={styles.kpisSection}>
        <div className={styles.kpisTitle}>Semana Actual</div>
        {weekStart && (
          <div className={styles.kpisSubtitle}>
            <span>{weekRangeLabel(weekStart)}</span>
            <span className={styles.weekChip}>Sem {isoWeek(weekStart).split('-W')[1]}</span>
            <span
              className={`${styles.statusChip} ${(() => {
                const isCurr = (() => {
                  const nowMon = toMonday(new Date());
                  return isoWeek(weekStart) === isoWeek(nowMon);
                })();
                if (!isCurr) return styles.statusOk; // semanas adelantadas se consideran dentro de meta
                const meets = !!kpis && (kpis.realizados >= Math.max(1, kpis.meta ?? 3));
                return meets ? styles.statusOk : styles.statusWarn;
              })()}`}
            >
              {(() => {
                const isCurr = (() => {
                  const nowMon = toMonday(new Date());
                  return isoWeek(weekStart) === isoWeek(nowMon);
                })();
                if (!isCurr) return 'Dentro de Meta';
                const meets = !!kpis && (kpis.realizados >= Math.max(1, kpis.meta ?? 3));
                return meets ? 'Dentro de Meta' : 'Fuera de Meta';
              })()}
            </span>
          </div>
        )}
        {/* Banners de estado */}
        {adelantando && weekStart && (
          <div className={`${styles.banner} ${styles.bannerInfo}`}>
            <div className={styles.bannerTitle}>Adelantando trabajo</div>
            <div className={styles.bannerSub}>Mostrando pool de la semana {isoWeek(weekStart)}.</div>
          </div>
        )}
        {!!(kpis && kpis.pendientes_semana_anterior > 0) && (
          <div className={`${styles.banner} ${styles.bannerWarn}`}>
            <div className={styles.bannerTitle}>Retrasados</div>
            <div className={styles.bannerSub}>Quedan {kpis.pendientes_semana_anterior} pendientes de la semana anterior. Completar antes de avanzar.</div>
          </div>
        )}
        {/* Week navigation controls removed by requirement */}
        <div className={styles.kpisGrid}>
        {/* Meta */}
        <div className={styles.summaryCard}>
          <div className={styles.summaryCardRow}>
            <div className={
              (() => {
                const pct = kpis ? (kpis.realizados / Math.max(1, kpis.meta)) : 0;
                return pct < 0.33 ? styles.summaryAccentRed : (pct < 0.66 ? styles.summaryAccentOrange : styles.summaryAccentGreen);
              })()
            } />
            <div className={
              (() => {
                const pct = kpis ? (kpis.realizados / Math.max(1, kpis.meta)) : 0;
                return pct < 0.33 ? styles.summaryIconPillRed : (pct < 0.66 ? styles.summaryIconPillOrange : styles.summaryIconPillGreen);
              })()
            } aria-hidden>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                <path d="M4 5c-1.103 0-2 .897-2 2v7c0 1.103.897 2 2 2h6v1H8a1 1 0 100 2h8a1 1 0 100-2h-2v-1h6c1.103 0 2-.897 2-2V7c0-1.103-.897-2-2-2H4zm16 9H4V7h16v7z"/>
              </svg>
            </div>
            <div className={styles.summaryContent}>
              <div className={styles.summaryCount}>{kpis?.meta ?? '—'}</div>
              <div className={styles.summaryLabel}>Meta</div>
              {!!kpis && (
                <>
                  <div className={styles.summarySub}>
                    Avance semanal: {Math.round((kpis.realizados / Math.max(1, kpis.meta)) * 100)}% ({kpis.realizados}/{kpis.meta})
                  </div>
                  <div className={styles.progress}>
                    <div className={styles.progressTrack}>
                      <div className={styles.progressFill} style={{ width: `${(kpis.realizados / Math.max(1, kpis.meta)) * 100}%` }} />
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Realizados */}
        <div className={styles.summaryCard}>
          <div className={styles.summaryCardRow}>
            <div className={styles.summaryAccentGreen} />
            <div className={styles.summaryIconPillGreen} aria-hidden>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                <path d="M12 2C6.486 2 2 6.486 2 12s4.486 10 10 10 10-4.486 10-10S17.514 2 12 2zm-1.293 14.293l-4-4 1.414-1.414L10.707 13.586l5.586-5.586 1.414 1.414-7 7z"/>
              </svg>
            </div>
            <div className={styles.summaryContent}>
              <div className={styles.summaryCount}>{kpis?.realizados ?? '—'}</div>
              <div className={styles.summaryLabel}>Realizados</div>
              {!!kpis && (
                <>
                  <div className={styles.summarySub}>
                    {Math.round((kpis.realizados / Math.max(1, kpis.meta)) * 100)}% de la meta ({kpis.realizados}/{kpis.meta})
                  </div>
                  <div className={styles.progress}>
                    <div className={styles.progressTrack}>
                      <div className={styles.progressFill} style={{ width: `${(kpis.realizados / Math.max(1, kpis.meta)) * 100}%` }} />
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Restantes */}
        <div className={styles.summaryCard}>
          <div className={styles.summaryCardRow}>
            <div className={styles.summaryAccentOrange} />
            <div className={styles.summaryIconPillOrange} aria-hidden>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                <path d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2zm1 11h-4V7h2v4h2v2z"/>
              </svg>
            </div>
            <div className={styles.summaryContent}>
              <div className={styles.summaryCount}>{kpis?.restantes ?? '—'}</div>
              <div className={styles.summaryLabel}>Restantes</div>
              {!!kpis && (
                <>
                  <div className={styles.summarySub}>
                    {Math.round((kpis.restantes / Math.max(1, kpis.meta)) * 100)}% de la meta ({kpis.restantes}/{kpis.meta})
                  </div>
                  <div className={styles.progress}>
                    <div className={styles.progressTrack}>
                      <div className={`${styles.progressFill} ${styles.progressFillOrange}`} style={{ width: `${(kpis.restantes / Math.max(1, kpis.meta)) * 100}%` }} />
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
        </div>
      </div>

      {/* Agenda/Lista semanal */}
      <div className={styles.contentGrid}>
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <div className={styles.cardTitle}>{pendingPrev && pendingPrev.length > 0 ? 'Pendientes de la semana anterior' : 'Agenda de la semana'}</div>
            <div>
              {(!pendingPrev || pendingPrev.length === 0) && allThreeCompleted && (
                <button className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSmall}`} disabled={advancing} onClick={advanceWeek}>
                  Avanzar con Mantenimientos
                </button>
              )}
            </div>
          </div>
          {pendingPrev && pendingPrev.length > 0 ? (
            <ul className={styles.pendingList}>
              {pendingPrev.map((m) => {
                const badgeClass = (
                  m.estado === 'realizado' ? styles.badgeRealizado :
                  m.estado === 'cancelado' ? styles.badgeCancelado :
                  m.estado === 'en_curso' ? styles.badgeEnCurso :
                  styles.badgeProgramado
                );
                const estadoLabel = (
                  m.estado === 'realizado' ? 'Realizado' :
                  m.estado === 'cancelado' ? 'Cancelado' :
                  m.estado === 'en_curso' ? 'En curso' :
                  'En espera'
                );
                return (
                  <li key={`prev-${m.id}`} className={styles.pendingItem}>
                    <div>
                      <span className={`${styles.badge} ${badgeClass}`}>{estadoLabel}</span>
                      <span className={`${styles.typeChip} ${m.tipo === 'laboratorio' ? styles.typeLaboratorio : styles.typeOperacional}`}>{m.tipo === 'laboratorio' ? 'Equipo de Laboratorio' : 'Equipo Operacional'}</span>
                      {m.practicante_nombre && (
                        <span className={styles.assigneeChip}>Asignado: {m.practicante_nombre}</span>
                      )}
                      <div className={styles.meta}>
                        Puesto: {m.puesto_nombre || '-'} • Persona: {m.usuario_nombre || '-'} • Serie: {m.equipo_numero_serie || '-'}
                      </div>
                    </div>
                    <div className={styles.actions}>
                      {!m.practicante_nombre && m.estado !== 'en_curso' && (
                        <button className={`${styles.iconBtn} ${styles.agendaAssignBtn}`} onClick={() => openAssignPracticante(m.id)} aria-label="Asignar practicante" title="Asignar practicante">
                          <img src={ToolboxIcon} alt="Asignar practicante" />
                        </button>
                      )}
                      {(m.practicante_nombre || m.estado === 'en_curso') && (
                        <button className={`${styles.iconBtn} ${styles.iconBtnGhost} ${styles.reassignBtn}`} onClick={() => openAssignPracticante(m.id)} aria-label="Reasignar practicante" title="Reasignar practicante">
                          <img src={ReassignIcon} alt="Reasignar practicante" />
                        </button>
                      )}
                      {m.estado === 'en_curso' && (
                        <button className={`${styles.iconBtn} ${styles.iconBtnGhost} ${styles.agendaDoneBtn}`} onClick={() => complete(m.id)} aria-label="Marcar realizado" title="Marcar realizado">
                          <img className={styles.agendaDoneIcon} src={DoneIcon} alt="Marcar realizado" />
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (!items || items.length === 0) ? (
            <div className={styles.empty}>No hay mantenimientos programados.</div>
          ) : (
            (() => {
            const byDay = new Map<string, Maint[]>();
            const toKey = (d: Date) => {
              const y = d.getFullYear();
              const m = String(d.getMonth() + 1).padStart(2, '0');
              const dd = String(d.getDate()).padStart(2, '0');
              return `${y}-${m}-${dd}`;
            };
            const sorted = [...(items || [])].sort((a, b) => new Date(a.fecha_programada).getTime() - new Date(b.fecha_programada).getTime());
            for (const it of sorted) {
              const d = new Date(it.fecha_programada);
              const key = toKey(d);
              if (!byDay.has(key)) byDay.set(key, []);
              byDay.get(key)!.push(it);
            }
            const dayEntries = Array.from(byDay.entries());
            const weekTitle = weekStart ? weekRangeLabel(weekStart) : null;
            const isPoolSemanal = (() => {
              if (!weekStart) return false;
              if (sorted.length === 0) return false;
              // same date for all items
              if (dayEntries.length !== 1) return false;
              // and equals Monday of that week
              const mondayKey = toKey(weekStart);
              if (dayEntries[0][0] !== mondayKey) return false;
              // optional: hour check equals 00:00
              return sorted.every(m => {
                const d = new Date(m.fecha_programada);
                return d.getHours() === 0 && d.getMinutes() === 0;
              });
            })();
            return (
              <div>
                {weekTitle && (
                  <div className={styles.weekHeader}>
                    <div className={styles.weekTitle}>{weekTitle}</div>
                    <div className={styles.dayCount}>{sorted.length} {sorted.length === 1 ? 'mantenimiento' : 'mantenimientos'}</div>
                  </div>
                )}
                {isPoolSemanal ? (
                  <ul className={styles.agendaList}>
                    {sorted.map((m) => {
                      const badgeClass = (
                        m.estado === 'realizado' ? styles.badgeRealizado :
                        m.estado === 'cancelado' ? styles.badgeCancelado :
                        m.estado === 'en_curso' ? styles.badgeEnCurso :
                        styles.badgeProgramado
                      );
                      const estadoLabel = (
                        m.estado === 'realizado' ? 'Realizado' :
                        m.estado === 'cancelado' ? 'Cancelado' :
                        m.estado === 'en_curso' ? 'En curso' :
                        'En espera'
                      );
                      return (
                        <li key={m.id} className={styles.agendaItem}>
                          <div className={styles.agendaLeft}>
                            <div>
                              <span className={`${styles.badge} ${badgeClass}`}>{estadoLabel}</span>
                              <span
                                className={`${styles.typeChip} ${m.tipo === 'laboratorio' ? styles.typeLaboratorio : styles.typeOperacional}`}
                              >
                                {m.tipo === 'laboratorio' ? 'Equipo de Laboratorio' : 'Equipo Operacional'}
                              </span>
                              {m.department_nombre && (
                                <span className={styles.deptChip}>
                                  Depto: {m.department_nombre}
                                </span>
                              )}
                              {(m.practicante_nombre || m.estado === 'en_curso') && (
                                <span className={styles.assigneeChip}>
                                  Asignado{m.practicante_nombre ? `: ${m.practicante_nombre}` : ''}
                                </span>
                              )}
                            </div>
                            <div className={styles.meta}>
                              Puesto: {m.puesto_nombre || '-'} • Persona: {m.usuario_nombre || '-'} • Serie: {m.equipo_numero_serie || '-'}
                            </div>
                          </div>
                          <div className={styles.actions}>
                            {m.estado === 'en_espera' && !m.practicante_nombre && (
                              <button
                                className={`${styles.iconBtn} ${styles.agendaAssignBtn}`}
                                onClick={() => openAssignPracticante(m.id)}
                                aria-label="Asignar practicante"
                                title="Asignar practicante"
                              >
                                <img src={ToolboxIcon} alt="Asignar practicante" />
                              </button>
                            )}
                            {(m.practicante_nombre && (m.estado === 'en_espera' || m.estado === 'en_curso')) && (
                              <button
                                className={`${styles.iconBtn} ${styles.iconBtnGhost}`}
                                onClick={() => openAssignPracticante(m.id)}
                                aria-label="Reasignar practicante"
                                title="Reasignar practicante"
                              >
                                <img src={ReassignIcon} alt="Reasignar practicante" />
                              </button>
                            )}
                            {m.estado === 'en_curso' && (
                              <button
                                className={`${styles.iconBtn} ${styles.iconBtnGhost} ${styles.agendaDoneBtn}`}
                                onClick={() => complete(m.id)}
                                aria-label="Marcar realizado"
                                title="Marcar realizado"
                              >
                                <img className={styles.agendaDoneIcon} src={DoneIcon} alt="Marcar realizado" />
                              </button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <>
                    {dayEntries.map(([key, arr]) => (
                      <div key={key} className={styles.daySection}>
                        <ul className={styles.agendaList}>
                          {arr.map((m) => {
                        const badgeClass = (
                          m.estado === 'realizado' ? styles.badgeRealizado :
                          m.estado === 'cancelado' ? styles.badgeCancelado :
                          m.estado === 'en_curso' ? styles.badgeEnCurso :
                          /* en_espera (default) */ styles.badgeProgramado
                        );
                        const estadoLabel = (
                          m.estado === 'realizado' ? 'Realizado' :
                          m.estado === 'cancelado' ? 'Cancelado' :
                          m.estado === 'en_curso' ? 'En curso' :
                          'En espera'
                        );
                        return (
                          <li key={m.id} className={styles.agendaItem}>
                            <div className={styles.agendaLeft}>
                              <div>
                                <span className={`${styles.badge} ${badgeClass}`}>{estadoLabel}</span>
                                <span
                                  className={`${styles.typeChip} ${m.tipo === 'laboratorio' ? styles.typeLaboratorio : styles.typeOperacional}`}
                                >
                                  {m.tipo === 'laboratorio' ? 'Equipo de Laboratorio' : 'Equipo Operacional'}
                                </span>
                                {m.department_nombre && (
                                  <span className={styles.deptChip}>
                                    Depto: {m.department_nombre}
                                  </span>
                                )}
                                {(m.practicante_nombre || m.estado === 'en_curso') && (
                                  <span className={styles.assigneeChip}>
                                    Asignado{m.practicante_nombre ? `: ${m.practicante_nombre}` : ''}
                                  </span>
                                )}
                              </div>
                              <div className={styles.meta}>
                                Puesto: {m.puesto_nombre || '-'} • Persona: {m.usuario_nombre || '-'} • Serie: {m.equipo_numero_serie || '-'}
                              </div>
                            </div>
                            <div className={styles.actions}>
                              {m.estado === 'en_espera' && !m.practicante_nombre && (
                                <button
                                  className={`${styles.iconBtn} ${styles.agendaAssignBtn}`}
                                  onClick={() => openAssignPracticante(m.id)}
                                  aria-label="Asignar practicante"
                                  title="Asignar practicante"
                                >
                                  <img src={ToolboxIcon} alt="Asignar practicante" />
                                </button>
                              )}
                              {(m.practicante_nombre && (m.estado === 'en_espera' || m.estado === 'en_curso')) && (
                                <button
                                  className={`${styles.iconBtn} ${styles.iconBtnGhost}`}
                                  onClick={() => openAssignPracticante(m.id)}
                                  aria-label="Reasignar practicante"
                                  title="Reasignar practicante"
                                >
                                  <img src={ReassignIcon} alt="Reasignar practicante" />
                                </button>
                              )}
                              {m.estado === 'en_curso' && (
                                <button
                                  className={`${styles.iconBtn} ${styles.iconBtnGhost} ${styles.agendaDoneBtn}`}
                                  onClick={() => complete(m.id)}
                                  aria-label="Marcar realizado"
                                  title="Marcar realizado"
                                >
                                  <img className={styles.agendaDoneIcon} src={DoneIcon} alt="Marcar realizado" />
                                </button>
                              )}
                            </div>
                          </li>
                        );
                          })}
                        </ul>
                      </div>
                    ))}
                  </>
                )}
              </div>
            );
          })()
        )}
        </div>
        <div>
          <div className={styles.card}>
            <div className={styles.cardHeader}>
              <div className={styles.cardTitle}>Practicantes</div>
              <div className={styles.cardHeaderRight}>
                <div className={styles.segToggle} role="tablist" aria-label="Filtro de practicantes">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={pracView==='todos'}
                    className={`${styles.segBtn} ${pracView==='todos' ? styles.segOn : ''}`}
                    onClick={() => setPracView('todos')}
                  >Todos</button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={pracView==='disponibles'}
                    className={`${styles.segBtn} ${pracView==='disponibles' ? styles.segOn : ''}`}
                    onClick={() => setPracView('disponibles')}
                  >Disponibles</button>
                </div>
                <button type="button" className={`${styles.iconBtn} ${styles.btnSuccess}`} onClick={openCreatePracticante} aria-label="Agregar practicante" title="Agregar">
                  <img src={AddIcon} alt="Agregar" />
                </button>
              </div>
            </div>
            {!practicantes ? (
              <div className={styles.empty}>Cargando practicantes…</div>
            ) : practicantes.length === 0 ? (
              <div className={styles.empty}>No hay practicantes registrados.</div>
            ) : (
              <div className={styles.pracGrid}>
                {practicantes
                  .filter(p => p.activo !== false)
                  .filter(p => pracView === 'todos' ? true : isDisponibleAhora(p.id))
                  .map((p) => {
                  const disp = dispByPract[p.id] || [];
                  const sum = summarizeDisponibilidad(disp);
                  return (
                    <div key={p.id} className={styles.pracCard}>
                      <div className={styles.pracHeader}>
                        <div className={styles.pracName}>{p.nombre}</div>
                        <div className={styles.pracActions}>
                          <button className={`${styles.iconBtn} ${styles.btnSoft}`} onClick={() => openEditPracticante(p)} aria-label="Editar practicante" title="Editar">
                            <img src={EditIcon} alt="Editar" />
                          </button>
                          <button className={`${styles.iconBtn} ${styles.btnDanger}`} onClick={() => deletePracticante(p)} aria-label="Eliminar practicante" title="Eliminar">
                            <img src={DeleteIcon} alt="Eliminar" />
                          </button>
                        </div>
                      </div>
                      <div className={styles.pracMetaRow}>
                        <span className={styles.metaLabel}>Cuatrimestre:</span>
                        <span className={styles.metaValue}>{(p as any).cuatrimestre || '—'}</span>
                      </div>
                      <div className={styles.pracMetaRow}>
                        <span className={styles.metaLabel}>Días:</span>
                        <span className={styles.metaValue}>{sum.daysText}</span>
                      </div>
                      <div className={styles.pracMetaRow}>
                        <span className={styles.metaLabel}>Horario:</span>
                        <span className={styles.metaValue}>{sum.horario}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modal: Crear Practicante */}
      {showCreateModal && (
        <div className={styles.modalOverlay} role="presentation" onClick={closeCreatePracticante}>
          <div className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="dlg-title" onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <div id="dlg-title" className={styles.modalTitle}>Nuevo practicante</div>
              <button type="button" className={`${styles.btn} ${styles.btnSmall} ${styles.btnGhost}`} onClick={closeCreatePracticante} aria-label="Cerrar">✕</button>
            </div>
            <form className={styles.form} onSubmit={submitCreatePracticante}>
              <div className={styles.formRow}>
                <label className={styles.label} style={{ gridColumn: '1 / span 1' }}>
                  <span>Nombre Completo</span>
                  <input className={styles.input} type="text" value={newNombre} onChange={e => setNewNombre(e.target.value)} placeholder="Ej. Juan Pérez" required />
                </label>
                <label className={`${styles.label} ${styles.cuatriLabel}`}>
                  <span>Cuatrimestre</span>
                  <select className={`${styles.select} ${styles.cuatriSelect}`} value={newCuatrimestre} onChange={e => setNewCuatrimestre(e.target.value)}>
                    {Array.from({ length: 10 }, (_, i) => String(i + 1)).map(v => (
                      <option key={v} value={v}>{v}</option>
                    ))}
                  </select>
                </label>
              </div>
              {/* Prioridad y Activo removidos del modal por requerimiento */}

              <div className={styles.fieldset}>
                <div className={styles.fieldsetTitle}>Disponibilidad</div>
                {editingPracticanteId ? (
                  <>
                    <div className={styles.fieldsetHeader}>
                      <div className={styles.presetRow}>
                        <button type="button" className={`${styles.btn} ${styles.btnSmall} ${styles.btnSoft}`} onClick={presetWeekdays}>L-V</button>
                        <button type="button" className={`${styles.btn} ${styles.btnSmall} ${styles.btnSoft}`} onClick={presetWeekend}>S-D</button>
                        <button type="button" className={`${styles.btn} ${styles.btnSmall} ${styles.btnSoft}`} onClick={presetAll}>Todos</button>
                        <button type="button" className={`${styles.btn} ${styles.btnSmall} ${styles.btnGhost}`} onClick={clearAll}>Limpiar</button>
                        <button type="button" className={`${styles.btn} ${styles.btnSmall} ${styles.btnSoft}`} onClick={copyFirstToAll}>Copiar horario</button>
                      </div>
                    </div>
                    <div className={styles.daysTable}>
                      {[
                        { k: 1, n: 'Lunes' },
                        { k: 2, n: 'Martes' },
                        { k: 3, n: 'Miércoles' },
                        { k: 4, n: 'Jueves' },
                        { k: 5, n: 'Viernes' },
                        { k: 6, n: 'Sábado' },
                        { k: 0, n: 'Domingo' },
                      ].map(({ k, n }) => {
                        const row = editAvail[k] || { enabled: false, start: '09:00', end: '13:00' };
                        return (
                        <div key={k} className={`${styles.dayRow} ${!row.enabled ? styles.disabled : ''}`}>
                          <label className={styles.dayName}>
                            <input
                              type="checkbox"
                              checked={row.enabled}
                              onChange={(e) => setEditAvail(prev => ({
                                ...prev,
                                [k]: { ...row, enabled: e.target.checked }
                              }))}
                            />
                            <span>{n}</span>
                          </label>
                          {row.enabled && (
                            <div className={styles.dayTimes}>
                              {(() => {
                                const ps = toParts12(row.start);
                                const pe = toParts12(row.end);
                                const mins = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));
                                return (
                                  <>
                                    <div className={styles.timeGroup}>
                                      <select className={styles.timeSelect} value={ps.h12}
                                        onChange={(e) => {
                                          const nv = fromParts12(parseInt(e.target.value, 10), ps.m, ps.ampm);
                                          setEditAvail(prev => ({ ...prev, [k]: { ...row, start: nv } }));
                                        }}>
                                        {Array.from({ length: 12 }, (_, i) => i + 1).map(h => (
                                          <option key={h} value={h}>{h}</option>
                                        ))}
                                      </select>
                                      <span>:</span>
                                      <select className={styles.timeSelect} value={ps.m}
                                        onChange={(e) => {
                                          const nv = fromParts12(ps.h12, e.target.value, ps.ampm);
                                          setEditAvail(prev => ({ ...prev, [k]: { ...row, start: nv } }));
                                        }}>
                                        {mins.map(mm => (<option key={mm} value={mm}>{mm}</option>))}
                                      </select>
                                      <div className={styles.ampmToggle}>
                                        <button type="button" className={`${styles.ampmBtn} ${ps.ampm === 'AM' ? styles.ampmOn : ''}`}
                                          onClick={() => {
                                            const nv = fromParts12(ps.h12, ps.m, 'AM');
                                            setEditAvail(prev => ({ ...prev, [k]: { ...row, start: nv } }));
                                          }}>AM</button>
                                        <button type="button" className={`${styles.ampmBtn} ${ps.ampm === 'PM' ? styles.ampmOn : ''}`}
                                          onClick={() => {
                                            const nv = fromParts12(ps.h12, ps.m, 'PM');
                                            setEditAvail(prev => ({ ...prev, [k]: { ...row, start: nv } }));
                                          }}>PM</button>
                                      </div>
                                    </div>
                                    <span className={styles.timeSep}>a</span>
                                    <div className={styles.timeGroup}>
                                      <select className={styles.timeSelect} value={pe.h12}
                                        onChange={(e) => {
                                          const nv = fromParts12(parseInt(e.target.value, 10), pe.m, pe.ampm);
                                          setEditAvail(prev => ({ ...prev, [k]: { ...row, end: nv } }));
                                        }}>
                                        {Array.from({ length: 12 }, (_, i) => i + 1).map(h => (
                                          <option key={h} value={h}>{h}</option>
                                        ))}
                                      </select>
                                      <span>:</span>
                                      <select className={styles.timeSelect} value={pe.m}
                                        onChange={(e) => {
                                          const nv = fromParts12(pe.h12, e.target.value, pe.ampm);
                                          setEditAvail(prev => ({ ...prev, [k]: { ...row, end: nv } }));
                                        }}>
                                        {mins.map(mm => (<option key={mm} value={mm}>{mm}</option>))}
                                      </select>
                                      <div className={styles.ampmToggle}>
                                        <button type="button" className={`${styles.ampmBtn} ${pe.ampm === 'AM' ? styles.ampmOn : ''}`}
                                          onClick={() => {
                                            const nv = fromParts12(pe.h12, pe.m, 'AM');
                                            setEditAvail(prev => ({ ...prev, [k]: { ...row, end: nv } }));
                                          }}>AM</button>
                                        <button type="button" className={`${styles.ampmBtn} ${pe.ampm === 'PM' ? styles.ampmOn : ''}`}
                                          onClick={() => {
                                            const nv = fromParts12(pe.h12, pe.m, 'PM');
                                            setEditAvail(prev => ({ ...prev, [k]: { ...row, end: nv } }));
                                          }}>PM</button>
                                      </div>
                                    </div>
                                  </>
                                );
                              })()}
                            </div>
                          )}
                        </div>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <>
                    <div className={styles.daysGrid}>
                      {[
                        { k: 1, n: 'Lun' },
                        { k: 2, n: 'Mar' },
                        { k: 3, n: 'Mié' },
                        { k: 4, n: 'Jue' },
                        { k: 5, n: 'Vie' },
                        { k: 6, n: 'Sáb' },
                        { k: 0, n: 'Dom' },
                      ].map(({ k, n }) => (
                        <label key={k} className={`${styles.dayPill} ${days.has(k) ? styles.dayPillOn : ''}`}>
                          <input
                            type="checkbox"
                            checked={days.has(k)}
                            onChange={(e) => {
                              const copy = new Set(days);
                              if (e.target.checked) copy.add(k); else copy.delete(k);
                              setDays(copy);
                            }}
                          />
                          <span>{n}</span>
                        </label>
                      ))}
                    </div>
                    <div className={styles.timesRow}>
                      {(() => {
                        const ps = toParts12(horaInicio);
                        const pe = toParts12(horaFin);
                        const mins = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));
                        return (
                          <>
                            <label className={styles.label}>
                              <span>Hora inicio</span>
                              <div className={styles.timeGroup}>
                                <select className={styles.timeSelect} value={ps.h12} onChange={(e)=> setHoraInicio(fromParts12(parseInt(e.target.value,10), ps.m, ps.ampm))}>
                                  {Array.from({ length: 12 }, (_, i) => i + 1).map(h => (<option key={h} value={h}>{h}</option>))}
                                </select>
                                <span>:</span>
                                <select className={styles.timeSelect} value={ps.m} onChange={(e)=> setHoraInicio(fromParts12(ps.h12, e.target.value, ps.ampm))}>
                                  {mins.map(mm => (<option key={mm} value={mm}>{mm}</option>))}
                                </select>
                                <div className={styles.ampmToggle}>
                                  <button type="button" className={`${styles.ampmBtn} ${ps.ampm === 'AM' ? styles.ampmOn : ''}`} onClick={()=> setHoraInicio(fromParts12(ps.h12, ps.m, 'AM'))}>AM</button>
                                  <button type="button" className={`${styles.ampmBtn} ${ps.ampm === 'PM' ? styles.ampmOn : ''}`} onClick={()=> setHoraInicio(fromParts12(ps.h12, ps.m, 'PM'))}>PM</button>
                                </div>
                              </div>
                            </label>
                            <label className={styles.label}>
                              <span>Hora fin</span>
                              <div className={styles.timeGroup}>
                                <select className={styles.timeSelect} value={pe.h12} onChange={(e)=> setHoraFin(fromParts12(parseInt(e.target.value,10), pe.m, pe.ampm))}>
                                  {Array.from({ length: 12 }, (_, i) => i + 1).map(h => (<option key={h} value={h}>{h}</option>))}
                                </select>
                                <span>:</span>
                                <select className={styles.timeSelect} value={pe.m} onChange={(e)=> setHoraFin(fromParts12(pe.h12, e.target.value, pe.ampm))}>
                                  {mins.map(mm => (<option key={mm} value={mm}>{mm}</option>))}
                                </select>
                                <div className={styles.ampmToggle}>
                                  <button type="button" className={`${styles.ampmBtn} ${pe.ampm === 'AM' ? styles.ampmOn : ''}`} onClick={()=> setHoraFin(fromParts12(pe.h12, pe.m, 'AM'))}>AM</button>
                                  <button type="button" className={`${styles.ampmBtn} ${pe.ampm === 'PM' ? styles.ampmOn : ''}`} onClick={()=> setHoraFin(fromParts12(pe.h12, pe.m, 'PM'))}>PM</button>
                                </div>
                              </div>
                            </label>
                          </>
                        );
                      })()}
                    </div>
                    {Array.from(days).length > 0 && (!(horaInicio && horaFin && horaFin > horaInicio)) && (
                      <div className={styles.errorText}>El rango de horas no es válido. Asegúrate que la hora fin sea mayor que la hora inicio.</div>
                    )}
                    <div className={styles.helpText}>Selecciona los días y horario de servicio.</div>
                  </>
                )}
              </div>

              <div className={styles.modalActions}>
                <button type="button" className={`${styles.btn} ${styles.btnGhost}`} onClick={closeCreatePracticante}>Cancelar</button>
                <button
                  type="submit"
                  className={`${styles.btn} ${styles.btnPrimary}`}
                  disabled={Array.from(days).length > 0 && (!(horaInicio && horaFin && horaFin > horaInicio))}
                >
                  Guardar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
