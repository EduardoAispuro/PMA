import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import styles from './AssignEquipmentModal.module.css';
import { api } from '../../../../lib/api';
import '../../../../components/ui/PromptModal/PromptModal.css';

export type AssignEquipmentModalProps = {
  open: boolean;
  positionName?: string;
  onConfirm: (equipmentId: string) => void | Promise<void>;
  onCancel: () => void;
};

type EquipmentLite = {
  id: string;
  numero_serie?: string | null;
  tipo?: string | null;
  marca?: string | null;
  modelo?: string | null;
  estado?: string | null;
  procesador?: string | null;
  memoria_ram_gb?: number | null;
  fecha_compra?: string | null;
  vida_util_meses?: number | null;
  almacenamiento_marca?: string | null;
  almacenamiento_tipo?: string | null;
  almacenamiento_capacidad_gb?: number | null;
  software?: Record<string, any> | null;
  hardware?: Record<string, any> | null;
  notas?: string | null;
};

export default function AssignEquipmentModal({ open, positionName, onConfirm, onCancel }: AssignEquipmentModalProps) {
  const [items, setItems] = useState<EquipmentLite[]>([]);
  const [loading, setLoading] = useState(false);
  const [q, setQ] = useState('');
  const [tipo, setTipo] = useState<string>('');
  const [soloDisponibles, setSoloDisponibles] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [manualId, setManualId] = useState('');

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await api.equipos.list({ unassigned_only: soloDisponibles });
        if (cancelled) return;
        const mapped: EquipmentLite[] = (res || []).map((e: any) => ({
          id: String(e.id),
          numero_serie: e.numero_serie ?? null,
          tipo: e.tipo ?? null,
          marca: e.marca ?? null,
          modelo: e.modelo ?? null,
          estado: e.estado ?? null,
          procesador: e.procesador ?? null,
          memoria_ram_gb: e.memoria_ram_gb ?? null,
          fecha_compra: e.fecha_compra ?? null,
          vida_util_meses: e.vida_util_meses ?? null,
          almacenamiento_marca: e.almacenamiento_marca ?? null,
          almacenamiento_tipo: e.almacenamiento_tipo ?? null,
          almacenamiento_capacidad_gb: e.almacenamiento_capacidad_gb ?? null,
          software: e.software ?? null,
          hardware: e.hardware ?? null,
          notas: e.notas ?? null,
        }));
        setItems(mapped);
      } catch (e) {
        console.error('Error cargando equipos', e);
        setItems([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [open, soloDisponibles]);

  useEffect(() => {
    if (!open) return;
    setSelectedId(null);
    setQ('');
    setTipo('');
    setManualId('');
  }, [open]);

  const tipos = useMemo(() => {
    const s = new Set<string>();
    items.forEach(i => { if (i.tipo) s.add(i.tipo); });
    return ['', ...Array.from(s)];
  }, [items]);

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    return items.filter(i => {
      if (tipo && i.tipo !== tipo) return false;
      if (!t) return true;
      const fields = [i.numero_serie, i.marca, i.modelo, i.tipo, i.estado, i.procesador, String(i.memoria_ram_gb ?? '')];
      return fields.some(v => String(v || '').toLowerCase().includes(t));
    });
  }, [items, q, tipo]);

  const selected = useMemo(() => filtered.find(i => i.id === selectedId) || items.find(i => i.id === selectedId) || null, [filtered, items, selectedId]);

  // prevent background scroll while open
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  const handleConfirm = async () => {
    const id = selectedId || (manualId.trim() || null);
    if (!id) return;
    await onConfirm(id);
  };

  const renderKV = (obj?: Record<string, any> | null) => {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
    const entries = Object.entries(obj);
    if (!entries.length) return null;
    return (
      <div className={styles.kvList}>
        {entries.map(([k, v]) => (
          <div key={k} className={styles.kvItem}>
            <div className={styles.kvKey}>{k}</div>
            <div className={styles.kvValue}>{typeof v === 'object' ? JSON.stringify(v) : String(v)}</div>
          </div>
        ))}
      </div>
    );
  };

  const modalEl = (
    <div className="pm-backdrop" onClick={onCancel}>
      <div className="pm-modal pm-modal--wide" onClick={(e) => e.stopPropagation()} style={{ width: '98vw', maxWidth: '2000px', minWidth: '1200px' }}>
        <div className="pm-header">
          <h3 className="pm-title">Asignar equipo al puesto</h3>
        </div>
        <p className="pm-desc">{positionName ? `Puesto: ${positionName}.` : ''} Selecciona un equipo o ingresa un UUID en Avanzado.</p>

        <div className={styles.wrapper}>
          <div className={styles.left}>
            <div className={styles.controls}>
              <input className={styles.input} placeholder="Buscar (serie, marca, modelo)" value={q} onChange={e=>setQ(e.target.value)} />
              <select className={styles.input} value={tipo} onChange={e=>setTipo(e.target.value)}>
                {tipos.map(t => (<option key={t} value={t}>{t || 'Todos los tipos'}</option>))}
              </select>
              <label className={styles.checkbox}>
                <input type="checkbox" checked={soloDisponibles} onChange={e=>setSoloDisponibles(e.target.checked)} /> Solo disponibles
              </label>
            </div>
            <div className={styles.list} style={{ minHeight: 200 }}>
              {loading ? (
                <div style={{ padding: '.5rem' }}>Cargando…</div>
              ) : filtered.length === 0 ? (
                <div style={{ padding: '.5rem', color: '#475569' }}>Sin resultados</div>
              ) : (
                <div role="list">
                  {filtered.map(i => (
                    <div key={i.id} role="listitem" className={`${styles.row} ${selectedId === i.id ? styles.rowSelected : ''}`} onClick={()=>setSelectedId(i.id)}>
                      <div>
                        <div className={styles.rowTitle}>{i.numero_serie || i.id}</div>
                        <div className={styles.rowMeta}>{[i.tipo, [i.marca, i.modelo].filter(Boolean).join(' '), i.procesador, i.memoria_ram_gb != null ? `${i.memoria_ram_gb} GB RAM` : ''].filter(Boolean).join(' · ')}</div>
                      </div>
                      <div>
                        <span className={styles.badge}>{i.estado || '—'}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className={styles.accordion}>
              <div className={styles.accordionHeader} onClick={()=>setShowAdvanced(v=>!v)}>
                {showAdvanced ? 'Avanzado ▲' : 'Avanzado ▼'}
              </div>
              {showAdvanced && (
                <div className={styles.accordionBody}>
                  <input className={styles.input} placeholder="UUID del equipo" value={manualId} onChange={e=>setManualId(e.target.value)} />
                </div>
              )}
            </div>
          </div>
          <div className={styles.preview}>
            {!selected ? (
              <div style={{ color: '#475569' }}>Selecciona un equipo para ver detalles</div>
            ) : (
              <div>
                <div className={styles.previewTitle}>{selected.numero_serie || selected.id}</div>
                <div className={styles.kvList}>
                  <div className={styles.kvItem}>
                    <div className={styles.kvKey}>Serie</div>
                    <div className={styles.kvValue}>
                      <div className={styles.tags}>
                        <span className={styles.tag}>{selected.numero_serie || selected.id}</span>
                      </div>
                    </div>
                  </div>
                  <div className={styles.kvItem}>
                    <div className={styles.kvKey}>Tipo</div>
                    <div className={styles.kvValue}>
                      {selected.tipo ? (
                        <div className={styles.tags}><span className={styles.tag}>{selected.tipo}</span></div>
                      ) : '—'}
                    </div>
                  </div>
                  <div className={styles.kvItem}>
                    <div className={styles.kvKey}>Marca / Modelo</div>
                    <div className={styles.kvValue}>
                      {(selected.marca || selected.modelo) ? (
                        <div className={styles.tags}>
                          {selected.marca && <span className={styles.tag}>{selected.marca}</span>}
                          {selected.modelo && <span className={styles.tag}>{selected.modelo}</span>}
                        </div>
                      ) : '—'}
                    </div>
                  </div>
                  <div className={styles.kvItem}>
                    <div className={styles.kvKey}>Estado</div>
                    <div className={styles.kvValue}>
                      {selected.estado ? (
                        <div className={styles.tags}><span className={styles.tag}>{selected.estado}</span></div>
                      ) : '—'}
                    </div>
                  </div>
                  <div className={styles.kvItem}>
                    <div className={styles.kvKey}>Fecha de compra</div>
                    <div className={styles.kvValue}>
                      {selected.fecha_compra ? (
                        <div className={styles.tags}><span className={styles.tag}>{new Date(selected.fecha_compra).toLocaleDateString()}</span></div>
                      ) : '—'}
                    </div>
                  </div>
                  <div className={styles.kvItem}>
                    <div className={styles.kvKey}>Vida útil</div>
                    <div className={styles.kvValue}>
                      {selected.vida_util_meses != null ? (
                        <div className={styles.tags}><span className={styles.tag}>{`${selected.vida_util_meses} meses`}</span></div>
                      ) : '—'}
                    </div>
                  </div>
                </div>
                <div style={{ marginTop: '.25rem' }}>
                  <div className={styles.rowTitle}>Hardware</div>
                  <div className={styles.kvList}>
                    <div className={styles.kvItem}>
                      <div className={styles.kvKey}>CPU</div>
                      <div className={styles.kvValue}>
                        {selected.procesador ? (
                          <div className={styles.tags}>
                            <span className={styles.tag}>{selected.procesador}</span>
                          </div>
                        ) : '—'}
                      </div>
                    </div>
                    <div className={styles.kvItem}>
                      <div className={styles.kvKey}>RAM</div>
                      <div className={styles.kvValue}>
                        {selected.memoria_ram_gb != null ? (
                          <div className={styles.tags}>
                            <span className={styles.tag}>{`${selected.memoria_ram_gb} GB`}</span>
                          </div>
                        ) : '—'}
                      </div>
                    </div>
                    <div className={styles.kvItem}>
                      <div className={styles.kvKey}>Almacenamiento</div>
                      <div className={styles.kvValue}>
                        {(selected.almacenamiento_marca || selected.almacenamiento_tipo || selected.almacenamiento_capacidad_gb != null) ? (
                          <div className={styles.tags}>
                            {selected.almacenamiento_marca && <span className={styles.tag}>{selected.almacenamiento_marca}</span>}
                            {selected.almacenamiento_tipo && <span className={styles.tag}>{selected.almacenamiento_tipo}</span>}
                            {selected.almacenamiento_capacidad_gb != null && <span className={styles.tag}>{`${selected.almacenamiento_capacidad_gb} GB`}</span>}
                          </div>
                        ) : '—'}
                      </div>
                    </div>
                  </div>
                  {renderKV(selected.hardware) || <div className={styles.kvValue}>—</div>}
                </div>
                <div style={{ marginTop: '.25rem' }}>
                  <div className={styles.rowTitle}>Notas</div>
                  <div style={{ fontSize: 12, color: '#334155' }}>{selected.notas || '—'}</div>
                </div>
                <div style={{ marginTop: '.25rem' }}>
                  <div className={styles.rowTitle}>Software</div>
                  {renderKV(selected.software) || <div className={styles.kvValue}>—</div>}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className={styles.footer}>
          <button className={styles.btn} onClick={onCancel}>Cancelar</button>
          <button className={`${styles.btn} ${styles.btnPrimary}`} onClick={handleConfirm} disabled={!selectedId && !manualId.trim()}>Asignar</button>
        </div>
      </div>
    </div>
  );

  return open ? createPortal(modalEl, document.body) : null;
}
