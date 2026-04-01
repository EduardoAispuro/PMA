import { useEffect, useMemo, useState } from 'react';
import styles from './EquipmentsPage.module.css';
import { api } from '../../../../lib/api';
import { EquipmentFormModal, type EquipmentFormValues } from '../../components/EquipmentFormModal/EquipmentFormModal';
import { EquipmentDetailsModal } from '../../components/EquipmentDetailsModal/EquipmentDetailsModal';
import ExcelImportModal from '../../components/ExcelImportModal';
import editIcon from '../../../../assets/Icons/edit1.svg';
import desktopIcon from '../../../../assets/Icons/desktop_pc.png';
import laptopIcon from '../../../../assets/Icons/laptop.png';
import macIcon from '../../../../assets/Icons/mac.png';
import otherIcon from '../../../../assets/Icons/clock.png';

export type Equipment = {
  id: string;
  numero_serie: string;
  tipo: string;
  marca?: string | null;
  modelo?: string | null;
  fecha_compra?: string | null;
  fecha_cambio_planeada?: string | null;
  vida_util_meses?: number | null;
  estado: string;
  notas?: string | null;
  // Nuevos campos de hardware
  procesador?: string | null;
  memoria_ram_gb?: number | null;
  almacenamiento_marca?: string | null;
  almacenamiento_tipo?: string | null;
  almacenamiento_capacidad_gb?: number | null;
  // Segundo almacenamiento (opcional)
  almacenamiento2_marca?: string | null;
  almacenamiento2_tipo?: string | null;
  almacenamiento2_capacidad_gb?: number | null;
  // Software como dict proveniente del backend
  software?: { items?: string[] } | null;
  // Nivel de uso del equipo (categorico)
  factor_uso_nivel?: 'low' | 'medium' | 'high' | null;
};

