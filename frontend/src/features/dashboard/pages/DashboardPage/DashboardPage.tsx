// @ts-nocheck
import { useEffect, useState } from 'react';
import { api } from '../../../../lib/api';
import styles from './DashboardPage.module.css';
import DepartmentCard from '../../components/DepartmentCard/DepartmentCard';
// Local lightweight types to avoid external dependency
type Priority = 'low' | 'medium' | 'high';
type Department = {
  id: string;
  nombre: string;
  equipos: any[];
  fecha: string;
  positions: Array<{ id: string; nombre: string; nivel_uso: 'low'|'medium'|'high' }>;
};
type BoardState = { low: Department[]; medium: Department[]; high: Department[] };
import { PromptModal } from '../../../../components/ui/PromptModal/PromptModal';
import { PositionCreateModal } from '../../../positions/components/PositionCreateModal/PositionCreateModal';
import { useToast } from '../../../../components/Toast/ToastProvider';

const priorityLabels: Record<Priority, string> = {
  low: 'Prioridad Baja',
  medium: 'Prioridad Media',
  high: 'Prioridad Alta',
};

// (sin helpers locales de asignación; Stock TI viene del backend)

export default function DashboardPage() {
  const { showToast } = useToast();
  const [board, setBoard] = useState<BoardState>({
    low: [],
    medium: [],
    high: [],
  });
  const [equiposPorPrioridad, setEquiposPorPrioridad] = useState<{ low: number; medium: number; high: number }>({ low: 0, medium: 0, high: 0 });
  const [dragOver, setDragOver] = useState<Priority | null>(null);
  const [leavingIds, setLeavingIds] = useState<Set<string>>(new Set());
  const [enteringIds, setEnteringIds] = useState<Set<string>>(new Set());
  // Modal para crear departamento (usa PromptModal)
  const [addDeptModal, setAddDeptModal] = useState<{ open: boolean; priority: Priority | null }>({ open: false, priority: null });
  const [addPosModal, setAddPosModal] = useState<{ open: boolean; deptId: string | null }>({ open: false, deptId: null });
  const [totalEquipos, setTotalEquipos] = useState<number | null>(null);
  const [totalOptimos, setTotalOptimos] = useState<number | null>(null);
  const [totalPorCambiar, setTotalPorCambiar] = useState<number | null>(null);
  const [totalObsoletos, setTotalObsoletos] = useState<number | null>(null);
  const [totalStockTI, setTotalStockTI] = useState<number | null>(null);
  const [totalOperacionales, setTotalOperacionales] = useState<number | null>(null);
  const [totalLabs, setTotalLabs] = useState<number | null>(null);

  // Modo de KPI: 'actual' usa prioridad_categoria; 'hardware' usa prioridad_categoria_hw
  const [kpiMode, setKpiMode] = useState<'actual' | 'hardware' | 'hardware_biz'>(() => {
    try {
      const saved = localStorage.getItem('kpiMode');
      if (saved === 'actual' || saved === 'hardware' || saved === 'hardware_biz') return saved as any;
      return 'hardware_biz';
    } catch {
      return 'hardware_biz';
    }
  });
  const toggleKpiMode = () => {
    setKpiMode((m) => {
      const next = m === 'actual' ? 'hardware' : (m === 'hardware' ? 'hardware_biz' : 'actual');
      try { localStorage.setItem('kpiMode', next as any); } catch {}
      return next;
    });
  };

  const openAddModal = (p: Priority) => {
    setAddDeptModal({ open: true, priority: p });
  };

  // Carga inicial desde backend y agrupa por prioridad
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const items = await api.departamentos.list();
        if (cancelled) return;
        const next: BoardState = { low: [], medium: [], high: [] };
        for (const d of items) {
          const dept: Department = {
            id: String(d.id),
            nombre: d.nombre,
            equipos: [], // TODO: poblar con fetch de equipos
            fecha: d.proxima_revision ?? '',
            positions: [],
          };
          const prio = (d.prioridad ?? 'low') as Priority;
          if (prio === 'low' || prio === 'medium' || prio === 'high') {
            next[prio].push(dept);
          } else {
            next.low.push(dept);
          }
        }
        // cargar puestos por departamento (N peticiones simples)
        const all = [...next.low, ...next.medium, ...next.high];
        await Promise.all(all.map(async (dept) => {
          try {
            const puestos = await api.positions.list(dept.id);
            dept.positions = puestos.map((p: any) => ({ id: String(p.id), nombre: p.nombre, nivel_uso: (p.nivel_uso ?? 'medium') as 'low'|'medium'|'high' }));
          } catch (e) { /* ignore per dept */ }
        }));
        setBoard({ low: next.low, medium: next.medium, high: next.high });
        // cargar total de equipos y conteos por categoría de prioridad derivada del backend
        try {
          const [equipos, unassigned, totalCount] = await Promise.all([
            api.equipos.list(),
            api.equipos.list({ unassigned_only: true }),
            api.equipos.count(),
          ]);
          if (!cancelled) {
            const arr = Array.isArray(equipos) ? equipos : [];
            // sets de puestos válidos basados en el board recién cargado (next)
            const posIdsLow = new Set<string>();
            const posIdsMed = new Set<string>();
            const posIdsHigh = new Set<string>();
            const posIdToDeptName = new Map<string, string>();
            for (const d of next.low) (d.positions || []).forEach(p => posIdsLow.add(String(p.id)));
            for (const d of next.medium) (d.positions || []).forEach(p => posIdsMed.add(String(p.id)));
            for (const d of next.high) (d.positions || []).forEach(p => posIdsHigh.add(String(p.id)));
            // mapear deptId -> prioridad según el board cargado
            const deptToPriority = new Map<string, Priority>();
            for (const d of next.low) deptToPriority.set(String(d.id), 'low');
            for (const d of next.medium) deptToPriority.set(String(d.id), 'medium');
            for (const d of next.high) deptToPriority.set(String(d.id), 'high');
            // mapear position -> nombre de departamento
            for (const d of [...next.low, ...next.medium, ...next.high]) {
              for (const p of (d.positions || [])) posIdToDeptName.set(String(p.id), d.nombre);
            }

            // Calcular no asignados a puesto: position_id NULL (independiente del departamento)
            let unassignedArr = Array.isArray(unassigned) ? unassigned : [];
            if (unassignedArr.length === 0) {
              unassignedArr = arr.filter((e: any) => !e?.position_id);
            } else {
              // filtrar por seguridad al mismo criterio
              unassignedArr = unassignedArr.filter((e: any) => !e?.position_id);
            }
            // debug: verificar conteos desde backend
            try {
              const sample = arr[0] || {};
              // @ts-ignore
              console.debug('[Dashboard] Equipos total:', arr.length, 'Unassigned:', unassignedArr.length, 'Sample.position_id:', sample?.position_id);
            } catch {}
            const assignedValid = arr.filter((e: any) => !!e?.position_id);
            setTotalEquipos(typeof totalCount === 'number' ? totalCount : arr.length);
            setTotalStockTI(unassignedArr.length);
            const getCat = (it: any) => {
              if (kpiMode === 'hardware') return (it?.prioridad_categoria_hw ?? it?.prioridad_categoria ?? '');
              if (kpiMode === 'hardware_biz') return (it?.prioridad_categoria_hw_biz ?? it?.prioridad_categoria ?? '');
              return (it?.prioridad_categoria ?? '');
            };
            const optimos = assignedValid.filter((e: any) => getCat(e) === 'optimo').length;
            const pronto = assignedValid.filter((e: any) => getCat(e) === 'por_cambiar_pronto').length;
            const obsoletos = assignedValid.filter((e: any) => getCat(e) === 'obsoleto').length;
            setTotalOptimos(optimos);
            setTotalPorCambiar(pronto);
            setTotalObsoletos(obsoletos);
            // Conteo por prioridad SOLO por puestos existentes. No contar equipos de departamentos sin puestos.
            let countLow = 0, countMed = 0, countHigh = 0;
            // Conteo por Labs vs Operacionales (una sola pasada sobre asignados y con depto conocido)
            let labs = 0, op = 0;
            for (const e of arr as any[]) {
              const posId = e?.position_id ? String(e.position_id) : null;
              if (!posId) continue; // ignorar no asignados a puesto
              if (posIdsLow.has(posId)) { countLow++; }
              else if (posIdsMed.has(posId)) { countMed++; }
              else if (posIdsHigh.has(posId)) { countHigh++; }
              const deptName = posIdToDeptName.get(posId) || '';
              if (!deptName) continue;
              const isLab = /laboratorio|laboratorios/i.test(deptName);
              if (isLab) labs++; else op++;
            }
            setEquiposPorPrioridad({ low: countLow, medium: countMed, high: countHigh });
            setTotalLabs(labs);
            setTotalOperacionales(op);
          }
        } catch (e) { if (!cancelled) setTotalEquipos(0); }
      } catch (e) {
        console.error('Error cargando departamentos', e);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [kpiMode]);

  // Recalcular conteos al cambiar el board o cuando se reasignan equipos
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [arr, unassigned, totalCount] = await Promise.all([
          api.equipos.list(),
          api.equipos.list({ unassigned_only: true }),
          api.equipos.count(),
        ]);
        if (cancelled) return;
        const items = Array.isArray(arr) ? arr : [];
        // sets de puestos válidos basados en el board actual
        const posIdsLow = new Set<string>();
        const posIdsMed = new Set<string>();
        const posIdsHigh = new Set<string>();
        const posIdToDeptName = new Map<string, string>();
        for (const d of board.low) (d.positions || []).forEach(p => posIdsLow.add(String(p.id)));
        for (const d of board.medium) (d.positions || []).forEach(p => posIdsMed.add(String(p.id)));
        for (const d of board.high) (d.positions || []).forEach(p => posIdsHigh.add(String(p.id)));
        // map dept -> prioridad
        const deptToPriority = new Map<string, Priority>();
        for (const d of board.low) deptToPriority.set(String(d.id), 'low');
        for (const d of board.medium) deptToPriority.set(String(d.id), 'medium');
        for (const d of board.high) deptToPriority.set(String(d.id), 'high');
        for (const d of [...board.low, ...board.medium, ...board.high]) {
          for (const p of (d.positions || [])) posIdToDeptName.set(String(p.id), d.nombre);
        }
        // No asignados a puesto: position_id NULL (independiente del departamento)
        let unassignedArr = Array.isArray(unassigned) ? unassigned : [];
        if (unassignedArr.length === 0) {
          unassignedArr = items.filter((e: any) => !e?.position_id);
        } else {
          unassignedArr = unassignedArr.filter((e: any) => !e?.position_id);
        }
        // debug
        try { console.debug('[Dashboard] Recalc total:', items.length, 'unassigned:', unassignedArr.length); } catch {}
        const assignedValid = items.filter((e: any) => !!e?.position_id);
        // actualizar tarjetas de resumen: total = todos; estados = solo asignados válidos
        setTotalEquipos(typeof totalCount === 'number' ? totalCount : items.length);
        setTotalStockTI(unassignedArr.length);
        const getCat = (it: any) => {
          if (kpiMode === 'hardware') return (it?.prioridad_categoria_hw ?? it?.prioridad_categoria ?? '');
          if (kpiMode === 'hardware_biz') return (it?.prioridad_categoria_hw_biz ?? it?.prioridad_categoria ?? '');
          return (it?.prioridad_categoria ?? '');
        };
        setTotalOptimos(assignedValid.filter((e: any) => getCat(e) === 'optimo').length);
        setTotalPorCambiar(assignedValid.filter((e: any) => getCat(e) === 'por_cambiar_pronto').length);
        setTotalObsoletos(assignedValid.filter((e: any) => getCat(e) === 'obsoleto').length);
        // Conteo por prioridad SOLO por puestos existentes. No contar equipos de departamentos sin puestos.
        let countLow = 0, countMed = 0, countHigh = 0;
        let labs = 0, op = 0;
        for (const e of items as any[]) {
          const posId = e?.position_id ? String(e.position_id) : null;
          if (!posId) continue; // ignorar no asignados a puesto
          if (posIdsLow.has(posId)) { countLow++; }
          else if (posIdsMed.has(posId)) { countMed++; }
          else if (posIdsHigh.has(posId)) { countHigh++; }
          const deptName = posIdToDeptName.get(posId) || '';
          if (!deptName) continue;
          const isLab = /laboratorio|laboratorios/i.test(deptName);
          if (isLab) labs++; else op++;
        }
        setEquiposPorPrioridad({ low: countLow, medium: countMed, high: countHigh });
        setTotalLabs(labs);
        setTotalOperacionales(op);
      } catch {}
    })();
    const handler = () => { void (async () => {
      try {
        const [arr, unassigned, totalCount] = await Promise.all([
          api.equipos.list(),
          api.equipos.list({ unassigned_only: true }),
          api.equipos.count(),
        ]);
        if (!Array.isArray(arr)) return;
        // sets de puestos válidos basados en el board actual
        const posIdsLow = new Set<string>();
        const posIdsMed = new Set<string>();
        const posIdsHigh = new Set<string>();
        const posIdToDeptName = new Map<string, string>();
        for (const d of board.low) (d.positions || []).forEach(p => posIdsLow.add(String(p.id)));
        for (const d of board.medium) (d.positions || []).forEach(p => posIdsMed.add(String(p.id)));
        for (const d of board.high) (d.positions || []).forEach(p => posIdsHigh.add(String(p.id)));
        // map dept -> prioridad
        const deptToPriority = new Map<string, Priority>();
        for (const d of board.low) deptToPriority.set(String(d.id), 'low');
        for (const d of board.medium) deptToPriority.set(String(d.id), 'medium');
        for (const d of board.high) deptToPriority.set(String(d.id), 'high');
        for (const d of [...board.low, ...board.medium, ...board.high]) {
          for (const p of (d.positions || [])) posIdToDeptName.set(String(p.id), d.nombre);
        }
        // No asignados a puesto: position_id NULL (independiente del departamento)
        let unassignedArr = Array.isArray(unassigned) ? unassigned : [];
        if (unassignedArr.length === 0) {
          unassignedArr = arr.filter((e: any) => !e?.position_id);
        } else {
          unassignedArr = unassignedArr.filter((e: any) => !e?.position_id);
        }
        // debug
        try { console.debug('[Dashboard] Event recalc total:', arr.length, 'unassigned:', unassignedArr.length); } catch {}
        // actualizar tarjetas de resumen: total = todos; estados = solo asignados válidos (con puesto)
        const assignedValid = arr.filter((e: any) => !!e?.position_id);
        setTotalEquipos(typeof totalCount === 'number' ? totalCount : arr.length);
        setTotalStockTI(unassignedArr.length);
        const getCat = (it: any) => {
          if (kpiMode === 'hardware') return (it?.prioridad_categoria_hw ?? it?.prioridad_categoria ?? '');
          if (kpiMode === 'hardware_biz') return (it?.prioridad_categoria_hw_biz ?? it?.prioridad_categoria ?? '');
          return (it?.prioridad_categoria ?? '');
        };
        setTotalOptimos(assignedValid.filter((e: any) => getCat(e) === 'optimo').length);
        setTotalPorCambiar(assignedValid.filter((e: any) => getCat(e) === 'por_cambiar_pronto').length);
        setTotalObsoletos(assignedValid.filter((e: any) => getCat(e) === 'obsoleto').length);
        let countLow = 0, countMed = 0, countHigh = 0;
        let labs = 0, op = 0;
        for (const e of arr as any[]) {
          const posId = e?.position_id ? String(e.position_id) : null;
          if (!posId) continue; // ignorar no asignados a puesto
          if (posIdsLow.has(posId)) { countLow++; }
          else if (posIdsMed.has(posId)) { countMed++; }
          else if (posIdsHigh.has(posId)) { countHigh++; }
          const deptName = posIdToDeptName.get(posId) || '';
          if (!deptName) continue;
          const isLab = /laboratorio|laboratorios/i.test(deptName);
          if (isLab) labs++; else op++;
        }
        setEquiposPorPrioridad({ low: countLow, medium: countMed, high: countHigh });
        setTotalLabs(labs);
        setTotalOperacionales(op);
      } catch {}
    })(); };
    window.addEventListener('equipment:reassigned', handler as EventListener);
    return () => { cancelled = true; window.removeEventListener('equipment:reassigned', handler as EventListener); };
  }, [board.low, board.medium, board.high, kpiMode]);

  const handleConfirmAddDept = async (name: string) => {
    const p = addDeptModal.priority;
    if (!p || !name?.trim()) { setAddDeptModal({ open: false, priority: null }); return; }
    try {
      const created = await api.departamentos.create({ nombre: name.trim(), prioridad: p });
      const dept: Department = {
        id: String(created.id),
        nombre: created.nombre,
        equipos: [],
        fecha: created.proxima_revision ?? '',
        positions: [],
      };
      setBoard((b) => ({ ...b, [p]: [dept, ...b[p]] }));
    } catch (e) {
      console.error('Error creando departamento', e);
    } finally {
      setAddDeptModal({ open: false, priority: null });
    }
  };

  const deletePosition = async (positionId: string) => {
    const prev: BoardState = JSON.parse(JSON.stringify(board));
    // optimistic remove
    setBoard((b) => {
      const copy: BoardState = { low: [...b.low], medium: [...b.medium], high: [...b.high] };
      (['low','medium','high'] as Priority[]).forEach((pri) => {
        copy[pri] = copy[pri].map((dept) => {
          const positions = (dept.positions || []).filter((p: any) => p.id !== positionId);
          return { ...dept, positions } as Department;
        });
      });
      return copy;
    });
    try {
      await api.positions.delete(positionId);
      showToast({ type: 'success', message: 'Puesto eliminado' });
    } catch (e) {
      setBoard(prev);
      showToast({ type: 'error', message: 'No se pudo eliminar el puesto' });
    }
  };

  const movePosition = async (positionId: string, toDepartmentId: string) => {
    const prev: BoardState = JSON.parse(JSON.stringify(board));
    let moving: any | null = null;
    // optimistic move across departments (within same column priority, since column priority is by department)
    setBoard((b) => {
      const copy: BoardState = { low: [...b.low], medium: [...b.medium], high: [...b.high] };
      const allP: Priority[] = ['low','medium','high'];
      let srcPri: Priority | null = null;
      let dstPri: Priority | null = null;
      let dstIdx = -1;
      // remove from source
      for (const pri of allP) {
        copy[pri] = copy[pri].map((dept) => {
          const idx = (dept.positions || []).findIndex((p: any) => p.id === positionId);
          if (idx !== -1) {
            moving = (dept.positions || [])[idx];
            const nextPos = [...(dept.positions || [])];
            nextPos.splice(idx, 1);
            srcPri = pri;
            return { ...dept, positions: nextPos } as Department;
          }
          return dept;
        });
      }
      if (!moving) return copy; // nothing to move
      // add to destination
      for (const pri of allP) {
        const idx = copy[pri].findIndex((d) => String(d.id) === String(toDepartmentId));
        if (idx !== -1) { dstPri = pri; dstIdx = idx; break; }
      }
      if (dstPri && dstIdx !== -1) {
        const dept = copy[dstPri][dstIdx];
        const next = [...(dept.positions || [])];
        next.push(moving);
        copy[dstPri][dstIdx] = { ...dept, positions: next };
      }
      return copy;
    });
    try {
      await api.positions.update(positionId, { department_id: toDepartmentId } as any);
      showToast({ type: 'success', message: 'Puesto movido' });
    } catch (e) {
      setBoard(prev);
      showToast({ type: 'error', message: 'No se pudo mover el puesto' });
    }
  };

  const moveDeptTo = async (id: string, to: Priority) => {
    const prev: BoardState = JSON.parse(JSON.stringify(board));
    // Determinar columna de origen y tarjeta antes de animar
    const order: Priority[] = ['low', 'medium', 'high'];
    let from: Priority | null = null;
    let card: Department | null = null;
    for (const p of order) {
      const found = board[p].find((d) => d.id === id);
      if (found) { from = p; card = found; break; }
    }
    if (!from || !card || from === to) return;

    // 1) Marcar salida con fade-out en origen
    setLeavingIds((s) => new Set([...s, id]));

    // 2) Tras un breve delay, mover en estado y marcar entrada
    // esperar a que el fade-out (.28s) sea perceptible antes de mover
    window.setTimeout(() => {
      setBoard((b) => ({
        ...b,
        [from as Priority]: b[from as Priority].filter((d) => d.id !== id),
        [to]: [card as Department, ...b[to]],
      }));
      setLeavingIds((s) => { const n = new Set(s); n.delete(id); return n; });
      setEnteringIds((s) => new Set([...s, id]));

      // 3) Limpiar estado de entrada luego del fade-in
      // limpiar estado de entrada tras el fade-in (.32s)
      window.setTimeout(() => {
        setEnteringIds((s) => { const n = new Set(s); n.delete(id); return n; });
      }, 340);
    }, 240);

    // Backend
    try {
      await api.departamentos.changePriority(id, to);
    } catch (e) {
      console.error('Error actualizando prioridad en backend; revirtiendo', e);
      setBoard(prev);
      setLeavingIds(new Set());
      setEnteringIds(new Set());
    }
  };

  const editDept = async (id: string, nombre: string) => {
    const prev: BoardState = JSON.parse(JSON.stringify(board));
    // UI optimista
    setBoard((b) => ({
      low: b.low.map((d) => (d.id === id ? { ...d, nombre } : d)),
      medium: b.medium.map((d) => (d.id === id ? { ...d, nombre } : d)),
      high: b.high.map((d) => (d.id === id ? { ...d, nombre } : d)),
    }));
    try {
      await api.departamentos.update(id, { nombre });
      showToast({ type: 'success', message: 'Departamento actualizado' });
    } catch (e) {
      setBoard(prev);
      showToast({ type: 'error', message: 'No se pudo actualizar el departamento' });
    }
  };

  const deleteDept = async (id: string) => {
    const prev: BoardState = JSON.parse(JSON.stringify(board));
    // UI optimista
    setBoard((b) => ({
      low: b.low.filter((d) => d.id !== id),
      medium: b.medium.filter((d) => d.id !== id),
      high: b.high.filter((d) => d.id !== id),
    }));
    try {
      await api.departamentos.delete(id);
      showToast({ type: 'success', message: 'Departamento eliminado' });
    } catch (e) {
      setBoard(prev);
      showToast({ type: 'error', message: 'No se pudo eliminar el departamento' });
    }
  };

  const addPosition = (deptId: string) => setAddPosModal({ open: true, deptId });
  const handleConfirmAddPosition = async (data: { nombre: string; nivel_uso: 'low' | 'medium' | 'high' }) => {
    const deptId = addPosModal.deptId;
    if (!deptId || !data?.nombre) { setAddPosModal({ open: false, deptId: null }); return; }
    try {
      const created = await api.positions.create({ nombre: data.nombre, department_id: deptId, nivel_uso: data.nivel_uso });
      setBoard((b) => {
        const order: Priority[] = ['low', 'medium', 'high'];
        const copy: BoardState = { low: [...b.low], medium: [...b.medium], high: [...b.high] };
        for (const p of order) {
          const idx = copy[p].findIndex((d) => d.id === deptId);
          if (idx !== -1) {
            const dept = copy[p][idx];
            const positions = dept.positions ? [...dept.positions] : [];
            positions.push({ id: String(created.id), nombre: created.nombre, nivel_uso: (created.nivel_uso ?? data.nivel_uso) as 'low'|'medium'|'high' });
            copy[p][idx] = { ...dept, positions };
            break;
          }
        }
        return copy;
      });
    } catch (e) {
      console.error('Error creando puesto', e);
    } finally {
      setAddPosModal({ open: false, deptId: null });
    }
  };

  const updatePosition = async (
    positionId: string,
    patch: Partial<{ nombre: string; nivel_uso: 'low'|'medium'|'high' }>
  ) => {
    const prev: BoardState = JSON.parse(JSON.stringify(board));
    // optimistic UI update
    setBoard((b) => {
      const copy: BoardState = { low: [...b.low], medium: [...b.medium], high: [...b.high] };
      (['low','medium','high'] as Priority[]).forEach((pri) => {
        copy[pri] = copy[pri].map((dept) => {
          if (!dept.positions) return dept;
          const positions = dept.positions.map((p: any) => p.id === positionId ? { ...p, ...patch } : p);
          return { ...dept, positions } as Department;
        });
      });
      return copy;
    });
    try {
      await api.positions.update(positionId, patch as any);
      showToast({ type: 'success', message: 'Puesto actualizado' });
    } catch (e) {
      // rollback
      setBoard(prev);
      showToast({ type: 'error', message: 'No se pudo actualizar el puesto' });
    }
  };

  const renderColumn = (p: Priority) => (
    <div className={styles.colStack}
      onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setDragOver(p); }}
      onDragEnter={() => setDragOver(p)}
      onDragLeave={(e) => { if ((e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) return; setDragOver(null); }}
      onDrop={(e) => { e.preventDefault(); const id = e.dataTransfer.getData('text/plain'); if (id) void moveDeptTo(id, p); setDragOver(null); }}
    >
      <div className={`${styles.column} ${dragOver === p ? styles.dropTarget : ''}`}>
        <div className={styles.colHeader}>
          <div className={styles.colTitle}>{priorityLabels[p]} ({equiposPorPrioridad[p] ?? 0})</div>
          <button className={styles.addBtn} onClick={() => openAddModal(p)}>+</button>
        </div>
        <div className={styles.list}>
          {board[p].map((d) => (
            <div
              key={d.id}
              className={
                `${styles.cardWrap} ${leavingIds.has(d.id) ? styles.leaving : ''} ${enteringIds.has(d.id) ? styles.entering : ''}`
              }
            >
              <DepartmentCard
                depto={d}
                onEdit={editDept}
                onDelete={deleteDept}
                onAddPosition={addPosition}
                onUpdatePosition={updatePosition}
                onDeletePosition={deletePosition}
                onMovePosition={movePosition}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <div className={styles.grid}>
      <div className={styles.summariesRow}>
        {/* Toggle KPI Mode */}
        <div className={styles.summaryCard}>
          <div className={styles.summaryCardRow}>
            <div className={styles.summaryAccent} />
            <div className={styles.summaryIconPill} aria-hidden>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                <path d="M12 2a10 10 0 100 20 10 10 0 000-20zm1 5h-2v6h6v-2h-4V7z" />
              </svg>
            </div>
            <div className={styles.summaryContent}>
              <div className={styles.summaryLabel}>Modo KPI</div>
              <div className={styles.summaryCount} style={{ fontSize: '14px' }}>
                {kpiMode === 'hardware' ? 'Hardware' : (kpiMode === 'hardware_biz' ? 'Hardware+Negocio' : 'Actual')}
              </div>
            </div>
            <button className={styles.kpiToggleBtn} onClick={toggleKpiMode} title="Cambiar modo de KPI" aria-label="Cambiar modo de KPI">⇄</button>
          </div>
        </div>
        {/* Total de Equipos */}
        <div className={styles.summaryCard}>
          <div className={styles.summaryCardRow}>
            <div className={styles.summaryAccent} />
            <div className={styles.summaryIconPill} aria-hidden>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                <path d="M4 5c-1.103 0-2 .897-2 2v7c0 1.103.897 2 2 2h6v1H8a1 1 0 100 2h8a1 1 0 100-2h-2v-1h6c1.103 0 2-.897 2-2V7c0-1.103-.897-2-2-2H4zm16 9H4V7h16v7z"/>
              </svg>
            </div>
            <div className={styles.summaryContent}>
              <div className={styles.summaryCount}>{totalEquipos ?? '—'}</div>
              <div className={styles.summaryLabel}>Total de Equipos</div>
            </div>
          </div>
        </div>
        {/* Equipos en Stock TI (no asignados) */}
        <div className={styles.summaryCard}>
          <div className={styles.summaryCardRow}>
            <div className={styles.summaryAccent} />
            <div className={styles.summaryIconPill} aria-hidden>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                <path d="M20.54 5.23l-7-3a1 1 0 00-.78 0l-7 3A1 1 0 005 6v11a2 2 0 002 2h10a2 2 0 002-2V6a1 1 0 00-.46-.77zM12 4.15L17.38 6.5 12 8.85 6.62 6.5 12 4.15zM7 18V8.62l4.6 2.2a1 1 0 00.8 0L17 8.62V18H7z"/>
              </svg>
            </div>
            <div className={styles.summaryContent}>
              <div className={styles.summaryCount}>{totalStockTI ?? '—'}</div>
              <div className={styles.summaryLabel}>Equipos en Stock TI</div>
            </div>
          </div>
        </div>
        {/* Óptimos */}
        <div className={styles.summaryCard}>
          <div className={styles.summaryCardRow}>
            <div className={styles.summaryAccentGreen} />
            <div className={styles.summaryIconPillGreen} aria-hidden>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                <path d="M12 2C6.486 2 2 6.486 2 12s4.486 10 10 10 10-4.486 10-10S17.514 2 12 2zm-1.293 14.293l-4-4 1.414-1.414L10.707 13.586l5.586-5.586 1.414 1.414-7 7z"/>
              </svg>
            </div>
            <div className={styles.summaryContent}>
              <div className={styles.summaryCount}>{totalOptimos ?? '—'}</div>
              <div className={styles.summaryLabel}>Equipos en Estado Óptimo</div>
            </div>
          </div>
        </div>
        {/* Por cambiar pronto */}
        <div className={styles.summaryCard}>
          <div className={styles.summaryCardRow}>
            <div className={styles.summaryAccentOrange} />
            <div className={styles.summaryIconPillOrange} aria-hidden>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                <path d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2zm1 11h-4V7h2v4h2v2z"/>
              </svg>
            </div>
            <div className={styles.summaryContent}>
              <div className={styles.summaryCount}>{totalPorCambiar ?? '—'}</div>
              <div className={styles.summaryLabel}>Por cambiar pronto</div>
            </div>
          </div>
        </div>
        {/* Obsoletos */}
        <div className={styles.summaryCard}>
          <div className={styles.summaryCardRow}>
            <div className={styles.summaryAccentRed} />
            <div className={styles.summaryIconPillRed} aria-hidden>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                <path d="M12 2l9 16H3L12 2zm0 4.5L6.804 16h10.392L12 6.5zM11 17h2v2h-2v-2z"/>
              </svg>
            </div>
            <div className={styles.summaryContent}>
              <div className={styles.summaryCount}>{totalObsoletos ?? '—'}</div>
              <div className={styles.summaryLabel}>Reemplazo Requerido</div>
            </div>
          </div>
        </div>
        {/* Equipos Operacionales (puestos no Laboratorios) */}
        <div className={styles.summaryCard}>
          <div className={styles.summaryCardRow}>
            <div className={styles.summaryAccent} />
            <div className={styles.summaryIconPill} aria-hidden>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                <path d="M3 13h2v-2H3v2zm4 0h14v-2H7v2zM3 7h2V5H3v2zm4 0h14V5H7v2zm-4 12h2v-2H3v2zm4 0h14v-2H7v2z" />
              </svg>
            </div>
            <div className={styles.summaryContent}>
              <div className={styles.summaryCount}>{totalOperacionales ?? '—'}</div>
              <div className={styles.summaryLabel}>Equipos Operacionales</div>
            </div>
          </div>
        </div>
        {/* Equipos en Laboratorios */}
        <div className={styles.summaryCard}>
          <div className={styles.summaryCardRow}>
            <div className={styles.summaryAccent} />
            <div className={styles.summaryIconPill} aria-hidden>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                <path d="M7 2h2v8.586l-3.707 3.707a1 1 0 101.414 1.414L10 12.414V22h2v-9.586l3.293 3.293a1 1 0 001.414-1.414L13 10.586V2h-2v6H9V2H7z" />
              </svg>
            </div>
            <div className={styles.summaryContent}>
              <div className={styles.summaryCount}>{totalLabs ?? '—'}</div>
              <div className={styles.summaryLabel}>Equipos en Laboratorios</div>
            </div>
          </div>
        </div>
      </div>
      <div className={styles.columnsRow}>
        {renderColumn('low')}
        {renderColumn('medium')}
        {renderColumn('high')}
      </div>
      <PositionCreateModal
        open={addPosModal.open}
        title="Crear nuevo puesto"
        confirmLabel="Crear"
        cancelLabel="Cancelar"
        onConfirm={handleConfirmAddPosition}
        onCancel={() => setAddPosModal({ open: false, deptId: null })}
      />
      <PromptModal
        open={addDeptModal.open}
        title="Nuevo departamento"
        description="Ingresa el nombre del nuevo departamento"
        placeholder="Ej. Soporte, TI, Redes"
        confirmLabel="Crear"
        cancelLabel="Cancelar"
        onConfirm={handleConfirmAddDept}
        onCancel={() => setAddDeptModal({ open: false, priority: null })}
      />
    </div>
  );
}
