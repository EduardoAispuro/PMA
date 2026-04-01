import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import styles from './DepartmentsPage.module.css';
import { api } from '../../../../lib/api';
import DepartmentCard from '../../../dashboard/components/DepartmentCard/DepartmentCard';
import { PieChart, Pie, Cell, ResponsiveContainer, Sector } from 'recharts';

// Types (lightweight, align with existing shapes)
type Priority = 'low' | 'medium' | 'high';

type Department = {
  id: string;
  nombre: string;
  prioridad?: Priority;
};

type Position = { id: string; nombre?: string; nivel_uso?: 'low' | 'medium' | 'high' };

export default function DepartmentsPage() {
  const [sp, setSp] = useSearchParams();
  const view = (sp.get('view') as 'uso' | 'estado') || 'estado';
  // Sección única (exclusiva): Laboratorios, Stock, Prioridad Alta/Media/Baja
  const section = ((): 'labs' | 'stock' | 'high' | 'medium' | 'low' => {
    const s = sp.get('section');
    if (s === 'labs' || s === 'stock' || s === 'high' || s === 'medium' || s === 'low') return s;
    return 'labs';
  })();

  const [allDepts, setAllDepts] = useState<Department[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Cache of positions per department to supply to DepartmentCard
  const [positionsByDept, setPositionsByDept] = useState<Record<string, Position[]>>({});

  // KPI Mode: 'actual' uses prioridad_categoria; 'hardware' uses prioridad_categoria_hw; 'hardware_biz' uses prioridad_categoria_hw_biz
  const [kpiMode, setKpiMode] = useState<'actual' | 'hardware' | 'hardware_biz'>(() => {
    try {
      const saved = localStorage.getItem('kpiMode');
      if (saved === 'actual' || saved === 'hardware' || saved === 'hardware_biz') return saved as any;
      return 'hardware_biz';
    } catch { return 'hardware_biz'; }
  });

  // Sort states for tables
  const [usoSort, setUsoSort] = useState<{ key: 'serie' | 'equipo' | 'procesador' | 'ram' | 'alm' | 'depto' | 'puesto' | 'usuario'; dir: 'asc' | 'desc' }>({ key: 'serie', dir: 'asc' });
  const [estadoSort, setEstadoSort] = useState<{ key: 'serie' | 'equipo' | 'procesador' | 'ram' | 'alm' | 'depto' | 'puesto' | 'usuario' | 'fecha'; dir: 'asc' | 'desc' }>({ key: 'serie', dir: 'asc' });

  const toggleUsoSort = (key: 'serie' | 'equipo' | 'procesador' | 'ram' | 'alm' | 'depto' | 'puesto' | 'usuario') => {
    setUsoSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }));
  };
  const toggleEstadoSort = (key: 'serie' | 'equipo' | 'procesador' | 'ram' | 'alm' | 'depto' | 'puesto' | 'usuario' | 'fecha') => {
    setEstadoSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }));
  };

  // Compact KPI mode toggle (cycles through: actual -> hardware -> hardware_biz -> actual)
  const toggleKpiMode = () => {
    setKpiMode((m) => {
      const next = m === 'actual' ? 'hardware' : (m === 'hardware' ? 'hardware_biz' : 'actual');
      try { localStorage.setItem('kpiMode', next as any); } catch {}
      return next;
    });
  };

  // Mantener sincronía con cambios de kpiMode realizados desde otras páginas/tabs
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'kpiMode') {
        const v = e.newValue as any;
        if (v === 'actual' || v === 'hardware' || v === 'hardware_biz') {
          setKpiMode(v);
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Data for pie
  const [usageAgg, setUsageAgg] = useState<{ low: number; medium: number; high: number }>({ low: 0, medium: 0, high: 0 });
  const [estadoAgg, setEstadoAgg] = useState<{ optimos: number; porCambiar: number; obsoletos: number }>({ optimos: 0, porCambiar: 0, obsoletos: 0 });
  // Hover state for pie slice highlight
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  // Animated hover expansion control
  const HOVER_EXPAND_MAX = 10; // px of extra outer radius at full hover
  const HOVER_ANIM_MS = 240; // duration for ease-in-out
  const [animIndex, setAnimIndex] = useState<number | null>(null);
  const [hoverAmt, setHoverAmt] = useState(0); // 0..1
  const hoverAnimRef = useRef<number | null>(null);
  const hoverStartRef = useRef<number>(0);
  const hoverFromRef = useRef<number>(0);
  const hoverToRef = useRef<number>(0);

  // Easing function: easeInOutCubic
  const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  // Drive animated hover amount when hover target changes
  useEffect(() => {
    const target = hoveredIndex == null ? 0 : 1;
    const now = performance.now();
    // If hovering a new index, set active index immediately so we can animate in
    if (hoveredIndex != null) {
      setAnimIndex(hoveredIndex);
    }
    // Prepare tween
    hoverStartRef.current = now;
    hoverFromRef.current = hoverAmt;
    hoverToRef.current = target;
    // Cancel previous RAF
    if (hoverAnimRef.current) cancelAnimationFrame(hoverAnimRef.current);
    const step = () => {
      const t = Math.min(1, (performance.now() - hoverStartRef.current) / HOVER_ANIM_MS);
      const v = hoverFromRef.current + (hoverToRef.current - hoverFromRef.current) * easeInOut(t);
      setHoverAmt(v);
      if (t < 1) {
        hoverAnimRef.current = requestAnimationFrame(step);
      } else {
        // If animation finished retracting, clear active index so normal shape renders
        if (hoverToRef.current === 0) setAnimIndex(null);
        hoverAnimRef.current = null;
      }
    };
    hoverAnimRef.current = requestAnimationFrame(step);
    return () => { if (hoverAnimRef.current) cancelAnimationFrame(hoverAnimRef.current); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hoveredIndex]);
  const [selectedUso, setSelectedUso] = useState<null | 'low' | 'medium' | 'high'>(null);
  const [selectedEstado, setSelectedEstado] = useState<null | 'optimos' | 'porCambiar' | 'obsoletos'>(null);
  // Smooth exit animation for tables
  const [hidingUso, setHidingUso] = useState(false);
  const [hidingEstado, setHidingEstado] = useState(false);
  const hideUsoTimerRef = useRef<number | null>(null);
  const hideEstadoTimerRef = useRef<number | null>(null);
  // Loading state for chart recalculation
  const [chartLoading, setChartLoading] = useState<boolean>(false);
  // Seed to force a single re-mount of Pie after each aggregation completes
  const [pieKeySeed, setPieKeySeed] = useState<number>(0);
  // Conjuntos exactos de equipos usados por vista
  const [equiposUso, setEquiposUso] = useState<any[]>([]);
  // Selected departments based on section (priority or group)
  const selectedDepts = useMemo(() => {
    const isPriority = (s: string): s is Priority => (s === 'low' || s === 'medium' || s === 'high');
    if (isPriority(section)) {
      return allDepts.filter(d => (d.prioridad || 'medium') === section);
    }
    const nameMatches = (name?: string) => {
      const n = (name || '').toLowerCase();
      if (section === 'labs') return /laboratorio|laboratorios/.test(n);
      if (section === 'stock') return /stock/.test(n);
      return true;
    };
    return allDepts.filter(d => nameMatches(d.nombre));
  }, [allDepts, section]);
  // Igualación de alturas: medimos solo el card derecho y fijamos la altura del gráfico en px
  const sideCardRef = useRef<HTMLDivElement | null>(null);
  const chartCardRef = useRef<HTMLDivElement | null>(null);
  const chartTitleRef = useRef<HTMLDivElement | null>(null);
  const [chartHeight, setChartHeight] = useState<number>(320);
  // Debounce/guard for height sync
  const lastSetHeight = useRef<number | null>(null);
  const rafId = useRef<number | null>(null);

  // Load departments and aggregate by current selection
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true); setError(null);
      try {
        const depts = await api.departamentos.list();
        if (cancelled) return;
        setAllDepts(Array.isArray(depts) ? depts : []);
      } catch (e: any) {
        if (!cancelled) setError(e?.message || 'Error al cargar departamentos');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Aggregate according to view (initial load or when switching view)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setChartLoading(true);
      const start = Date.now();
      const selected = selectedDepts;

      if (view === 'uso') {
        // Aggregate por equipo según nivel_uso del puesto al que pertenece
        try {
          const equipos = await api.equipos.list();
          if (section === 'stock') {
            const filtered = (equipos || []).filter((e: any) => !e.position_id);
            const counts = { low: 0, medium: filtered.length, high: 0 };
            if (!cancelled) { setUsageAgg(counts); setEquiposUso(filtered); }
          } else {
            // Asegurar posiciones de los departamentos seleccionados
            const ensuredPositions: Record<string, Position[]> = {};
            await Promise.all(selected.map(async (d) => {
              try {
                const list = await api.positions.list(d.id);
                ensuredPositions[d.id] = (list || []) as Position[];
              } catch {
                ensuredPositions[d.id] = [];
              }
            }));
            // Mapa de positionId -> nivel
            const posNivel = new Map<string, 'low'|'medium'|'high'>();
            const posIdSet = new Set<string>();
            for (const d of selected) {
              const list = ensuredPositions[d.id] || [];
              for (const p of list) {
                const id = String(p.id);
                posIdSet.add(id);
                posNivel.set(id, (p.nivel_uso || 'medium') as 'low'|'medium'|'high');
              }
            }
            const filtered = (equipos || []).filter((e: any) => e.position_id && posIdSet.has(String(e.position_id)));
            const counts = { low: 0, medium: 0, high: 0 } as { low: number; medium: number; high: number };
            for (const e of filtered) {
              const k = posNivel.get(String(e.position_id)) || 'medium';
              counts[k] += 1;
            }
            if (!cancelled) { setUsageAgg(counts); setEquiposUso(filtered); }
          }
        } catch (e) {
          if (!cancelled) { setUsageAgg({ low: 0, medium: 0, high: 0 }); setEquiposUso([]); }
        }
      } else {
        // Estado por categorías desde backend según KPI Mode
        try {
          // Asegurar posiciones para los departamentos seleccionados (evitar carrera con el efecto que las carga aparte)
          const equipos = await api.equipos.list();
          let optimos = 0, porCambiar = 0, obsoletos = 0;
          const now = new Date();
          const monthsBetween = (fromIso?: string | null) => {
            if (!fromIso) return null;
            const from = new Date(fromIso);
            if (isNaN(from.getTime())) return null;
            const years = now.getFullYear() - from.getFullYear();
            const months = years * 12 + (now.getMonth() - from.getMonth());
            return Math.max(0, months);
          };
          let equiposFiltrados: any[] = [];
          if (section === 'stock') {
            equiposFiltrados = (equipos || []).filter((e: any) => !e.position_id);
          } else {
            const ensuredPositions: Record<string, Position[]> = {};
            await Promise.all(selected.map(async (d) => {
              const cached = positionsByDept[d.id];
              if (cached && cached.length >= 0) {
                ensuredPositions[d.id] = cached;
                return;
              }
              try {
                const list = await api.positions.list(d.id);
                ensuredPositions[d.id] = (list || []) as Position[];
              } catch {
                ensuredPositions[d.id] = [];
              }
            }));
            const posIdSet = new Set<string>();
            for (const d of selected) {
              const list = ensuredPositions[d.id] || [];
              list.forEach(p => posIdSet.add(String(p.id)));
            }
            equiposFiltrados = (equipos || []).filter((e: any) => e.position_id && posIdSet.has(String(e.position_id)));
          }
          const pickCat = (it: any): string => {
            if (kpiMode === 'hardware') return (it?.prioridad_categoria_hw ?? it?.prioridad_categoria ?? '');
            if (kpiMode === 'hardware_biz') return (it?.prioridad_categoria_hw_biz ?? it?.prioridad_categoria ?? '');
            return (it?.prioridad_categoria ?? '');
          };
          for (const e of equiposFiltrados) {
            const cat = pickCat(e);
            if (cat === 'optimo') { optimos += 1; continue; }
            if (cat === 'por_cambiar_pronto') { porCambiar += 1; continue; }
            if (cat === 'obsoleto') { obsoletos += 1; continue; }
            // Fallback heurístico si no hay categorías del backend
            const vida: number | null = (typeof e.vida_util_meses === 'number') ? e.vida_util_meses : (e.vida_util_meses ? Number(e.vida_util_meses) : null);
            const trans = monthsBetween(e.fecha_compra as any);
            if (!vida || vida <= 0 || trans === null) { porCambiar += 1; continue; }
            const restante = Math.max(0, vida - trans);
            const pct = vida > 0 ? (restante / vida) : 0;
            if (pct >= 0.6) optimos += 1;
            else if (pct >= 0.2) porCambiar += 1;
            else obsoletos += 1;
          }
          if (!cancelled) { setEstadoAgg({ optimos, porCambiar, obsoletos }); setEquiposEstado(equiposFiltrados); }
        } catch (e) {
          if (!cancelled) { setEstadoAgg({ optimos: 0, porCambiar: 0, obsoletos: 0 }); setEquiposEstado([]); }
        }
      }
      // enforce a minimal spinner visibility so the user perceives loading
      const MIN_SPINNER_MS = 400;
      const elapsed = Date.now() - start;
      const waitMs = Math.max(0, MIN_SPINNER_MS - elapsed);
      if (waitMs > 0) {
        await new Promise(res => setTimeout(res, waitMs));
      }
      if (!cancelled) setChartLoading(false);
    })();
    return () => { cancelled = true; };
  }, [allDepts, section, view, positionsByDept, kpiMode]);

  // When loading finishes, bump key seed to remount Pie and replay entry animation once
  useEffect(() => {
    if (!chartLoading) {
      setPieKeySeed((s) => s + 1);
    }
  }, [chartLoading]);

  // One-way sync: observar únicamente el card derecho para calcular la altura interna del gráfico
  useEffect(() => {
    const rightEl = sideCardRef.current;
    if (!rightEl || typeof ResizeObserver === 'undefined') return;
    const recalcNow = () => {
      const rect = rightEl.getBoundingClientRect();
      const hRight = Math.max(0, Math.round(rect.height));
      const cardEl = chartCardRef.current;
      const titleEl = chartTitleRef.current;
      if (!cardEl || !titleEl) {
        const fallback = hRight > 0 && hRight < 4000 ? Math.max(300, hRight) : 387;
        if (lastSetHeight.current === null || Math.abs((lastSetHeight.current ?? 0) - fallback) > 2) {
          lastSetHeight.current = fallback;
          setChartHeight(fallback);
        }
        return;
      }
      const csCard = getComputedStyle(cardEl);
      const padV = parseFloat(csCard.paddingTop || '0') + parseFloat(csCard.paddingBottom || '0');
      const titleBox = titleEl.getBoundingClientRect().height;
      const csTitle = getComputedStyle(titleEl);
      const titleMb = parseFloat(csTitle.marginBottom || '0');
      const availableRaw = Math.round(hRight - (padV + titleBox + titleMb));
      const available = Math.max(300, Math.min(2000, availableRaw));
      const next = Number.isFinite(available) ? available : 387;
      if (lastSetHeight.current === null || Math.abs((lastSetHeight.current ?? 0) - next) > 2) {
        lastSetHeight.current = next;
        setChartHeight(next);
      }
    };
    const recalc = () => {
      if (rafId.current) cancelAnimationFrame(rafId.current);
      rafId.current = requestAnimationFrame(() => {
        recalcNow();
      });
    };
    const ro = new ResizeObserver(() => recalc());
    ro.observe(rightEl);
    recalc();
    const onWinResize = () => recalc();
    window.addEventListener('resize', onWinResize);
    return () => { if (rafId.current) cancelAnimationFrame(rafId.current); ro.disconnect(); window.removeEventListener('resize', onWinResize); };
  }, [section, view, selectedDepts.length]);



  // Load positions for selected departments (to render inside DepartmentCard)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const ids = selectedDepts.map(d => d.id);
        await Promise.all(ids.map(async (id) => {
          try {
            const list = await api.positions.list(id);
            if (!cancelled) {
              setPositionsByDept(prev => ({ ...prev, [id]: list as Position[] }));
            }
          } catch {}
        }));
      } catch {}
    })();
    return () => { cancelled = true; };
  }, [selectedDepts]);

  // Real-time update of usage pie when positions change locally (no reload)
  useEffect(() => {
    if (view !== 'uso') return;
    if (section === 'stock') {
      setUsageAgg({ low: 0, medium: equiposUso.length, high: 0 });
      return;
    }
    // Recalcular sobre el mismo conjunto de equipos que ve la tabla (equiposUso) pero con el nivel del puesto actualizado
    const posNivel = new Map<string, 'low'|'medium'|'high'>();
    for (const d of selectedDepts) {
      const list = positionsByDept[d.id] || [];
      for (const p of list) posNivel.set(String(p.id), (p.nivel_uso || 'medium') as 'low'|'medium'|'high');
    }
    const counts = { low: 0, medium: 0, high: 0 } as { low: number; medium: number; high: number };
    for (const e of equiposUso) {
      const k = posNivel.get(String(e.position_id)) || 'medium';
      counts[k] += 1;
    }
    setUsageAgg(counts);
  }, [positionsByDept, selectedDepts, view, equiposUso, section]);

  // Actions required by DepartmentCard
  const editDept = async (id: string, nombre: string) => {
    try {
      await api.departamentos.update(id, { nombre });
      setAllDepts((arr) => arr.map(d => d.id === id ? { ...d, nombre } : d));
    } catch (e) {
      // silent; could show toast if we add provider here
      console.error('No se pudo actualizar el nombre del departamento');
    }
  };
  const deleteDept = async (id: string) => {
    try {
      await api.departamentos.delete(id);
      setAllDepts((arr) => arr.filter(d => d.id !== id));
    } catch (e) {
      console.error('No se pudo eliminar el departamento');
    }
  };
  const addPosition = async (deptId: string) => {
    const nombre = window.prompt('Nombre del puesto nuevo');
    if (!nombre) return;
    try {
      await api.positions.create({ department_id: deptId, nombre });
      // Refresh local cache for this department
      try {
        const list = await api.positions.list(deptId);
        setPositionsByDept(prev => ({ ...prev, [deptId]: list as Position[] }));
      } catch {}
    } catch (e) {
      console.error('No se pudo crear el puesto');
    }
  };

  const updatePosition = async (positionId: string, patch: Partial<{ nombre: string; nivel_uso: 'low' | 'medium' | 'high' }>) => {
    try {
      await api.positions.update(positionId, patch);
      // Find owning department to refresh its positions
      const owner = Object.entries(positionsByDept).find(([, arr]) => arr?.some(p => p.id === positionId));
      const deptId = owner?.[0];
      if (deptId) {
        try {
          const list = await api.positions.list(deptId);
          setPositionsByDept(prev => ({ ...prev, [deptId]: list as Position[] }));
        } catch {}
      }
    } catch (e) {
      console.error('No se pudo actualizar el puesto');
    }
  };

  const COLORS_USO = ['#22c55e', '#f59e0b', '#ef4444']; // low green, medium orange, high red
  const DATA_USO = useMemo(() => ([
    { name: 'Uso bajo', value: usageAgg.low },
    { name: 'Uso medio', value: usageAgg.medium },
    { name: 'Uso alto', value: usageAgg.high },
  ]), [usageAgg.low, usageAgg.medium, usageAgg.high]);

  const COLORS_ESTADO = ['#22c55e', '#f59e0b', '#ef4444'];
  const DATA_ESTADO = useMemo(() => ([
    { name: 'Óptimos', value: estadoAgg.optimos },
    { name: 'Por cambiar', value: estadoAgg.porCambiar },
    { name: 'Reemplazo Requerido', value: estadoAgg.obsoletos },
  ]), [estadoAgg.optimos, estadoAgg.porCambiar, estadoAgg.obsoletos]);
  const CHART_DATA = useMemo(() => {
    const arr = (view === 'uso' ? DATA_USO : DATA_ESTADO) || [];
    // asegurar shape estable: siempre un array de 3 elementos con number
    return Array.isArray(arr) && arr.length === 3
      ? arr.map((d) => ({ ...d, value: Number(d.value || 0) }))
      : [
          { name: view === 'uso' ? 'Uso bajo' : 'Óptimos', value: 0 },
          { name: view === 'uso' ? 'Uso medio' : 'Por cambiar', value: 0 },
          { name: view === 'uso' ? 'Uso alto' : 'Reemplazo Requerido', value: 0 },
        ];
  }, [view, DATA_USO, DATA_ESTADO]);
  const totalUso = useMemo(() => usageAgg.low + usageAgg.medium + usageAgg.high, [usageAgg.low, usageAgg.medium, usageAgg.high]);
  const totalEstado = useMemo(() => estadoAgg.optimos + estadoAgg.porCambiar + estadoAgg.obsoletos, [estadoAgg.optimos, estadoAgg.porCambiar, estadoAgg.obsoletos]);
  const totalActual = useMemo(() => (view === 'uso' ? totalUso : totalEstado), [view, totalUso, totalEstado]);
  // Animation relies on built-in transitions; no keys needed
  const hoverExpandPx = Math.round(HOVER_EXPAND_MAX * hoverAmt);
  const renderActiveShape = (props: any) => (
    <Sector {...props} outerRadius={(props.outerRadius || 0) + hoverExpandPx} />
  );

  // Custom label to reduce overlap aggressively
  const RADIAN = Math.PI / 180;

  const renderPieLabel = (props: any) => {
    const { cx, cy, midAngle: midAngleIn, outerRadius, percent: percentIn, index, fill, payload } = props || {};
    // Compute percent robustly even when Recharts doesn't pass it (e.g., value=0)
    let percent = percentIn as number | undefined;
    if (percent == null && Array.isArray(CHART_DATA) && typeof index === 'number' && totalActual > 0) {
      const val = Number((CHART_DATA[index] as any)?.value || 0);
      percent = val / totalActual;
    }
    const pct = Math.round(((percent || 0) * 100));
    // Fallback midAngle to avoid undefined when slice angle is 0
    const midAngle = (typeof midAngleIn === 'number' ? midAngleIn : (index != null ? (index * 120 + 60) : 0));
    const offset = 22; // distance outside the arc
    const r = (outerRadius ?? 0) + offset;
    const x = (cx ?? 0) + r * Math.cos(-midAngle * RADIAN);
    const y = (cy ?? 0) + r * Math.sin(-midAngle * RADIAN);
    const name = (payload && payload.name) ? String(payload.name) : '';
    const rawVal = (payload && (payload as any).value) != null
      ? Number((payload as any).value)
      : (Array.isArray(CHART_DATA) && typeof index === 'number' ? Number((CHART_DATA[index] as any)?.value || 0) : 0);
    const text = name ? `${name} ${rawVal} - ${pct}%` : `${rawVal} - ${pct}%`;
    const padX = 8;
    const estCharW = 7.2; // approximate character width for .8rem
    const w = Math.max(56, text.length * estCharW + padX * 2);
    const h = 24; // chip height
    // Clamp chip center within SVG bounds (approx width/height via cx, cy since center is 50%)
    const svgW = (cx ?? 0) * 2;
    const svgH = (cy ?? 0) * 2;
    const margin = 6; // minimal padding from edges
    const halfW = w / 2;
    const halfH = h / 2;
    const xClamped = Math.min(Math.max(x, halfW + margin), svgW - halfW - margin);
    const yClamped = Math.min(Math.max(y, halfH + margin), svgH - halfH - margin);
    const tx = xClamped - halfW;
    const ty = yClamped - halfH;
    const color = fill || '#111';
    // draw a small connector line from arc to chip
    const r0 = (outerRadius ?? 0) + 6;
    const x0 = (cx ?? 0) + r0 * Math.cos(-midAngle * RADIAN);
    const y0 = (cy ?? 0) + r0 * Math.sin(-midAngle * RADIAN);
    const x1 = (cx ?? 0) + ((outerRadius ?? 0) + 16) * Math.cos(-midAngle * RADIAN);
    const y1 = (cy ?? 0) + ((outerRadius ?? 0) + 16) * Math.sin(-midAngle * RADIAN);
    // draw toward the clamped chip center
    const t = 0.85;
    const x2 = x1 + (xClamped - x1) * t;
    const y2 = y1 + (yClamped - y1) * t;
    return (
      <g>
        <line x1={x0} y1={y0} x2={x2} y2={y2} stroke="#9ca3af" strokeWidth={1} />
        <rect x={tx} y={ty} width={w} height={h} rx={12} ry={12} fill="#fff" stroke={color} strokeWidth={1} />
        <text x={xClamped} y={yClamped + 1} fill={color} textAnchor="middle" dominantBaseline="central" style={{ fontSize: '.8rem', fontWeight: 700 }}>
          {text}
        </text>
      </g>
    );
  };

  

  // Helper to compute months between two dates
  const monthsBetween = (fromIso?: string | null, to: Date = new Date()) => {
    if (!fromIso) return null;
    const from = new Date(fromIso);
    if (isNaN(from.getTime())) return null;
    const years = to.getFullYear() - from.getFullYear();
    const months = years * 12 + (to.getMonth() - from.getMonth());
    return Math.max(0, months);
  };

  const [equiposEstado, setEquiposEstado] = useState<any[]>([]);
  const [usersById, setUsersById] = useState<Record<string, string>>({});
  

  // Load users once (used by Estado y Uso)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (Object.keys(usersById).length > 0) return; // already loaded
        const list = await api.usuarios.list();
        if (cancelled) return;
        const map: Record<string, string> = {};
        for (const u of (list || [])) {
          if (u && u.id) map[String(u.id)] = u.nombre || String(u.id);
        }
        setUsersById(map);
      } catch {
        if (!cancelled) setUsersById({});
      }
    })();
    return () => { cancelled = true; };
  }, [usersById]);

  

  // Rows for the table in Uso view (per-equipment)
  const usageRows = useMemo(() => {
    if (view !== 'uso' || !selectedUso) return [] as Array<{ serie: string; depto: string; puesto: string; usuario: string; nivel: 'low'|'medium'|'high'; equipo: string; procesador: string; ram_gb: string; almacenamiento: string }>;
    // Build maps for quick lookup
    const posInfo = new Map<string, { depto: string; puesto: string; nivel: 'low'|'medium'|'high' }>();
    for (const d of selectedDepts) {
      const list = positionsByDept[d.id] ?? [];
      for (const p of list) {
        const nivel = (p.nivel_uso || 'medium') as 'low'|'medium'|'high';
        posInfo.set(String(p.id), { depto: d.nombre, puesto: p.nombre || String(p.id), nivel });
      }
    }
    const rows: Array<{ serie: string; depto: string; puesto: string; usuario: string; nivel: 'low'|'medium'|'high'; equipo: string; procesador: string; ram_gb: string; almacenamiento: string }> = [];
    // Usar exactamente los equipos considerados para el agregado de 'uso'
    for (const e of equiposUso) {
      const posId = e.position_id ? String(e.position_id) : null;
      if (!posId && section === 'stock') {
        // Todos los de stock se consideran 'medium' por defecto
        if (selectedUso !== 'medium') continue;
        const usuarioName = e.usuario_id ? (usersById[String(e.usuario_id)] || String(e.usuario_id)) : '-';
        const tipo = e.tipo ? String(e.tipo).toLowerCase() : '';
        const equipo = tipo === 'laptop' ? 'Laptop' : tipo === 'pc' ? 'PC' : tipo === 'mac' ? 'Mac' : tipo ? tipo.charAt(0).toUpperCase() + tipo.slice(1) : '—';
        const proc = e.procesador ? String(e.procesador) : '—';
        const ramNum = (typeof e.memoria_ram_gb === 'number' ? e.memoria_ram_gb : (e.memoria_ram_gb ? Number(e.memoria_ram_gb) : null));
        const ramStr = (ramNum != null && !isNaN(ramNum)) ? `${ramNum} GB` : '—';
        const st = e.almacenamiento_tipo ? String(e.almacenamiento_tipo).toUpperCase() : '—';
        rows.push({
          serie: e.numero_serie || String(e.id),
          depto: 'Stock',
          puesto: '-',
          usuario: usuarioName,
          nivel: 'medium',
          equipo,
          procesador: proc,
          ram_gb: ramStr,
          almacenamiento: st,
        });
        continue;
      }
      if (!posId) continue;
      const info = posInfo.get(posId);
      if (!info) continue;
      if (info.nivel !== selectedUso) continue;
      const usuarioName = e.usuario_id ? (usersById[String(e.usuario_id)] || String(e.usuario_id)) : '-';
      const tipo = e.tipo ? String(e.tipo).toLowerCase() : '';
      const equipo = tipo === 'laptop' ? 'Laptop' : tipo === 'pc' ? 'PC' : tipo === 'mac' ? 'Mac' : tipo ? tipo.charAt(0).toUpperCase() + tipo.slice(1) : '—';
      const proc = e.procesador ? String(e.procesador) : '—';
      const ramNum = (typeof e.memoria_ram_gb === 'number' ? e.memoria_ram_gb : (e.memoria_ram_gb ? Number(e.memoria_ram_gb) : null));
      const ramStr = (ramNum != null && !isNaN(ramNum)) ? `${ramNum} GB` : '—';
      const st = e.almacenamiento_tipo ? String(e.almacenamiento_tipo).toUpperCase() : '—';
      rows.push({
        serie: e.numero_serie || String(e.id),
        depto: info.depto,
        puesto: info.puesto,
        usuario: usuarioName,
        nivel: info.nivel,
        equipo,
        procesador: proc,
        ram_gb: ramStr,
        almacenamiento: st,
      });
    }
    return rows;
  }, [equiposUso, positionsByDept, selectedDepts, selectedUso, usersById, view, section]);

  // Sorted views
  const sortedUsageRows = useMemo(() => {
    const rows = Array.isArray(usageRows) ? [...usageRows] : [];
    const dirMul = usoSort.dir === 'asc' ? 1 : -1;
    rows.sort((a, b) => {
      const key = usoSort.key;
      if (key === 'ram') {
        const ra = parseInt(String(a.ram_gb).replace(/[^0-9]/g, '') || '0', 10);
        const rb = parseInt(String(b.ram_gb).replace(/[^0-9]/g, '') || '0', 10);
        return (ra - rb) * dirMul;
      }
      const va = key === 'alm' ? String(a.almacenamiento) : key === 'procesador' ? String(a.procesador) : key === 'depto' ? String(a.depto) : key === 'puesto' ? String(a.puesto) : key === 'usuario' ? String(a.usuario) : key === 'serie' ? String(a.serie) : String(a.equipo);
      const vb = key === 'alm' ? String(b.almacenamiento) : key === 'procesador' ? String(b.procesador) : key === 'depto' ? String(b.depto) : key === 'puesto' ? String(b.puesto) : key === 'usuario' ? String(b.usuario) : key === 'serie' ? String(b.serie) : String(b.equipo);
      return va.localeCompare(vb) * dirMul;
    });
    return rows;
  }, [usageRows, usoSort]);

  // Rows for estado table with time to next category
  const estadoRows = useMemo(() => {
    if (view !== 'estado' || !selectedEstado) return [] as Array<{ serie: string; depto: string; puesto: string; usuario: string; fecha: string; tiempo: string; tiempoPasado?: string; equipo: string; procesador: string; ram_gb: string; almacenamiento: string }>;
    // Map position id to dept/puesto names
    const posToNames = new Map<string, { depto: string; puesto: string }>();
    for (const d of selectedDepts) {
      const list = positionsByDept[d.id] || [];
      for (const p of list) posToNames.set(String(p.id), { depto: d.nombre, puesto: p.nombre || String(p.id) });
    }
    const fmtTiempo = (m: number | null) => {
      if (m == null) return 'N/D';
      if (m <= 0) return '0 meses';
      const años = Math.floor(m / 12);
      const meses = m % 12;
      const parts: string[] = [];
      if (años > 0) parts.push(`${años} ${años === 1 ? 'año' : 'años'}`);
      if (meses > 0) parts.push(`${meses} ${meses === 1 ? 'mes' : 'meses'}`);
      return parts.join(' ');
    };
    const rows: Array<{ serie: string; depto: string; puesto: string; usuario: string; fecha: string; tiempo: string; tiempoPasado?: string; equipo: string; procesador: string; ram_gb: string; almacenamiento: string }> = [];
    for (const e of equiposEstado) {
      const vida: number | null = (typeof e.vida_util_meses === 'number') ? e.vida_util_meses : (e.vida_util_meses ? Number(e.vida_util_meses) : null);
      const trans = monthsBetween(e.fecha_compra);
      const posId = e.position_id ? String(e.position_id) : null;
      const names = posId ? posToNames.get(posId) : undefined;
      const serie = e.numero_serie || String(e.id);
      const usuarioName = e.usuario_id ? (usersById[String(e.usuario_id)] || String(e.usuario_id)) : '-';
      // Specs visibles
      const tipo = e.tipo ? String(e.tipo).toLowerCase() : '';
      const equipo = tipo === 'laptop' ? 'Laptop' : tipo === 'pc' ? 'PC' : tipo === 'mac' ? 'Mac' : tipo ? tipo.charAt(0).toUpperCase() + tipo.slice(1) : '—';
      const proc = e.procesador ? String(e.procesador) : '—';
      const ramNum = (typeof e.memoria_ram_gb === 'number' ? e.memoria_ram_gb : (e.memoria_ram_gb ? Number(e.memoria_ram_gb) : null));
      const ramStr = (ramNum != null && !isNaN(ramNum)) ? `${ramNum} GB` : '—';
      const st = e.almacenamiento_tipo ? String(e.almacenamiento_tipo).toUpperCase() : '—';

      // Determinar categoría actual del equipo usando primero la categoría del backend según KPI Mode
      let current: 'optimos' | 'porCambiar' | 'obsoletos' | null = null;
      const pickCat = (it: any): string => {
        if (kpiMode === 'hardware') return (it?.prioridad_categoria_hw ?? it?.prioridad_categoria ?? '');
        if (kpiMode === 'hardware_biz') return (it?.prioridad_categoria_hw_biz ?? it?.prioridad_categoria ?? '');
        return (it?.prioridad_categoria ?? '');
      };
      const catBackend: string | undefined = pickCat(e);
      if (catBackend === 'optimo') current = 'optimos';
      else if (catBackend === 'por_cambiar_pronto') current = 'porCambiar';
      else if (catBackend === 'obsoleto') current = 'obsoletos';
      else if (vida && vida > 0 && trans != null) {
        // Fallback heurístico igual al del agregado
        const restante = Math.max(0, vida - trans);
        const pct = restante / vida;
        if (pct >= 0.6) current = 'optimos';
        else if (pct >= 0.2) current = 'porCambiar';
        else current = 'obsoletos';
      } else {
        // Si no hay datos suficientes (vida/trans) y tampoco categoría backend, contamos como 'porCambiar' como en el agregado
        current = 'porCambiar';
      }

      // Si no pertenece al segmento seleccionado, saltar
      if (current !== selectedEstado) continue;

      // Calcular tiempo para la siguiente categoría dependiendo de la actual
      let monthsToNext: number | null = null;
      let monthsOverdue: number | null = null;
      if (vida && vida > 0 && trans != null) {
        if (current === 'optimos') {
          // Pasa a "Por cambiar" cuando transcurridos >= 40% de la vida útil
          monthsToNext = Math.ceil(Math.max(0, vida * 0.4 - trans));
        } else if (current === 'porCambiar') {
          // Pasa a "Obsoleto" cuando transcurridos >= 80% de la vida útil
          monthsToNext = Math.ceil(Math.max(0, vida * 0.8 - trans));
        } else {
          monthsToNext = 0; // obsoletos ya está en última categoría
          // Calcular cuánto tiempo lleva en estado obsoleto (trans - 80% de vida útil)
          const threshold = Math.ceil(vida * 0.8);
          monthsOverdue = Math.max(0, (trans as number) - threshold);
        }
      }

      const fecha = e.fecha_compra ? (() => { const d = new Date(e.fecha_compra); return isNaN(d.getTime()) ? String(e.fecha_compra) : d.toLocaleDateString(); })() : 'N/D';
      rows.push({
        serie,
        depto: names?.depto || '-',
        puesto: names?.puesto || '-',
        usuario: usuarioName,
        equipo,
        procesador: proc,
        ram_gb: ramStr,
        almacenamiento: st,
        fecha,
        tiempo: fmtTiempo(monthsToNext),
        tiempoPasado: current === 'obsoletos' ? fmtTiempo(monthsOverdue) : undefined,
      });
    }
    return rows;
  }, [equiposEstado, positionsByDept, selectedDepts, selectedEstado, view, usersById, kpiMode]);

  const sortedEstadoRows = useMemo(() => {
    const rows = Array.isArray(estadoRows) ? [...estadoRows] : [];
    const dirMul = estadoSort.dir === 'asc' ? 1 : -1;
    rows.sort((a, b) => {
      const key = estadoSort.key;
      if (key === 'ram') {
        const ra = parseInt(String(a.ram_gb).replace(/[^0-9]/g, '') || '0', 10);
        const rb = parseInt(String(b.ram_gb).replace(/[^0-9]/g, '') || '0', 10);
        return (ra - rb) * dirMul;
      }
      if (key === 'fecha') {
        const ta = Date.parse(String(a.fecha)) || 0;
        const tb = Date.parse(String(b.fecha)) || 0;
        return (ta - tb) * dirMul;
      }
      const va = key === 'alm' ? String(a.almacenamiento) : key === 'procesador' ? String(a.procesador) : key === 'depto' ? String(a.depto) : key === 'puesto' ? String(a.puesto) : key === 'usuario' ? String(a.usuario) : key === 'serie' ? String(a.serie) : String(a.equipo);
      const vb = key === 'alm' ? String(b.almacenamiento) : key === 'procesador' ? String(b.procesador) : key === 'depto' ? String(b.depto) : key === 'puesto' ? String(b.puesto) : key === 'usuario' ? String(b.usuario) : key === 'serie' ? String(b.serie) : String(b.equipo);
      return va.localeCompare(vb) * dirMul;
    });
    return rows;
  }, [estadoRows, estadoSort]);

  const sortArrow = (active: boolean, dir: 'asc' | 'desc') => active ? (dir === 'asc' ? ' ▲' : ' ▼') : '';

  const onChangeSection = (s: 'labs' | 'stock' | 'high' | 'medium' | 'low') => {
    const next = new URLSearchParams(sp);
    next.set('section', s);
    // Limpiar legacy params si existían
    next.delete('priority');
    next.delete('group');
    setSp(next, { replace: true });
    // cancel any pending hide timers
    if (hideUsoTimerRef.current) { clearTimeout(hideUsoTimerRef.current); hideUsoTimerRef.current = null; }
    if (hideEstadoTimerRef.current) { clearTimeout(hideEstadoTimerRef.current); hideEstadoTimerRef.current = null; }
    setHidingUso(false);
    setHidingEstado(false);
    setSelectedUso(null);
    setSelectedEstado(null);
  };
  const onChangeView = (v: 'uso' | 'estado') => {
    const next = new URLSearchParams(sp);
    next.set('view', v);
    setSp(next, { replace: true });
    if (hideUsoTimerRef.current) { clearTimeout(hideUsoTimerRef.current); hideUsoTimerRef.current = null; }
    if (hideEstadoTimerRef.current) { clearTimeout(hideEstadoTimerRef.current); hideEstadoTimerRef.current = null; }
    setHidingUso(false);
    setHidingEstado(false);
    setSelectedUso(null);
    setSelectedEstado(null);
    setHoveredIndex(null);
  };

  return (
    <div className={styles.grid}>
      <div className={styles.headerRow}>
        <div className={styles.title}>Departamentos</div>
        <div className={styles.controls}>
          <div className={`${styles.segment} ${styles.switch}`} data-segment="section" role="tablist" aria-label="Seleccionar sección">
            <button data-value="labs" role="tab" aria-selected={section === 'labs'} className={section === 'labs' ? 'active' : ''} onClick={() => onChangeSection('labs')}>Laboratorios</button>
            <button data-value="stock" role="tab" aria-selected={section === 'stock'} className={section === 'stock' ? 'active' : ''} onClick={() => onChangeSection('stock')}>Stock</button>
            <button data-value="high" role="tab" aria-selected={section === 'high'} className={section === 'high' ? 'active' : ''} onClick={() => onChangeSection('high')}>Prioridad Alta</button>
            <button data-value="medium" role="tab" aria-selected={section === 'medium'} className={section === 'medium' ? 'active' : ''} onClick={() => onChangeSection('medium')}>Prioridad Media</button>
            <button data-value="low" role="tab" aria-selected={section === 'low'} className={section === 'low' ? 'active' : ''} onClick={() => onChangeSection('low')}>Prioridad Baja</button>
          </div>
          <div className={styles.switch} data-segment="view" aria-label="Ver por">
            <span>Ver por:</span>
            <button data-value="uso" className={view === 'uso' ? 'active' : ''} onClick={() => onChangeView('uso')}>Uso</button>
            <button data-value="estado" className={view === 'estado' ? 'active' : ''} onClick={() => onChangeView('estado')}>Estado</button>
          </div>
          {view === 'estado' && (
            <div className={styles.switch} data-segment="kpi" aria-label="Modo KPI" style={{ gap: '.35rem' }}>
              <span style={{ fontSize: '.85rem' }}>Modo KPI:</span>
              <button style={{ padding: '.18rem .38rem', fontSize: '.8rem' }} className={kpiMode === 'actual' ? 'active' : ''} onClick={() => { setKpiMode('actual'); try { localStorage.setItem('kpiMode', 'actual'); } catch {} }}>Actual</button>
              <button style={{ padding: '.18rem .38rem', fontSize: '.8rem' }} className={kpiMode === 'hardware' ? 'active' : ''} onClick={() => { setKpiMode('hardware'); try { localStorage.setItem('kpiMode', 'hardware'); } catch {} }}>Hardware</button>
              <button style={{ padding: '.18rem .38rem', fontSize: '.8rem' }} className={kpiMode === 'hardware_biz' ? 'active' : ''} onClick={() => { setKpiMode('hardware_biz'); try { localStorage.setItem('kpiMode', 'hardware_biz'); } catch {} }}>Hardware+Negocio</button>
              <button
                onClick={toggleKpiMode}
                title="Cambiar modo de KPI"
                aria-label="Cambiar modo de KPI"
                style={{ padding: '.14rem .34rem', fontSize: '.85rem', lineHeight: 1, borderRadius: 6 }}
              >⇄</button>
            </div>
          )}
        </div>
        {view === 'estado' && (
          <div className={`${styles.card} ${styles.fullRow}`}>
            <div className={styles.kpiContainer}>
              {chartLoading && (
                <div className={styles.chartOverlay} aria-live="polite" aria-busy="true">
                  <div className={styles.spinner} role="status" aria-label="Actualizando métricas">
                    <span className="sr-only">Cargando…</span>
                  </div>
                </div>
              )}
              <div className={styles.kpis}>
                <div className={styles.kpi}>
                  <div className={styles.kpiTitle}>
                    <span className={styles.kpiBadge} style={{ background: '#22c55e' }} />
                    Equipos en Estado Óptimo
                  </div>
                  <div className={styles.kpiValue}>{estadoAgg.optimos}</div>
                </div>
                <div className={styles.kpi}>
                  <div className={styles.kpiTitle}>
                    <span className={styles.kpiBadge} style={{ background: '#f59e0b' }} />
                    Por Cambiar Pronto
                  </div>
                  <div className={styles.kpiValue}>{estadoAgg.porCambiar}</div>
                </div>
                <div className={styles.kpi}>
                  <div className={styles.kpiTitle}>
                    <span className={styles.kpiBadge} style={{ background: '#ef4444' }} />
                    Reemplazo Requerido
                  </div>
                  <div className={styles.kpiValue}>{estadoAgg.obsoletos}</div>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className={styles.content}>
        <div ref={chartCardRef} className={`${styles.card} ${styles.cardTight} ${styles.cardEmphasis} ${styles.chartCard}`} style={{ marginBottom: 'var(--space-3)' }}>
          <div ref={chartTitleRef} className={styles.cardTitle}>{view === 'uso' ? 'Distribución por nivel de uso' : 'Distribución por estado'}</div>
          <div className={styles.chartContainer} style={{ width: '100%', height: chartHeight, position: 'relative' }}>
            <ResponsiveContainer>
              <PieChart>
                <Pie
                  key={`pie:${view}:${section}:${pieKeySeed}`}
                  data={CHART_DATA}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={133}
                  innerRadius={82}
                  label={renderPieLabel}
                  labelLine={false}
                  paddingAngle={2}
                  minAngle={3}
                  isAnimationActive
                  animationBegin={0}
                  animationDuration={800}
                  animationEasing="ease-in-out"
                  activeIndex={animIndex == null ? undefined : animIndex}
                  activeShape={animIndex == null ? undefined : renderActiveShape}
                  onMouseEnter={(_, index) => { if (CHART_DATA && CHART_DATA.length) setHoveredIndex(index); }}
                  onMouseLeave={() => setHoveredIndex(null)}
                  onClick={(_, index) => {
                    if (view === 'uso') {
                      const key = (['low','medium','high'] as const)[index % 3];
                      setSelectedUso(prev => {
                        if (prev === key) {
                          // trigger exit animation then clear
                          if (hideUsoTimerRef.current) clearTimeout(hideUsoTimerRef.current);
                          setHidingUso(true);
                          hideUsoTimerRef.current = window.setTimeout(() => {
                            setSelectedUso(null);
                            setHidingUso(false);
                            hideUsoTimerRef.current = null;
                          }, 220); // match CSS .disappear duration
                          return prev; // keep selected during animation
                        }
                        // switching to new selection
                        setHidingUso(false);
                        return key;
                      });
                    } else {
                      const key = (['optimos','porCambiar','obsoletos'] as const)[index % 3];
                      setSelectedEstado(prev => {
                        if (prev === key) {
                          if (hideEstadoTimerRef.current) clearTimeout(hideEstadoTimerRef.current);
                          setHidingEstado(true);
                          hideEstadoTimerRef.current = window.setTimeout(() => {
                            setSelectedEstado(null);
                            setHidingEstado(false);
                            hideEstadoTimerRef.current = null;
                          }, 220);
                          return prev;
                        }
                        setHidingEstado(false);
                        return key;
                      });
                    }
                  }}
                >
                  {CHART_DATA.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={(view === 'uso' ? COLORS_USO : COLORS_ESTADO)[index % 3]} />
                  ))}
                </Pie>
                {/* Center total label */}
                <text x="50%" y="50%" textAnchor="middle" dominantBaseline="middle" style={{ fontSize: '1.2rem', fontWeight: 800, fill: '#111' }}>
                  {totalActual}
                </text>
                <text x="50%" y="58%" textAnchor="middle" dominantBaseline="middle" style={{ fontSize: '.8rem', fill: '#6b7280' }}>
                  Total
                </text>
              </PieChart>
            </ResponsiveContainer>
            {chartLoading && (
              <div className={styles.chartOverlay} aria-live="polite" aria-busy="true">
                <div className={styles.spinner} role="status" aria-label="Actualizando gráfico">
                  <span className="sr-only">Cargando…</span>
                </div>
              </div>
            )}
          </div>
        </div>

        <div ref={sideCardRef} className={styles.sidePanel}>
          {!loading && !error && selectedDepts.length === 0 && <div className={styles.empty}>No hay departamentos en esta sección.</div>}
          {!loading && !error && selectedDepts.map((d) => (
            <DepartmentCard
              key={d.id}
              depto={{ ...(d as any), positions: positionsByDept[d.id] ?? [] }}
              onEdit={editDept}
              onDelete={deleteDept}
              onAddPosition={addPosition}
              onUpdatePosition={updatePosition}
            />
          ))}
        </div>
        </div>

        {view === 'uso' && (
          <div className={`${styles.card} ${styles.fullRow}`} style={{ marginTop: 'var(--space-2)' }}>
            <div className={styles.cardTitle}>Detalle por nivel de uso {selectedUso ? `— ${selectedUso === 'low' ? 'Uso bajo' : selectedUso === 'medium' ? 'Uso medio' : 'Uso alto'}` : ''}</div>
            {!selectedUso ? (
              <div className={styles.empty}>Haz clic en una sección del gráfico para ver el detalle.</div>
            ) : (
              <div
                key={`uso:${selectedUso ?? ''}`}
                className={`${styles.tableWrap} ${hidingUso ? styles.disappear : styles.appear}`}
              >
                <div className={styles.tableScroll}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>No.</th>
                        <th onClick={() => toggleUsoSort('serie')} style={{ cursor: 'pointer' }}>Serie{sortArrow(usoSort.key==='serie', usoSort.dir)}</th>
                        <th onClick={() => toggleUsoSort('depto')} style={{ cursor: 'pointer' }}>Departamento{sortArrow(usoSort.key==='depto', usoSort.dir)}</th>
                        <th onClick={() => toggleUsoSort('puesto')} style={{ cursor: 'pointer' }}>Puesto{sortArrow(usoSort.key==='puesto', usoSort.dir)}</th>
                        <th onClick={() => toggleUsoSort('usuario')} style={{ cursor: 'pointer' }}>Usuario{sortArrow(usoSort.key==='usuario', usoSort.dir)}</th>
                        <th onClick={() => toggleUsoSort('equipo')} style={{ cursor: 'pointer' }}>Equipo{sortArrow(usoSort.key==='equipo', usoSort.dir)}</th>
                        <th onClick={() => toggleUsoSort('procesador')} style={{ cursor: 'pointer' }}>Procesador{sortArrow(usoSort.key==='procesador', usoSort.dir)}</th>
                        <th onClick={() => toggleUsoSort('ram')} style={{ cursor: 'pointer' }}>RAM{sortArrow(usoSort.key==='ram', usoSort.dir)}</th>
                        <th onClick={() => toggleUsoSort('alm')} style={{ cursor: 'pointer' }}>Almacenamiento{sortArrow(usoSort.key==='alm', usoSort.dir)}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sortedUsageRows.map((r: { serie: string; depto: string; puesto: string; usuario: string; nivel: 'low'|'medium'|'high'; equipo: string; procesador: string; ram_gb: string; almacenamiento: string }, i: number) => (
                        <tr key={i}>
                          <td>{i + 1}</td>
                          <td>{r.serie}</td>
                          <td>{r.depto}</td>
                          <td>{r.puesto}</td>
                          <td>{r.usuario}</td>
                          <td>{r.equipo}</td>
                          <td>{r.procesador}</td>
                          <td>{r.ram_gb}</td>
                          <td>{r.almacenamiento}</td>
                        </tr>
                      ))}
                      {sortedUsageRows.length === 0 && (
                        <tr><td colSpan={9} className={styles.empty}>Sin resultados.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {view === 'estado' && (
          <div className={`${styles.card} ${styles.fullRow}`} style={{ marginTop: 'var(--space-2)' }}>
            <div className={styles.cardTitle}>Detalle por estado {selectedEstado ? `— ${selectedEstado === 'optimos' ? 'Óptimos' : selectedEstado === 'porCambiar' ? 'Por cambiar' : 'Reemplazo Requerido'}` : ''}</div>
            {!selectedEstado ? (
              <div className={styles.empty}>Haz clic en una sección del gráfico para ver el detalle.</div>
            ) : (
              <div
                key={`estado:${selectedEstado ?? ''}`}
                className={`${styles.tableWrap} ${hidingEstado ? styles.disappear : styles.appear}`}
              >
                <div className={styles.tableScroll}>
                  <table className={`${styles.table} ${styles.estadoTable}`}>
                    <thead>
                      <tr>
                        <th>No.</th>
                        <th onClick={() => toggleEstadoSort('serie')} style={{ cursor: 'pointer' }}>Serie{sortArrow(estadoSort.key==='serie', estadoSort.dir)}</th>
                        <th onClick={() => toggleEstadoSort('depto')} style={{ cursor: 'pointer' }}>Departamento{sortArrow(estadoSort.key==='depto', estadoSort.dir)}</th>
                        <th onClick={() => toggleEstadoSort('puesto')} style={{ cursor: 'pointer' }}>Puesto{sortArrow(estadoSort.key==='puesto', estadoSort.dir)}</th>
                        <th onClick={() => toggleEstadoSort('usuario')} style={{ cursor: 'pointer' }}>Usuario{sortArrow(estadoSort.key==='usuario', estadoSort.dir)}</th>
                        <th onClick={() => toggleEstadoSort('equipo')} style={{ cursor: 'pointer' }}>Equipo{sortArrow(estadoSort.key==='equipo', estadoSort.dir)}</th>
                        <th onClick={() => toggleEstadoSort('procesador')} style={{ cursor: 'pointer' }}>Procesador{sortArrow(estadoSort.key==='procesador', estadoSort.dir)}</th>
                        <th onClick={() => toggleEstadoSort('ram')} style={{ cursor: 'pointer' }}>RAM{sortArrow(estadoSort.key==='ram', estadoSort.dir)}</th>
                        <th onClick={() => toggleEstadoSort('alm')} style={{ cursor: 'pointer' }}>Almacenamiento{sortArrow(estadoSort.key==='alm', estadoSort.dir)}</th>
                        <th onClick={() => toggleEstadoSort('fecha')} style={{ cursor: 'pointer' }}>Fecha de adquisición{sortArrow(estadoSort.key==='fecha', estadoSort.dir)}</th>
                        {selectedEstado === 'obsoletos' ? (
                          <th>Tiempo en la Categoría Actual</th>
                        ) : (selectedEstado === 'porCambiar' || selectedEstado === 'optimos') ? (
                          <th>Tiempo Restante en la Categoría Actual</th>
                        ) : (
                          <th>Tiempo para pasar a la siguiente categoría</th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {sortedEstadoRows.map((r, i) => (
                        <tr key={i}>
                          <td>{i + 1}</td>
                          <td>{r.serie}</td>
                          <td>{r.depto}</td>
                          <td>{r.puesto}</td>
                          <td>{r.usuario}</td>
                          <td>{r.equipo}</td>
                          <td>{r.procesador}</td>
                          <td>{r.ram_gb}</td>
                          <td>{r.almacenamiento}</td>
                          <td>{r.fecha}</td>
                          {selectedEstado === 'obsoletos' ? (
                            <td>{r.tiempoPasado}</td>
                          ) : (
                            <td>{r.tiempo}</td>
                          )}
                        </tr>
                      ))}
                      {sortedEstadoRows.length === 0 && (
                        <tr><td colSpan={11} className={styles.empty}>Sin resultados.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