export default function EquipmentsPage() {
  const [items, setItems] = useState<Equipment[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editItem, setEditItem] = useState<Equipment | null>(null);
  const [view, setView] = useState<'table'|'cards'>('table');

  // Filtros y búsqueda
  const [q, setQ] = useState('');
  const [estadoFilter, setEstadoFilter] = useState<string>('');
  const [tipoFilter, setTipoFilter] = useState<string>('');

  // Orden
  const [sortBy, setSortBy] = useState<keyof Equipment>('numero_serie');
  const [sortDir, setSortDir] = useState<'asc'|'desc'>('asc');

  // Paginación
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  // Detalles
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [detailsItem, setDetailsItem] = useState<Equipment | null>(null);

  // Excel Import
  const [excelImportOpen, setExcelImportOpen] = useState(false);

  const total = useMemo(() => items.length, [items]);

  const getEstadoBadgeClass = (estado: string) => {
    switch (estado) {
      case 'activo':
      case 'Activo':
        return `${styles.badge} ${styles.stateActivo}`;
      case 'en_mantenimiento':
      case 'En Mantenimiento':
        return `${styles.badge} ${styles.stateMantenimiento}`;
      case 'obsoleto':
      case 'Obsoleto':
        return `${styles.badge} ${styles.stateObsoleto}`;
      case 'retirado':
      case 'Retirado':
        return `${styles.badge} ${styles.stateRetirado}`;
      default:
        return styles.badge;
    }
  };

  const prettyUsoNivel = (nivel?: 'low'|'medium'|'high'|null) => {
    if (!nivel) return '(heredado)';
    switch (nivel) {
      case 'low': return 'Bajo';
      case 'medium': return 'Medio';
      case 'high': return 'Alto';
      default: return nivel as any;
    }
  };

  const getUsoBadgeClass = (nivel?: 'low'|'medium'|'high'|null) => {
    switch (nivel) {
      case 'low':
        return `${styles.badge} ${styles.usageLow}`;
      case 'medium':
        return `${styles.badge} ${styles.usageMedium}`;
      case 'high':
        return `${styles.badge} ${styles.usageHigh}`;
      default:
        return `${styles.badge} ${styles.usageNeutral}`;
    }
  };

  const getTipoIcon = (tipo: string) => {
    switch (tipo) {
      case 'pc':
      case 'desktop': // legacy
        return desktopIcon;
      case 'laptop':
        return laptopIcon;
      case 'mac':
        return macIcon;
      case 'otro':
      case 'servidor': // legacy
      default:
        return otherIcon;
    }
  };

  const prettyTipo = (tipo: string) => {
    const map: Record<string, string> = {
      pc: 'PC',
      laptop: 'Laptop',
      mac: 'Mac',
      otro: 'Otro',
      desktop: 'PC', // compat legacy
      servidor: 'Otro', // compat legacy
    };
    return map[tipo] || tipo;
  };

  const handleUpdate = async (id: string, values: EquipmentFormValues) => {
    const body: any = {
      numero_serie: values.numero_serie,
      tipo: values.tipo,
      marca: values.marca,
      modelo: values.modelo,
      fecha_compra: values.fecha_compra,
      vida_util_meses: values.vida_util_meses,
      estado: values.estado,
      notas: values.notas,
      procesador: values.procesador,
      memoria_ram_gb: values.memoria_ram_gb,
      almacenamiento_marca: values.almacenamiento_marca,
      almacenamiento_tipo: values.almacenamiento_tipo,
      almacenamiento_capacidad_gb: values.almacenamiento_capacidad_gb,
      almacenamiento2_marca: values.almacenamiento2_marca,
      almacenamiento2_tipo: values.almacenamiento2_tipo,
      almacenamiento2_capacidad_gb: values.almacenamiento2_capacidad_gb,
      software: values.software_items && values.software_items.length ? { items: values.software_items } : null,
      factor_uso_nivel: values.factor_uso_nivel ?? null,
    };
    const updated = await api.equipos.update(id, body);
    setItems(prev => prev.map(e => e.id === id ? {
      ...e,
      numero_serie: updated.numero_serie,
      tipo: updated.tipo,
      marca: updated.marca,
      modelo: updated.modelo,
      fecha_compra: updated.fecha_compra ?? null,
      fecha_cambio_planeada: updated.fecha_cambio_planeada ?? null,
      vida_util_meses: updated.vida_util_meses ?? null,
      estado: updated.estado,
      notas: updated.notas ?? null,
      procesador: updated.procesador ?? null,
      memoria_ram_gb: updated.memoria_ram_gb ?? null,
      almacenamiento_marca: updated.almacenamiento_marca ?? null,
      almacenamiento_tipo: updated.almacenamiento_tipo ?? null,
      almacenamiento_capacidad_gb: updated.almacenamiento_capacidad_gb ?? null,
      almacenamiento2_marca: updated.almacenamiento2_marca ?? null,
      almacenamiento2_tipo: updated.almacenamiento2_tipo ?? null,
      almacenamiento2_capacidad_gb: updated.almacenamiento2_capacidad_gb ?? null,
      software: updated.software ?? null,
      factor_uso_nivel: updated.factor_uso_nivel ?? null,
    } : e));
  };

  const prettyEstado = (estado: string) => {
    const map: Record<string, string> = {
      activo: 'Activo',
      en_mantenimiento: 'En Mantenimiento',
      obsoleto: 'Obsoleto',
      retirado: 'Retirado',
    };
    return map[estado] || estado;
  };

  // Helper to map backend payload to UI model
  const mapItems = (res: any[]): Equipment[] => res.map((e: any) => ({
    id: String(e.id),
    numero_serie: e.numero_serie,
    tipo: e.tipo,
    marca: e.marca,
    modelo: e.modelo,
    fecha_compra: e.fecha_compra ?? null,
    fecha_cambio_planeada: e.fecha_cambio_planeada ?? null,
    vida_util_meses: e.vida_util_meses ?? null,
    estado: e.estado,
    notas: e.notas ?? null,
    procesador: e.procesador ?? null,
    memoria_ram_gb: e.memoria_ram_gb ?? null,
    almacenamiento_marca: e.almacenamiento_marca ?? null,
    almacenamiento_tipo: e.almacenamiento_tipo ?? null,
    almacenamiento_capacidad_gb: e.almacenamiento_capacidad_gb ?? null,
    almacenamiento2_marca: e.almacenamiento2_marca ?? null,
    almacenamiento2_tipo: e.almacenamiento2_tipo ?? null,
    almacenamiento2_capacidad_gb: e.almacenamiento2_capacidad_gb ?? null,
    software: e.software ?? null,
    factor_uso_nivel: e.factor_uso_nivel ?? null,
  }));

  // Fetch function reused across mount and focus/visibility changes
  const fetchItems = async () => {
    const res = await api.equipos.list();
    setItems(mapItems(res));
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api.equipos.list();
        if (cancelled) return;
        setItems(mapItems(res));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    // Refresh when tab regains focus or becomes visible (reflects changes from Dashboard)
    const onFocus = () => { fetchItems().catch(() => {}); };
    const onVisibility = () => { if (document.visibilityState === 'visible') fetchItems().catch(() => {}); };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);

    // Listen for usage updates coming from Dashboard and persist to backend
    const onUsageUpdated = async (ev: Event) => {
      const e = ev as CustomEvent<{ equipmentIds?: string[]; factorNivel?: 'low'|'medium'|'high' } | undefined>;
      const detail = e.detail;
      if (!detail || !detail.equipmentIds || !detail.equipmentIds.length || !detail.factorNivel) return;
      try {
        // Bulk update each equipment with new factor_uso_nivel
        await Promise.all(detail.equipmentIds.map((id) => api.equipos.update(id, { factor_uso_nivel: detail.factorNivel })));
      } finally {
        // Always refresh local state afterwards
        fetchItems().catch(() => {});
      }
    };
    window.addEventListener('equipments:usage_updated', onUsageUpdated as EventListener);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('equipments:usage_updated', onUsageUpdated as EventListener);
    };
  }, []);

  const handleCreate = async (values: EquipmentFormValues) => {
    const body: any = {
      numero_serie: values.numero_serie,
      tipo: values.tipo,
      marca: values.marca,
      modelo: values.modelo,
      fecha_compra: values.fecha_compra,
      vida_util_meses: values.vida_util_meses,
      estado: values.estado,
      notas: values.notas,
      procesador: values.procesador,
      memoria_ram_gb: values.memoria_ram_gb,
      almacenamiento_marca: values.almacenamiento_marca,
      almacenamiento_tipo: values.almacenamiento_tipo,
      almacenamiento_capacidad_gb: values.almacenamiento_capacidad_gb,
      almacenamiento2_marca: values.almacenamiento2_marca,
      almacenamiento2_tipo: values.almacenamiento2_tipo,
      almacenamiento2_capacidad_gb: values.almacenamiento2_capacidad_gb,
      software: values.software_items && values.software_items.length ? { items: values.software_items } : null,
      factor_uso_nivel: values.factor_uso_nivel ?? null,
    };
    const created = await api.equipos.create(body);
    setItems((prev) => [
      {
        id: String(created.id),
        numero_serie: created.numero_serie,
        tipo: created.tipo,
        marca: created.marca,
        modelo: created.modelo,
        fecha_compra: created.fecha_compra ?? null,
        fecha_cambio_planeada: created.fecha_cambio_planeada ?? null,
        vida_util_meses: created.vida_util_meses ?? null,
        estado: created.estado,
        notas: created.notas ?? null,
        procesador: created.procesador ?? null,
        memoria_ram_gb: created.memoria_ram_gb ?? null,
        almacenamiento_marca: created.almacenamiento_marca ?? null,
        almacenamiento_tipo: created.almacenamiento_tipo ?? null,
        almacenamiento_capacidad_gb: created.almacenamiento_capacidad_gb ?? null,
        almacenamiento2_marca: created.almacenamiento2_marca ?? null,
        almacenamiento2_tipo: created.almacenamiento2_tipo ?? null,
        almacenamiento2_capacidad_gb: created.almacenamiento2_capacidad_gb ?? null,
        software: created.software ?? null,
        factor_uso_nivel: created.factor_uso_nivel ?? null,
      },
      ...prev,
    ]);
  };

  const filtered = useMemo(() => {
    const text = q.trim().toLowerCase();
    return items.filter((e) => {
      const passText = !text || [e.numero_serie, e.marca ?? '', e.modelo ?? ''].some(v => String(v).toLowerCase().includes(text));
      const passEstado = !estadoFilter || e.estado === estadoFilter || prettyEstado(e.estado) === estadoFilter;
      const passTipo = !tipoFilter || e.tipo === tipoFilter;
      return passText && passEstado && passTipo;
    });
  }, [items, q, estadoFilter, tipoFilter]);

  const sorted = useMemo(() => {
    const arr = [...filtered];
    arr.sort((a, b) => {
      const av = a[sortBy] as any;
      const bv = b[sortBy] as any;
      if (av == null && bv == null) return 0;
      if (av == null) return sortDir === 'asc' ? -1 : 1;
      if (bv == null) return sortDir === 'asc' ? 1 : -1;
      if (typeof av === 'number' && typeof bv === 'number') return sortDir === 'asc' ? av - bv : bv - av;
      return sortDir === 'asc' ? String(av).localeCompare(String(bv)) : String(bv).localeCompare(String(av));
    });
    return arr;
  }, [filtered, sortBy, sortDir]);

  const paged = useMemo(() => {
    const start = (page - 1) * pageSize;
    return sorted.slice(start, start + pageSize);
  }, [sorted, page, pageSize]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));

  const onHeaderClick = (key: keyof Equipment) => {
    if (sortBy === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortBy(key); setSortDir('asc'); }
  };

  const openDetails = (e: Equipment) => { setDetailsItem(e); setDetailsOpen(true); };

  return (
    <div className={styles.wrapper}>
      <div className={styles.headerRow}>
        <div className={styles.titleWrap}>
          <div className={styles.title}>Equipos</div>
          <div className={styles.subtitle}>Gestión y registro de equipos</div>
        </div>
        <div className={styles.actions}>
          <button className={styles.addBtn} onClick={() => setOpen(true)}>+ Nuevo equipo</button>
          <button className={styles.toggleBtn} onClick={() => setView(v => v === 'table' ? 'cards' : 'table')}>
            {view === 'table' ? 'Ver tarjetas' : 'Ver tabla'}
          </button>
        </div>
      </div>

      <div className={styles.controls}>
        <input className={styles.input} placeholder="Buscar (serie, marca, modelo)" value={q} onChange={e=>{ setQ(e.target.value); setPage(1); }} />
        <select className={styles.input} value={estadoFilter} onChange={e=>{ setEstadoFilter(e.target.value); setPage(1); }}>
          <option value="">Todos los estados</option>
          <option value="activo">Activo</option>
          <option value="en_mantenimiento">En Mantenimiento</option>
          <option value="obsoleto">Obsoleto</option>
          <option value="retirado">Retirado</option>
        </select>
        <select className={styles.input} value={tipoFilter} onChange={e=>{ setTipoFilter(e.target.value); setPage(1); }}>
          <option value="">Todos los tipos</option>
          <option value="pc">PC</option>
          <option value="laptop">Laptop</option>
          <option value="mac">Mac</option>
          <option value="otro">Otro</option>
        </select>
        <div className={styles.spacer} />
        <label className={styles.inlineLabel}>Por página
          <select className={styles.input} value={pageSize} onChange={e=>{ setPageSize(Number(e.target.value)); setPage(1); }}>
            <option value={25}>25</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </select>
        </label>
      </div>

      {loading ? (
        <div className={styles.loading}>Cargando…</div>
      ) : view === 'cards' ? (
        <div className={styles.grid}>
          {items.map((e) => (
            <div key={e.id} className={styles.card}>
              <div className={styles.cardTitle}>{e.numero_serie}</div>
              <div className={styles.cardBody}>
                <div style={{display:'flex', alignItems:'center', gap:'.4rem'}}>
                  <b>Tipo:</b>
                  <img src={getTipoIcon(e.tipo)} alt={prettyTipo(e.tipo)} style={{width:18, height:18, objectFit:'contain'}} />
                  {prettyTipo(e.tipo)}
                </div>
                {e.marca && <div><b>Marca:</b> {e.marca}</div>}
                {e.modelo && <div><b>Modelo:</b> {e.modelo}</div>}
                {e.fecha_compra && <div><b>Compra:</b> {e.fecha_compra}</div>}
                {e.vida_util_meses != null && (
                  <div><b>Vida útil:</b> {Math.round((e.vida_util_meses/12)*10)/10} años</div>
                )}
                <div><b>Estado:</b> <span className={getEstadoBadgeClass(e.estado)}>{prettyEstado(e.estado)}</span></div>
                {(e.procesador || e.memoria_ram_gb != null || e.almacenamiento_marca || e.almacenamiento_tipo || e.almacenamiento_capacidad_gb != null || e.almacenamiento2_marca || e.almacenamiento2_tipo || e.almacenamiento2_capacidad_gb != null) && (
                  <div className={styles.hardware}>
                    <div className={styles.hardwareTitle}>Hardware</div>
                    {e.procesador && <div className={styles.hardwareItem}>- CPU: {e.procesador}</div>}
                    {e.memoria_ram_gb != null && <div className={styles.hardwareItem}>- RAM: {e.memoria_ram_gb} GB</div>}
                    {(e.almacenamiento_marca || e.almacenamiento_tipo || e.almacenamiento_capacidad_gb != null) && (
                      <div className={styles.hardwareItem}>- Almacenamiento: {[e.almacenamiento_marca, e.almacenamiento_tipo, e.almacenamiento_capacidad_gb != null ? `${e.almacenamiento_capacidad_gb} GB` : ''].filter(Boolean).join(' / ')}</div>
                    )}
                    {(e.almacenamiento2_marca || e.almacenamiento2_tipo || e.almacenamiento2_capacidad_gb != null) && (
                      <div className={styles.hardwareItem}>- Almacenamiento 2: {[e.almacenamiento2_marca, e.almacenamiento2_tipo, e.almacenamiento2_capacidad_gb != null ? `${e.almacenamiento2_capacidad_gb} GB` : ''].filter(Boolean).join(' / ')}</div>
                    )}
                  </div>
                )}
                {e.software?.items && e.software.items.length > 0 && (
                  <div className={styles.hardware}>
                    <div className={styles.hardwareTitle}>Software</div>
                    <div className={styles.hardwareItem}>- {e.software.items.slice(0,3).join(', ')}{e.software.items.length > 3 ? ` (+${e.software.items.length-3})` : ''}</div>
                  </div>
                )}
                <div style={{marginTop:'.25rem'}}>
                  <b>Uso:</b> <span className={getUsoBadgeClass(e.factor_uso_nivel ?? null)}>{prettyUsoNivel(e.factor_uso_nivel ?? null)}</span>
                </div>
                {e.notas && <div className={styles.notes}><b>Notas:</b> {e.notas}</div>}
                <div style={{marginTop:'.25rem'}}>
                  <button className={styles.rowBtn} onClick={()=>openDetails(e)}>Mostrar detalles</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className={styles.tableWrap}>
          <div className={styles.tableScroll}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th onClick={()=>onHeaderClick('numero_serie')}>Serie {sortBy==='numero_serie' ? (sortDir==='asc'?'▲':'▼') : ''}</th>
                  <th onClick={()=>onHeaderClick('tipo')}>Tipo {sortBy==='tipo' ? (sortDir==='asc'?'▲':'▼') : ''}</th>
                  <th onClick={()=>onHeaderClick('marca')}>Marca {sortBy==='marca' ? (sortDir==='asc'?'▲':'▼') : ''}</th>
                  <th onClick={()=>onHeaderClick('modelo')}>Modelo {sortBy==='modelo' ? (sortDir==='asc'?'▲':'▼') : ''}</th>
                  <th onClick={()=>onHeaderClick('fecha_compra')}>Compra {sortBy==='fecha_compra' ? (sortDir==='asc'?'▲':'▼') : ''}</th>
                  <th>Vida útil</th>
                  <th onClick={()=>onHeaderClick('estado')}>Estado {sortBy==='estado' ? (sortDir==='asc'?'▲':'▼') : ''}</th>
                  <th>Uso</th>
                  <th>CPU</th>
                  <th>RAM</th>
                  <th>Almacenamiento</th>
                  <th className={styles.tabletHide}>Almacenamiento 2</th>
                  <th className={styles.tabletHide}>Software</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {paged.map(e => (
                  <tr key={e.id}>
                    <td>{e.numero_serie}</td>
                    <td>
                      <span style={{display:'inline-flex', alignItems:'center', gap:'.35rem'}}>
                        <img src={getTipoIcon(e.tipo)} alt={prettyTipo(e.tipo)} style={{width:16, height:16, objectFit:'contain'}} />
                        {prettyTipo(e.tipo)}
                      </span>
                    </td>
                    <td>{e.marca}</td>
                    <td>{e.modelo}</td>
                    <td>{e.fecha_compra ?? ''}</td>
                    <td>{e.vida_util_meses != null ? `${Math.round((e.vida_util_meses/12)*10)/10} años` : ''}</td>
                    <td><span className={getEstadoBadgeClass(e.estado)}>{prettyEstado(e.estado)}</span></td>
                    <td><span className={getUsoBadgeClass(e.factor_uso_nivel ?? null)}>{prettyUsoNivel(e.factor_uso_nivel ?? null)}</span></td>
                    <td>{e.procesador ?? ''}</td>
                    <td>{e.memoria_ram_gb != null ? `${e.memoria_ram_gb} GB` : ''}</td>
                    <td>
                      <div>{[e.almacenamiento_marca, e.almacenamiento_tipo, e.almacenamiento_capacidad_gb != null ? `${e.almacenamiento_capacidad_gb} GB` : ''].filter(Boolean).join(' / ')}</div>
                    </td>
                    <td className={styles.tabletHide}>
                      <div>{[e.almacenamiento2_marca, e.almacenamiento2_tipo, e.almacenamiento2_capacidad_gb != null ? `${e.almacenamiento2_capacidad_gb} GB` : ''].filter(Boolean).join(' / ')}</div>
                    </td>
                    <td className={styles.tabletHide}>{e.software?.items && e.software.items.length ? e.software.items.slice(0,2).join(', ') + (e.software.items.length>2?` (+${e.software.items.length-2})`: '') : ''}</td>
                    <td>
                      <div style={{display:'inline-flex', alignItems:'center', gap:'.25rem'}}>
                        <button className={styles.rowBtn} onClick={()=>openDetails(e)}>Detalles</button>
                        <button className={styles.iconBtn} title="Editar" onClick={()=>{ setEditItem(e); setEditOpen(true); }}>
                          <img className={styles.iconImg} src={editIcon} alt="Editar" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className={styles.pager}>
            <div>Mostrando {paged.length} de {sorted.length} (Total: {total})</div>
            <div className={styles.pagerControls}>
              <button className={styles.pagerBtn} disabled={page<=1} onClick={()=>setPage(1)}>«</button>
              <button className={styles.pagerBtn} disabled={page<=1} onClick={()=>setPage(p=>Math.max(1,p-1))}>‹</button>
              <span className={styles.pagerInfo}>Página {page} / {totalPages}</span>
              <button className={styles.pagerBtn} disabled={page>=totalPages} onClick={()=>setPage(p=>Math.min(totalPages,p+1))}>›</button>
              <button className={styles.pagerBtn} disabled={page>=totalPages} onClick={()=>setPage(totalPages)}>»</button>
            </div>
          </div>
        </div>
      )}

      <EquipmentFormModal
        open={open}
        onCancel={() => setOpen(false)}
        onConfirm={async (values: EquipmentFormValues) => { await handleCreate(values); setOpen(false); }}
      />

      <EquipmentFormModal
        open={editOpen}
        mode="edit"
        initialValues={editItem ? {
          numero_serie: editItem.numero_serie,
          tipo: editItem.tipo,
          marca: editItem.marca ?? null,
          modelo: editItem.modelo ?? null,
          fecha_compra: editItem.fecha_compra ?? null,
          vida_util_meses: editItem.vida_util_meses ?? null,
          estado: editItem.estado,
          notas: editItem.notas ?? null,
          procesador: editItem.procesador ?? null,
          memoria_ram_gb: editItem.memoria_ram_gb ?? null,
          almacenamiento_marca: editItem.almacenamiento_marca ?? null,
          almacenamiento_tipo: editItem.almacenamiento_tipo ?? null,
          almacenamiento_capacidad_gb: editItem.almacenamiento_capacidad_gb ?? null,
          almacenamiento2_marca: editItem.almacenamiento2_marca ?? null,
          almacenamiento2_tipo: editItem.almacenamiento2_tipo ?? null,
          almacenamiento2_capacidad_gb: editItem.almacenamiento2_capacidad_gb ?? null,
          software_items: editItem.software?.items ?? null,
          factor_uso_nivel: editItem.factor_uso_nivel ?? null,
        } : undefined}
        onCancel={() => { setEditOpen(false); setEditItem(null); }}
        onConfirm={async (values: EquipmentFormValues) => {
          if (!editItem) return;
          await handleUpdate(editItem.id, values);
          setEditOpen(false);
          setEditItem(null);
        }}
      />

      <EquipmentDetailsModal open={detailsOpen} item={detailsItem} onClose={()=>setDetailsOpen(false)} />

      <ExcelImportModal 
        isOpen={excelImportOpen}
        onClose={() => setExcelImportOpen(false)}
        onImportComplete={() => {
          // Refresh the equipment list after import
          window.location.reload();
        }}
      />
    </div>
  );
}
