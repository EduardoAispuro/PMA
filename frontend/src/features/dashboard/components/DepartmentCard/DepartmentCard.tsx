import { useEffect, useMemo, useRef, useState } from 'react';
import styles from './DepartmentCard.module.css';
// header icons replaced by chevron + kebab menu; old assets removed
import cellphoneIcon from '../../../../assets/Icons/cellphone.png';
import tabletIcon from '../../../../assets/Icons/tablet.png';
import { api } from '../../../../lib/api';
import AssignEquipmentModal from '../../../assignments/components/AssignEquipmentModal/AssignEquipmentModal';
import desktopIcon from '../../../../assets/Icons/desktop_pc.png';
import laptopIcon from '../../../../assets/Icons/laptop.png';
import macIcon from '../../../../assets/Icons/mac.png';
import { EquipmentDetailsModal, type EquipmentDetails } from '../../../equipments/components/EquipmentDetailsModal/EquipmentDetailsModal';
import ConfirmModal from '../../../../components/ConfirmModal/ConfirmModal';
import { useToast } from '../../../../components/Toast/ToastProvider';
import addIcon from '../../../../assets/Icons/add.png';
import { PromptModal } from '../../../../components/ui/PromptModal/PromptModal';

export type Equipo = {
  id: string;
  nombre: string;
};

export type Department = {
  id: string;
  nombre: string;
  equipos: Equipo[];
  fecha: string;
  positions?: { id: string; nombre: string; nivel_uso?: 'low' | 'medium' | 'high' }[];
};

type Props = {
  depto: Department;
  onEdit: (id: string, nombre: string) => void;
  onDelete: (id: string) => void;
  onAddPosition: (deptId: string) => void;
  onUpdatePosition?: (positionId: string, patch: Partial<{ nombre: string; nivel_uso: 'low' | 'medium' | 'high' }>) => void | Promise<void>;
  onDeletePosition?: (positionId: string) => void | Promise<void>;
  onMovePosition?: (positionId: string, toDepartmentId: string) => void | Promise<void>;
};

export default function DepartmentCard({ depto, onEdit, onDelete, onAddPosition, onUpdatePosition, onDeletePosition, onMovePosition }: Props) {
  const { showToast } = useToast();
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [tempName, setTempName] = useState(depto.nombre);
  const [menuOpen, setMenuOpen] = useState(false);
  const [dragEnabledUntil, setDragEnabledUntil] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const dragImageEl = useRef<HTMLDivElement | null>(null);
  const [assignModal, setAssignModal] = useState<{ open: boolean; positionId: string | null }>({ open: false, positionId: null });
  const [assignForName, setAssignForName] = useState<string>('');
  // positionId -> array of equipments (could be 0..n)
  const [byPositionEquipments, setByPositionEquipments] = useState<Record<string, { id: string; tipo?: string | null }[]>>({});
  // details modal state
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [detailsItem, setDetailsItem] = useState<EquipmentDetails | null>(null);
  // drag over target visual state
  const [dragOverPositionId, setDragOverPositionId] = useState<string | null>(null);
  // confirm modal state for DnD
  const [confirmDnD, setConfirmDnD] = useState<{ open: boolean; eqId: string | null; fromPosId: string | null; toPosId: string | null; toPosName: string | null }>({ open: false, eqId: null, fromPosId: null, toPosId: null, toPosName: null });
  // double confirm for delete department
  const [confirmDeleteStep1, setConfirmDeleteStep1] = useState(false);
  const [confirmDeleteStep2, setConfirmDeleteStep2] = useState(false);

  // Position-level UI state
  const [posMenuOpenId, setPosMenuOpenId] = useState<string | null>(null);
  const [editingPosId, setEditingPosId] = useState<string | null>(null);
  const [tempPosName, setTempPosName] = useState<string>('');
  const [confirmDeletePosId, setConfirmDeletePosId] = useState<string | null>(null);
  const [movePosModal, setMovePosModal] = useState<{ open: boolean; positionId: string | null }>( { open: false, positionId: null } );
  const [posDragEnabledUntil, setPosDragEnabledUntil] = useState<Record<string, number>>({});
  const [isBodyDropTarget, setIsBodyDropTarget] = useState(false);

  const save = () => {
    onEdit(depto.id, tempName.trim() || depto.nombre);
    setEditing(false);
  };

  // Load assigned equipments for this department when expanded
  useEffect(() => {
    if (!expanded) return;
    let cancelled = false;
    (async () => {
      try {
        // Fetch all and filter by positions of this department, because equipment.department_id
        // could be null while position_id is set correctly.
        const items = await api.equipos.list();
        if (cancelled) return;
        const map: Record<string, { id: string; tipo?: string | null }[]> = {};
        const positionIds = new Set((depto.positions ?? []).map(p => p.id));
        (items || []).forEach((e: any) => {
          if (!e.position_id) return;
          if (!positionIds.has(String(e.position_id))) return;
          const key = String(e.position_id);
          if (!map[key]) map[key] = [];
          map[key].push({ id: String(e.id), tipo: e.tipo ?? null });
        });
        setByPositionEquipments(map);
      } catch (e) {
        // silent fail for UX
      }
    })();
    return () => { cancelled = true; };
  }, [expanded, depto.id, depto.positions]);

  // Listen for global reassignment events to keep cards in sync when DnD occurs across departments
  useEffect(() => {
    if (!expanded) return;
    const handler = () => {
      // Re-fetch mapping for this department only
      (async () => {
        try {
          const items = await api.equipos.list();
          const map: Record<string, { id: string; tipo?: string | null }[]> = {};
          const positionIds = new Set((depto.positions ?? []).map(p => p.id));
          (items || []).forEach((e: any) => {
            if (!e.position_id) return;
            if (!positionIds.has(String(e.position_id))) return;
            const key = String(e.position_id);
            if (!map[key]) map[key] = [];
            map[key].push({ id: String(e.id), tipo: e.tipo ?? null });
          });
          setByPositionEquipments(map);
        } catch {}
      })();
    };
    window.addEventListener('equipment:reassigned', handler as EventListener);
    return () => window.removeEventListener('equipment:reassigned', handler as EventListener);
  }, [expanded, depto.positions]);

  const getIconForTipo = (tipo?: string | null) => {
    if (!tipo) return null;
    const t = String(tipo).toLowerCase();
    if (t === 'desktop' || t === 'desktop pc' || t === 'pc') return desktopIcon;
    if (t === 'laptop' || t === 'notebook') return laptopIcon;
    // Soportar equipos tipo "mac" usando ícono dedicado
    if (t === 'mac') return macIcon;
    // Variantes específicas de Mac
    if (t === 'imac' || t === 'mac pro' || t === 'macpro') return desktopIcon;
    if (t === 'macbook' || t === 'macbook pro' || t === 'macbook air') return laptopIcon;
    if (t === 'celular' || t === 'cellphone' || t === 'telefono' || t === 'teléfono' || t === 'phone') return cellphoneIcon;
    if (t === 'tableta' || t === 'tablet' || t === 'ipad') return tabletIcon;
    return null;
  };

  const positions = useMemo(() => depto.positions ?? [], [depto.positions]);

  const openDetailsById = async (id: string) => {
    try {
      const e = await api.equipos.get(id);
      const item: EquipmentDetails = {
        id: String(e.id),
        numero_serie: e.numero_serie,
        tipo: e.tipo,
        marca: e.marca ?? null,
        modelo: e.modelo ?? null,
        fecha_compra: e.fecha_compra ?? null,
        vida_util_meses: e.vida_util_meses ?? null,
        estado: e.estado,
        notas: e.notas ?? null,
        procesador: e.procesador ?? null,
        memoria_ram_gb: e.memoria_ram_gb ?? null,
        almacenamiento_marca: e.almacenamiento_marca ?? null,
        almacenamiento_tipo: e.almacenamiento_tipo ?? null,
        almacenamiento_capacidad_gb: e.almacenamiento_capacidad_gb ?? null,
      };
      setDetailsItem(item);
      setDetailsOpen(true);
    } catch (err) {
      console.error('No se pudo cargar el detalle del equipo', err);
    }
  };

  return (
    <div className={`${styles.card} ${isDragging ? styles.dragging : ''}`}>
      <div
        className={styles.header}
        draggable={!!dragEnabledUntil && Date.now() < dragEnabledUntil}
        onDragStart={(e) => {
          if (!!dragEnabledUntil && Date.now() < dragEnabledUntil) {
            e.dataTransfer.setData('text/plain', depto.id);
            e.dataTransfer.effectAllowed = 'move';
            // Create a custom drag image for nicer ghosting
            try {
              const ghost = document.createElement('div');
              ghost.style.position = 'fixed';
              ghost.style.top = '-1000px';
              ghost.style.left = '-1000px';
              ghost.style.pointerEvents = 'none';
              ghost.style.background = '#fff';
              ghost.style.border = '1px solid rgba(0,0,0,0.12)';
              ghost.style.boxShadow = '0 8px 24px rgba(0,0,0,0.15)';
              ghost.style.borderRadius = '12px';
              ghost.style.padding = '10px 12px';
              ghost.style.font = '500 14px system-ui, -apple-system, Segoe UI, Roboto, Ubuntu, Cantarell, Noto Sans, Helvetica Neue, Arial';
              ghost.style.color = '#0f172a';
              ghost.style.opacity = '0.9';
              ghost.textContent = depto.nombre;
              document.body.appendChild(ghost);
              dragImageEl.current = ghost;
              e.dataTransfer.setDragImage(ghost, 8, 8);
            } catch {}
            setIsDragging(true);
          } else {
            e.preventDefault();
          }
        }}
        onDragEnd={() => {
          setIsDragging(false);
          // Cleanup custom drag image
          if (dragImageEl.current && dragImageEl.current.parentNode) {
            try { dragImageEl.current.parentNode.removeChild(dragImageEl.current); } catch {}
            dragImageEl.current = null;
          }
        }}
      >
        <button
          className={styles.chevronBtn}
          aria-label={expanded ? 'Contraer' : 'Expandir'}
          onClick={(e) => { e.stopPropagation(); setExpanded(v => !v); }}
        >
          <svg className={`${styles.chevron} ${expanded ? styles.chevronOpen : ''}`} width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M9 5l7 7-7 7" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <div className={styles.title} onClick={() => setExpanded(v => !v)}>
          {editing ? (
            <input
              className={styles.editInput}
              value={tempName}
              onChange={(e) => setTempName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setEditing(false); }}
              autoFocus
            />
          ) : (
            depto.nombre
          )}
        </div>
        <div className={styles.headerRight}>
          {expanded && (
            <button
              title="Añadir puesto"
              className={styles.addPosBtn}
              onClick={(e) => { e.stopPropagation(); onAddPosition(depto.id); }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                <path fill="currentColor" d="M11 11V5a1 1 0 1 1 2 0v6h6a1 1 0 1 1 0 2h-6v6a1 1 0 1 1-2 0v-6H5a1 1 0 1 1 0-2h6z"/>
              </svg>
            </button>
          )}
          <div className={styles.kebabWrap}>
            <button
              className={styles.kebabBtn}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={(e) => { e.stopPropagation(); setMenuOpen(v => !v); }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                <circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/>
              </svg>
            </button>
            {menuOpen && (
              <div className={styles.menu} role="menu">
                <button className={styles.menuItem} role="menuitem" onClick={() => { setEditing(true); setMenuOpen(false); }}>
                  Editar nombre
                </button>
                <button
                  className={styles.menuItem}
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setDragEnabledUntil(Date.now() + 6000);
                    showToast({ type: 'info', message: 'Arrastra el encabezado de la tarjeta para moverla (6s)' });
                  }}
                >
                  Mover
                </button>
                <button className={styles.menuItem} role="menuitem" onClick={() => { setMenuOpen(false); setConfirmDeleteStep1(true); }}>
                  Eliminar…
                </button>
              </div>
            )}
          </div>
        </div>
        {/* Double confirmation for deleting department */}
        <ConfirmModal
          open={confirmDeleteStep1}
          title="Eliminar departamento"
          message={`¿Seguro que deseas eliminar el departamento "${depto.nombre}"?`}
          confirmLabel="Continuar"
          cancelLabel="Cancelar"
          onCancel={() => setConfirmDeleteStep1(false)}
          onConfirm={() => { setConfirmDeleteStep1(false); setConfirmDeleteStep2(true); }}
        />
        <ConfirmModal
          open={confirmDeleteStep2}
          title="Confirmación final"
          message={`Esta acción es permanente y no se puede deshacer. Se eliminará "${depto.nombre}". ¿Deseas continuar?`}
          confirmLabel="Eliminar definitivamente"
          cancelLabel="Cancelar"
          onCancel={() => setConfirmDeleteStep2(false)}
          onConfirm={() => { setConfirmDeleteStep2(false); onDelete(depto.id); }}
        />
      </div>
      <div
        className={`${styles.body} ${styles.bodyCollapse} ${expanded ? styles.open : ''} ${isBodyDropTarget ? styles.dropTarget : ''}`}
          onDragOver={(e) => {
            // allow drops of position drags (we use a 'position:' prefix)
            const txt = e.dataTransfer.getData('text/plain');
            if (txt && txt.startsWith('position:')) {
              e.preventDefault();
              setIsBodyDropTarget(true);
            }
          }}
          onDragLeave={() => {
            setIsBodyDropTarget(false);
          }}
          onDrop={async (e) => {
            e.preventDefault();
            setIsBodyDropTarget(false);
            const txt = e.dataTransfer.getData('text/plain');
            if (!txt || !txt.startsWith('position:')) return;
            const posId = txt.slice('position:'.length);
            // if already in this department, ignore
            const already = (depto.positions || []).some(pp => String(pp.id) === String(posId));
            if (already) return;
            try {
              if ((onMovePosition as any)) {
                await (onMovePosition as any)(posId, depto.id);
              } else {
                await api.positions.update(posId, { department_id: depto.id });
                showToast({ type: 'success', message: 'Puesto movido' });
              }
            } catch {
              showToast({ type: 'error', message: 'No se pudo mover el puesto' });
            }
          }}
      >
          <div className={styles.equipos}>
            {positions.length === 0 && (
              <div className={styles.emptyHint}>No hay puestos aún. Usa el botón + del encabezado para añadir uno.</div>
            )}
            {positions.map((p, idx) => {
              const assigned = byPositionEquipments[p.id] || [];
              return (
              <div
                key={p.id}
                className={`${styles.equipo} ${styles.posRow} ${styles.posEnter} ${dragOverPositionId===p.id ? styles.dropTarget : ''}`}
                style={{ animationDelay: `${Math.min(idx * 40, 240)}ms` }}
                draggable={!!posDragEnabledUntil[p.id] && Date.now() < posDragEnabledUntil[p.id]}
                onDragStart={(e) => {
                  if (!!posDragEnabledUntil[p.id] && Date.now() < posDragEnabledUntil[p.id]) {
                    e.dataTransfer.setData('text/plain', `position:${p.id}`);
                    e.dataTransfer.effectAllowed = 'move';
                  } else {
                    e.preventDefault();
                  }
                }}
                onDragEnd={() => { /* no-op */ }}
                onDragOver={(e) => { e.preventDefault(); setDragOverPositionId(p.id); }}
                onDragLeave={() => setDragOverPositionId(d => d===p.id ? null : d)}
                onDrop={async (e) => {
                  e.preventDefault();
                  const eqId = e.dataTransfer.getData('text/plain');
                  setDragOverPositionId(null);
                  if (!eqId) return;
                  if (eqId.startsWith('position:')) {
                    // ignore here (position drops handled at body level)
                    return;
                  }
                  // if it's already in this position, ignore
                  const already = (byPositionEquipments[p.id] || []).some(a => a.id === eqId);
                  if (already) return;
                  // find source position id
                  let fromPosId: string | null = null;
                  for (const [posId, arr] of Object.entries(byPositionEquipments)) {
                    if (arr.some(a => a.id === eqId)) { fromPosId = posId; break; }
                  }
                  setConfirmDnD({ open: true, eqId, fromPosId, toPosId: p.id, toPosName: p.nombre });
                }}
              >
                <div className={styles.posLeft}>
                  {editingPosId === p.id ? (
                    <input
                      className={styles.editInput}
                      value={tempPosName}
                      onChange={(e) => setTempPosName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          const newName = tempPosName.trim();
                          if (newName) {
                            onUpdatePosition?.(p.id, { nombre: newName });
                          }
                          setEditingPosId(null);
                        }
                        if (e.key === 'Escape') setEditingPosId(null);
                      }}
                      autoFocus
                    />
                  ) : (
                    <span className={styles.posName}>{p.nombre}</span>
                  )}
                  {/* Visual cue for nivel_uso */}
                  {(
                    () => {
                      const lvl = (p.nivel_uso ?? 'medium');
                      const label = lvl === 'high' ? 'Alto' : lvl === 'low' ? 'Bajo' : 'Medio';
                      const color = lvl === 'high' ? '#ef4444' : lvl === 'low' ? '#3b82f6' : '#f59e0b';
                      return (
                        <span
                          style={{
                            marginLeft: 8,
                            padding: '2px 8px',
                            fontSize: 12,
                            borderRadius: 999,
                            background: `${color}22`,
                            color,
                            border: `1px solid ${color}55`,
                          }}
                          title={`Nivel de uso: ${label}`}
                        >
                          {label}
                        </span>
                      );
                    }
                  )()}
                  {/* Inline select to update nivel_uso */}
                  <select
                    value={p.nivel_uso ?? 'medium'}
                    onChange={(e) => {
                      const next = e.target.value as 'low'|'medium'|'high';
                      onUpdatePosition?.(p.id, { nivel_uso: next });
                    }}
                    style={{ marginLeft: 8, padding: '2px 6px', fontSize: 12 }}
                    title="Cambiar nivel de uso"
                  >
                    <option value="low">Bajo</option>
                    <option value="medium">Medio</option>
                    <option value="high">Alto</option>
                  </select>
                  {assigned.length > 0 && (
                    <span className={styles.posIcons}>
                      {assigned.map(a => {
                        const ic = getIconForTipo(a.tipo);
                        if (!ic) return null;
                        return (
                          <img
                            key={a.id}
                            className={styles.posIcon}
                            src={ic}
                            alt={a.tipo || 'equipo'}
                            title={a.tipo || 'equipo'}
                            onClick={() => openDetailsById(a.id)}
                            draggable
                            onDragStart={(e) => { e.dataTransfer.setData('text/plain', a.id); e.dataTransfer.effectAllowed = 'move'; }}
                          />
                        );
                      })}
                    </span>
                  )}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <button
                    className={styles.iconBtn}
                    title="Asignar equipo"
                    onClick={() => { setAssignModal({ open: true, positionId: p.id }); setAssignForName(p.nombre); }}
                  >
                    <img className={styles.iconImg} src={addIcon} alt="Asignar equipo" />
                  </button>
                  <div className={styles.kebabWrap}>
                    <button
                      className={styles.kebabBtn}
                      aria-haspopup="menu"
                      aria-expanded={posMenuOpenId === p.id}
                      onClick={(e) => { e.stopPropagation(); setPosMenuOpenId(id => id === p.id ? null : p.id); setEditingPosId(null); }}
                    >
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                        <circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/>
                      </svg>
                    </button>
                    {posMenuOpenId === p.id && (
                      <div className={styles.menu} role="menu">
                        <button
                          className={styles.menuItem}
                          role="menuitem"
                          onClick={() => {
                            setTempPosName(p.nombre);
                            setEditingPosId(p.id);
                            setPosMenuOpenId(null);
                          }}
                        >
                          Editar nombre
                        </button>
                        <button
                          className={styles.menuItem}
                          role="menuitem"
                          onClick={async () => {
                            // Enable dragging this position for a few seconds, like departments
                            setPosMenuOpenId(null);
                            setPosDragEnabledUntil((m) => ({ ...m, [p.id]: Date.now() + 6000 }));
                            showToast({ type: 'info', message: 'Arrastra el puesto hacia otro departamento (6s)' });
                          }}
                        >
                          Mover
                        </button>
                        <button
                          className={styles.menuItem}
                          role="menuitem"
                          onClick={() => { setConfirmDeletePosId(p.id); setPosMenuOpenId(null); }}
                        >
                          Eliminar…
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )})}
            {/* Equipment details modal reused from Equipos page */}
            <EquipmentDetailsModal open={detailsOpen} item={detailsItem} onClose={() => setDetailsOpen(false)} />
            {/* Confirm modal for drag-and-drop reassignment */}
            <ConfirmModal
              open={confirmDnD.open}
              title="Reasignar equipo"
              message={confirmDnD.toPosName ? `¿Deseas reasignar este equipo al puesto "${confirmDnD.toPosName}"?` : '¿Deseas reasignar este equipo?'}
              confirmLabel="Reasignar"
              cancelLabel="Cancelar"
              onCancel={() => setConfirmDnD({ open: false, eqId: null, fromPosId: null, toPosId: null, toPosName: null })}
              onConfirm={async () => {
                const eqId = confirmDnD.eqId; const toPosId = confirmDnD.toPosId; const toPosName = confirmDnD.toPosName; const fromPosId = confirmDnD.fromPosId;
                setConfirmDnD({ open: false, eqId: null, fromPosId: null, toPosId: null, toPosName: null });
                if (!eqId || !toPosId) return;
                try {
                  await api.equipos.update(eqId, { position_id: toPosId });
                  // refresh mapping for this dept
                  const items = await api.equipos.list();
                  const map: Record<string, { id: string; tipo?: string | null }[]> = {};
                  const positionIds = new Set((depto.positions ?? []).map(px => px.id));
                  (items || []).forEach((ee: any) => {
                    if (!ee.position_id) return;
                    if (!positionIds.has(String(ee.position_id))) return;
                    const key = String(ee.position_id);
                    if (!map[key]) map[key] = [];
                    map[key].push({ id: String(ee.id), tipo: ee.tipo ?? null });
                  });
                  setByPositionEquipments(map);
                  window.dispatchEvent(new CustomEvent('equipment:reassigned', { detail: { eqId, positionId: toPosId } }));
                  // success toast with undo
                  showToast({
                    type: 'success',
                    message: toPosName ? `Equipo reasignado a "${toPosName}"` : 'Equipo reasignado',
                    actionLabel: fromPosId ? 'Deshacer' : undefined,
                    onAction: fromPosId ? async () => {
                      try {
                        await api.equipos.update(eqId, { position_id: fromPosId });
                        const items2 = await api.equipos.list();
                        const map2: Record<string, { id: string; tipo?: string | null }[]> = {};
                        const positionIds2 = new Set((depto.positions ?? []).map(px => px.id));
                        (items2 || []).forEach((ee: any) => {
                          if (!ee.position_id) return;
                          if (!positionIds2.has(String(ee.position_id))) return;
                          const key2 = String(ee.position_id);
                          if (!map2[key2]) map2[key2] = [];
                          map2[key2].push({ id: String(ee.id), tipo: ee.tipo ?? null });
                        });
                        setByPositionEquipments(map2);
                        window.dispatchEvent(new CustomEvent('equipment:reassigned', { detail: { eqId, positionId: fromPosId } }));
                        showToast({ type: 'success', message: 'Reasignación revertida' });
                      } catch (err) {
                        showToast({ type: 'error', message: 'No se pudo deshacer la reasignación' });
                      }
                    } : undefined,
                  });
                } catch (err) {
                  showToast({ type: 'error', message: 'No se pudo reasignar el equipo' });
                }
              }}
            />
            <AssignEquipmentModal
              open={assignModal.open}
              positionName={assignForName}
              onConfirm={async (eqId: string) => {
                if (!eqId || !assignModal.positionId) { setAssignModal({ open: false, positionId: null }); return; }
                try {
                  await api.equipos.update(eqId, { position_id: assignModal.positionId });
                  // Refresh mapping for all positions in this dept to stay consistent
                  try {
                    const items = await api.equipos.list();
                    const map: Record<string, { id: string; tipo?: string | null }[]> = {};
                    const positionIds = new Set((depto.positions ?? []).map(p => p.id));
                    (items || []).forEach((e: any) => {
                      if (!e.position_id) return;
                      if (!positionIds.has(String(e.position_id))) return;
                      const key = String(e.position_id);
                      if (!map[key]) map[key] = [];
                      map[key].push({ id: String(e.id), tipo: e.tipo ?? null });
                    });
                    setByPositionEquipments(map);
                    // Notify other DepartmentCards to refresh if needed
                    window.dispatchEvent(new CustomEvent('equipment:reassigned', { detail: { eqId, positionId: assignModal.positionId } }));
                  } catch {}
                } catch (e) {
                  console.error('Error al asignar equipo', e);
                } finally {
                  setAssignModal({ open: false, positionId: null });
                }
              }}
              onCancel={() => setAssignModal({ open: false, positionId: null })}
            />
            {/* Confirm delete position */}
            <ConfirmModal
              open={!!confirmDeletePosId}
              title="Eliminar puesto"
              message={"¿Seguro que deseas eliminar este puesto?"}
              confirmLabel="Eliminar"
              cancelLabel="Cancelar"
              onCancel={() => setConfirmDeletePosId(null)}
              onConfirm={async () => {
                const pid = confirmDeletePosId;
                setConfirmDeletePosId(null);
                if (!pid) return;
                try {
                  if ((onDeletePosition as any)) {
                    await (onDeletePosition as any)(pid);
                  } else {
                    await api.positions.delete(pid);
                    showToast({ type: 'success', message: 'Puesto eliminado' });
                  }
                } catch (e) {
                  showToast({ type: 'error', message: 'No se pudo eliminar el puesto' });
                }
              }}
            />
            {/* Move position modal */}
            <PromptModal
              open={movePosModal.open}
              title="Mover puesto a otro departamento"
              description="Selecciona el departamento de destino"
              placeholder="Buscar o escribir ID"
              confirmLabel="Mover"
              cancelLabel="Cancelar"
              onCancel={() => setMovePosModal({ open: false, positionId: null })}
              onConfirm={async (value: string) => {
                const pid = movePosModal.positionId;
                setMovePosModal({ open: false, positionId: null });
                if (!pid) return;
                const target = value?.trim();
                if (!target) return;
                try {
                  if ((onMovePosition as any)) {
                    await (onMovePosition as any)(pid, target);
                  } else {
                    await api.positions.update(pid, { department_id: target });
                    showToast({ type: 'success', message: 'Puesto movido' });
                  }
                } catch (e) {
                  showToast({ type: 'error', message: 'No se pudo mover el puesto' });
                }
              }}
            />
          </div>
      </div>
    </div>
  );
}
