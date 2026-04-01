import { useEffect, useRef, useState } from 'react';
import styles from './EquipmentFormModal.module.css';
import '../../../../components/ui/PromptModal/PromptModal.css';

export type EquipmentFormValues = {
  numero_serie: string;
  tipo: string;
  marca?: string | null;
  modelo?: string | null;
  fecha_compra?: string | null;
  vida_util_meses?: number | null;
  estado: string;
  notas?: string | null;
  // Nuevos campos explícitos
  procesador?: string | null;
  memoria_ram_gb?: number | null;
  almacenamiento_marca?: string | null;
  almacenamiento_tipo?: string | null;
  almacenamiento_capacidad_gb?: number | null;
  // Segundo dispositivo de almacenamiento (opcional)
  almacenamiento2_marca?: string | null;
  almacenamiento2_tipo?: string | null;
  almacenamiento2_capacidad_gb?: number | null;
  // Software (como lista de programas/licencias)
  software_items?: string[] | null;
  // Nivel de uso del equipo (categorico)
  factor_uso_nivel?: 'low' | 'medium' | 'high' | null;
};

export function EquipmentFormModal({
  open,
  onCancel,
  onConfirm,
  initialValues,
  mode = 'create',
}: {
  open: boolean;
  onCancel: () => void;
  onConfirm: (values: EquipmentFormValues) => void | Promise<void>;
  initialValues?: Partial<EquipmentFormValues>;
  mode?: 'create' | 'edit';
}) {
  const [values, setValues] = useState<EquipmentFormValues>({
    numero_serie: '',
    tipo: 'pc',
    marca: '',
    modelo: '',
    fecha_compra: '',
    vida_util_meses: undefined,
    estado: 'Activo',
    notas: '',
    almacenamiento2_marca: null,
    almacenamiento2_tipo: null,
    almacenamiento2_capacidad_gb: null,
    factor_uso_nivel: null,
  });
  const [submitting, setSubmitting] = useState(false);
  const firstInputRef = useRef<HTMLInputElement | null>(null);
  const chipInputRef = useRef<HTMLInputElement | null>(null);
  const [vidaUtilYears, setVidaUtilYears] = useState<number | ''>('');
  // Campos adicionales
  const [cpuSelect, setCpuSelect] = useState<'Intel i3' | 'Intel i5' | 'Intel i7' | 'Intel i9' | 'Otro'>('Intel i5');
  const [cpuOther, setCpuOther] = useState('');
  const [ramSelect, setRamSelect] = useState<'1'|'2'|'4'|'8'|'16'|'32'|'64'|'128'|'Otro'>('8');
  const [ramOther, setRamOther] = useState('');
  const [storageBrandSelect, setStorageBrandSelect] = useState<'Kingstone'|'Western Digital'|'SeaGate'|'Otro'>('Kingstone');
  const [storageBrandOther, setStorageBrandOther] = useState('');
  const [storageType, setStorageType] = useState<'HDD'|'SSD'|'Nvme'>('SSD');
  const [storageCapacitySelect, setStorageCapacitySelect] = useState<'64'|'128'|'256'|'512'|'1024'|'2048'|'Otro'>('256');
  const [storageCapacityOther, setStorageCapacityOther] = useState('');
  // Software UI (chips: lista de items + input)
  const [softwareItems, setSoftwareItems] = useState<string[]>([]);
  const [softwareInput, setSoftwareInput] = useState('');

  useEffect(() => {
    if (open) {
      // Prefill values in edit mode
      if (initialValues) {
        setValues(v => ({
          numero_serie: initialValues.numero_serie ?? v.numero_serie,
          tipo: initialValues.tipo ?? v.tipo,
          marca: initialValues.marca ?? v.marca,
          modelo: initialValues.modelo ?? v.modelo,
          fecha_compra: initialValues.fecha_compra ?? v.fecha_compra,
          vida_util_meses: initialValues.vida_util_meses ?? v.vida_util_meses,
          estado: initialValues.estado ?? v.estado,
          notas: initialValues.notas ?? v.notas,
          procesador: initialValues.procesador ?? v.procesador,
          memoria_ram_gb: initialValues.memoria_ram_gb ?? v.memoria_ram_gb,
          almacenamiento_marca: initialValues.almacenamiento_marca ?? v.almacenamiento_marca,
          almacenamiento_tipo: initialValues.almacenamiento_tipo ?? v.almacenamiento_tipo,
          almacenamiento_capacidad_gb: initialValues.almacenamiento_capacidad_gb ?? v.almacenamiento_capacidad_gb,
          almacenamiento2_marca: initialValues.almacenamiento2_marca ?? v.almacenamiento2_marca,
          almacenamiento2_tipo: initialValues.almacenamiento2_tipo ?? v.almacenamiento2_tipo,
          almacenamiento2_capacidad_gb: initialValues.almacenamiento2_capacidad_gb ?? v.almacenamiento2_capacidad_gb,
          factor_uso_nivel: initialValues.factor_uso_nivel ?? v.factor_uso_nivel,
        }));
        // Init auxiliary UI state for selects when editing
        if (initialValues.procesador) {
          const preset = ['Intel i3','Intel i5','Intel i7','Intel i9'] as const;
          if (preset.includes(initialValues.procesador as any)) setCpuSelect(initialValues.procesador as any);
          else { setCpuSelect('Otro'); setCpuOther(initialValues.procesador); }
        }
        if (initialValues.memoria_ram_gb != null) {
          const r = String(initialValues.memoria_ram_gb) as any;
          const allowed = ['1','2','4','8','16','32','64','128'] as const;
          if ((allowed as readonly string[]).includes(r)) setRamSelect(r);
          else { setRamSelect('Otro'); setRamOther(String(initialValues.memoria_ram_gb)); }
        }
        if (initialValues.almacenamiento_marca) {
          const brands = ['Kingstone','Western Digital','SeaGate'] as const;
          if ((brands as readonly string[]).includes(initialValues.almacenamiento_marca)) setStorageBrandSelect(initialValues.almacenamiento_marca as any);
          else { setStorageBrandSelect('Otro'); setStorageBrandOther(initialValues.almacenamiento_marca); }
        }
        if (initialValues.almacenamiento_tipo) setStorageType(initialValues.almacenamiento_tipo as any);
        if (initialValues.almacenamiento_capacidad_gb != null) {
          const c = String(initialValues.almacenamiento_capacidad_gb) as any;
          const allowedC = ['64','128','256','512','1024','2048'] as const;
          if ((allowedC as readonly string[]).includes(c)) setStorageCapacitySelect(c);
          else { setStorageCapacitySelect('Otro'); setStorageCapacityOther(String(initialValues.almacenamiento_capacidad_gb)); }
        }
        setVidaUtilYears(initialValues.vida_util_meses != null ? Math.round((initialValues.vida_util_meses as number)/12) : '');
        setSoftwareItems((initialValues.software_items ?? []).filter(Boolean) as string[]);
        setSoftwareInput('');
      }
      setTimeout(() => firstInputRef.current?.focus(), 0);
    } else {
      // Reset auxiliary states when closing
      setCpuSelect('Intel i5'); setCpuOther('');
      setRamSelect('8'); setRamOther('');
      setStorageBrandSelect('Kingstone'); setStorageBrandOther('');
      setStorageType('SSD');
      setStorageCapacitySelect('256'); setStorageCapacityOther('');
      setVidaUtilYears('');
      setSoftwareItems([]);
      setSoftwareInput('');
      setValues({
        numero_serie: '', tipo: 'pc', marca: '', modelo: '', fecha_compra: '', vida_util_meses: undefined, estado: 'Activo', notas: '',
        almacenamiento2_marca: null, almacenamiento2_tipo: null, almacenamiento2_capacidad_gb: null,
        factor_uso_nivel: null,
      });
    }
  }, [open, initialValues]);

  const canSubmit = Boolean(
    values.numero_serie.trim() &&
    values.tipo.trim() &&
    (values.marca ?? '').toString().trim() &&
    (values.modelo ?? '').toString().trim() &&
    (values.fecha_compra ?? '').toString().trim() &&
    values.estado.trim() &&
    vidaUtilYears !== '' &&
    // CPU requerido
    (cpuSelect !== 'Otro' || cpuOther.trim()) &&
    // RAM requerida
    (ramSelect !== 'Otro' || ramOther.trim()) &&
    // Almacenamiento requerido
    (storageBrandSelect !== 'Otro' || storageBrandOther.trim()) &&
    storageType &&
    (storageCapacitySelect !== 'Otro' || storageCapacityOther.trim())
  );

  const handleConfirm = async () => {
    if (!canSubmit || submitting) return;
    try {
      setSubmitting(true);
      const vida_util_meses = vidaUtilYears === '' ? null : Math.round((vidaUtilYears as number) * 12);
      const cpu = cpuSelect === 'Otro' ? cpuOther.trim() : cpuSelect;
      const ramNumber = Number(ramSelect === 'Otro' ? ramOther.trim() : ramSelect);
      const storageBrand = storageBrandSelect === 'Otro' ? storageBrandOther.trim() : storageBrandSelect;
      const storageCapacityNumber = Number(storageCapacitySelect === 'Otro' ? storageCapacityOther.trim() : storageCapacitySelect);
      const software_items = softwareItems.map(s => s.trim()).filter(Boolean);
      await onConfirm({
        numero_serie: values.numero_serie.trim(),
        tipo: values.tipo.trim(),
        marca: values.marca?.trim() || null,
        modelo: values.modelo?.trim() || null,
        fecha_compra: values.fecha_compra?.trim() || null,
        vida_util_meses,
        estado: values.estado.trim(),
        notas: values.notas?.trim() || null,
        // Campos explícitos
        procesador: cpu,
        memoria_ram_gb: isNaN(ramNumber) ? null as any : ramNumber,
        almacenamiento_marca: storageBrand,
        almacenamiento_tipo: storageType,
        almacenamiento_capacidad_gb: isNaN(storageCapacityNumber) ? null as any : storageCapacityNumber,
        // Segundo almacenamiento (opcional) - usar valores del estado 'values'
        almacenamiento2_marca: (values.almacenamiento2_marca ?? '').toString().trim() || null,
        almacenamiento2_tipo: (values.almacenamiento2_tipo ?? '').toString().trim() || null,
        almacenamiento2_capacidad_gb: values.almacenamiento2_capacidad_gb == null ? null : Number(values.almacenamiento2_capacidad_gb),
        software_items: software_items.length ? software_items : null,
        factor_uso_nivel: values.factor_uso_nivel ?? null,
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div className="pm-backdrop" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget) onCancel(); }}>
      <div className="pm-modal" onKeyDown={(e) => { if (e.key === 'Escape') onCancel(); if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) handleConfirm(); }}>
        <div className="pm-header">
          <h2 className="pm-title">{mode === 'edit' ? 'Editar equipo' : 'Registrar nuevo equipo'}</h2>
          <p className="pm-desc">{mode === 'edit' ? 'Actualiza los datos del equipo seleccionado.' : 'Completa los datos del equipo. Los campos marcados con * son obligatorios.'}</p>
        </div>
        {/* Sección: Software (chips) */}
        <div className={styles.section}>
          <div className={styles.sectionTitle}>Software</div>
          <div className={styles.sectionGrid}>
            <div className={`${styles.field} ${styles.span2}`}>
              <div className={styles.chips} onClick={() => chipInputRef.current?.focus()}>
                {softwareItems.map((s, idx) => (
                  <span key={`${s}-${idx}`} className={styles.chip}>
                    <span className={styles.chipLabel}>{s}</span>
                    <button type="button" className={styles.chipRemove} aria-label={`Eliminar ${s}`} onClick={() => setSoftwareItems(items => items.filter((_, i) => i !== idx))}>×</button>
                  </span>
                ))}
                <input
                  ref={chipInputRef}
                  className={styles.chipInput}
                  placeholder={softwareItems.length ? '' : 'Escribe y presiona Enter para agregar (admite pegar con comas o saltos de línea)'}
                  value={softwareInput}
                  onChange={e => setSoftwareInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ',') {
                      e.preventDefault();
                      const raw = softwareInput.split(',');
                      const parts = raw.flatMap(r => r.split(/\r?\n/)).map(p => p.trim()).filter(Boolean);
                      if (parts.length) {
                        setSoftwareItems(prev => Array.from(new Set([...prev, ...parts])));
                        setSoftwareInput('');
                      }
                    } else if (e.key === 'Backspace' && !softwareInput && softwareItems.length) {
                      // Borrar el último chip si no hay texto
                      setSoftwareItems(prev => prev.slice(0, -1));
                    }
                  }}
                  onPaste={(e) => {
                    const text = e.clipboardData.getData('text');
                    if (text && (text.includes('\n') || text.includes(','))) {
                      e.preventDefault();
                      const parts = text.split(/[,\n\r]+/).map(p => p.trim()).filter(Boolean);
                      if (parts.length) setSoftwareItems(prev => Array.from(new Set([...prev, ...parts])));
                    }
                  }}
                />
              </div>
            </div>
          </div>
        </div>
        <div className={styles.formGrid}>
          <label className={styles.field}>Número de serie*<input ref={firstInputRef} required className="pm-input" value={values.numero_serie} onChange={e=>setValues(v=>({...v, numero_serie: e.target.value}))} placeholder="Ej. ABC123" /></label>
          <label className={styles.field}>Tipo*
            <select required className="pm-input" value={values.tipo} onChange={e=>setValues(v=>({...v, tipo: e.target.value}))}>
              <option value="pc">PC</option>
              <option value="laptop">Laptop</option>
              <option value="mac">Mac</option>
              <option value="otro">Otro</option>
            </select>
          </label>
          <label className={styles.field}>Marca*<input required className="pm-input" value={values.marca ?? ''} onChange={e=>setValues(v=>({...v, marca: e.target.value}))} placeholder="Dell, HP..." /></label>
          <label className={styles.field}>Modelo*<input required className="pm-input" value={values.modelo ?? ''} onChange={e=>setValues(v=>({...v, modelo: e.target.value}))} placeholder="Latitude 5420..." /></label>
          <label className={styles.field}>Fecha de compra*<input required type="date" className="pm-input" value={values.fecha_compra ?? ''} onChange={e=>setValues(v=>({...v, fecha_compra: e.target.value}))} /></label>
          <label className={styles.field}>Vida útil (años)*
            <input
              type="number"
              min={0}
              step={1}
              className="pm-input"
              value={vidaUtilYears === '' ? '' : String(vidaUtilYears)}
              onChange={e=>{
                const val = e.target.value;
                setVidaUtilYears(val === '' ? '' : Math.max(0, Number(val)));
              }}
              placeholder="Por ejemplo: 3"
              required
            />
          </label>
          {/* Sección: Procesador */}
          <div className={styles.section}>
            <div className={styles.sectionTitle}>Procesador</div>
            <div className={styles.sectionGrid}>
              <label className={styles.field}>Procesador*
                <select required className="pm-input" value={cpuSelect} onChange={e=>setCpuSelect(e.target.value as any)}>
                  <option value="Intel i3">Intel i3</option>
                  <option value="Intel i5">Intel i5</option>
                  <option value="Intel i7">Intel i7</option>
                  <option value="Intel i9">Intel i9</option>
                  <option value="Otro">Otro</option>
                </select>
              </label>
              <label className={`${styles.field} ${styles.reserve} ${cpuSelect === 'Otro' ? '' : styles.hidden}`}>Especificar procesador*
                <input required className="pm-input" value={cpuOther} onChange={e=>setCpuOther(e.target.value)} placeholder="Ej. Ryzen 5 5600G" />
              </label>
            </div>
          </div>

          {/* Sección: Memoria RAM */}
          <div className={styles.section}>
            <div className={styles.sectionTitle}>Memoria RAM</div>
            <div className={styles.sectionGrid}>
              <label className={styles.field}>Memoria RAM*
                <select required className="pm-input" value={ramSelect} onChange={e=>setRamSelect(e.target.value as any)}>
                  <option value="1">1 GB</option>
                  <option value="2">2 GB</option>
                  <option value="4">4 GB</option>
                  <option value="8">8 GB</option>
                  <option value="16">16 GB</option>
                  <option value="32">32 GB</option>
                  <option value="64">64 GB</option>
                  <option value="128">128 GB</option>
                  <option value="Otro">Otro</option>
                </select>
              </label>
              <label className={`${styles.field} ${styles.reserve} ${ramSelect === 'Otro' ? '' : styles.hidden}`}>Especificar RAM (GB)*
                <input required type="number" min={1} className="pm-input" value={ramOther} onChange={e=>setRamOther(e.target.value)} placeholder="Ej. 12" />
              </label>
            </div>
          </div>

          {/* Sección: Almacenamiento */}
          <div className={styles.section}>
            <div className={styles.sectionTitle}>Almacenamiento</div>
            <div className={styles.inlineRow}>
              <label className={styles.field}>Marca*
                <select required className="pm-input" value={storageBrandSelect} onChange={e=>setStorageBrandSelect(e.target.value as any)}>
                  <option value="Kingstone">Kingstone</option>
                  <option value="Western Digital">Western Digital</option>
                  <option value="SeaGate">SeaGate</option>
                  <option value="Otro">Otro</option>
                </select>
              </label>
              <label className={styles.field}>Tipo*
                <select required className="pm-input" value={storageType} onChange={e=>setStorageType(e.target.value as any)}>
                  <option value="HDD">HDD</option>
                  <option value="SSD">SSD</option>
                  <option value="Nvme">Nvme</option>
                </select>
              </label>
              <label className={styles.field}>Capacidad (GB)*
                <select required className="pm-input" value={storageCapacitySelect} onChange={e=>setStorageCapacitySelect(e.target.value as any)}>
                  <option value="64">64</option>
                  <option value="128">128</option>
                  <option value="256">256</option>
                  <option value="512">512</option>
                  <option value="1024">1024</option>
                  <option value="2048">2048</option>
                  <option value="Otro">Otro</option>
                </select>
              </label>
            </div>
            <div className={styles.inlineRow}>
              <label className={`${styles.field} ${styles.reserve} ${storageBrandSelect === 'Otro' ? '' : styles.hidden}`}>Especificar marca*
                <input required className="pm-input" value={storageBrandOther} onChange={e=>setStorageBrandOther(e.target.value)} placeholder="Ej. Samsung" />
              </label>
              <div />
              <label className={`${styles.field} ${styles.reserve} ${storageCapacitySelect === 'Otro' ? '' : styles.hidden}`}>Especificar capacidad (GB)*
                <input required type="number" min={1} className="pm-input" value={storageCapacityOther} onChange={e=>setStorageCapacityOther(e.target.value)} placeholder="Ej. 750" />
              </label>
            </div>
          </div>
          {/* Sección: Almacenamiento 2 (opcional) */}
          <div className={styles.section}>
            <div className={styles.sectionTitle}>Almacenamiento 2 (opcional)</div>
            <div className={styles.inlineRow}>
              <label className={styles.field}>Marca
                <input className="pm-input" placeholder="Ej. Samsung" value={values.almacenamiento2_marca ?? ''}
                  onChange={e=>setValues(v=>({...v, almacenamiento2_marca: e.target.value}))} />
              </label>
              <label className={styles.field}>Tipo
                <select className="pm-input" value={values.almacenamiento2_tipo ?? ''}
                  onChange={e=>setValues(v=>({...v, almacenamiento2_tipo: e.target.value}))}>
                  <option value="">(vacío)</option>
                  <option value="HDD">HDD</option>
                  <option value="SSD">SSD</option>
                  <option value="Nvme">Nvme</option>
                </select>
              </label>
              <label className={styles.field}>Capacidad (GB)
                <input className="pm-input" type="number" min={1} placeholder="Ej. 512" value={values.almacenamiento2_capacidad_gb ?? ''}
                  onChange={e=>{
                    const v = e.target.value;
                    setValues(s=>({...s, almacenamiento2_capacidad_gb: v === '' ? null : Number(v)}));
                  }} />
              </label>
            </div>
          </div>
          <label className={styles.field}>Estado*
            <select required className="pm-input" value={values.estado} onChange={e=>setValues(v=>({...v, estado: e.target.value}))}>
              <option value="Activo">Activo</option>
              <option value="En Mantenimiento">En Mantenimiento</option>
              <option value="Obsoleto">Obsoleto</option>
              <option value="Retirado">Retirado</option>
            </select>
          </label>
          <label className={styles.field}>Nivel de uso
            <select className="pm-input" value={values.factor_uso_nivel ?? ''} onChange={e=>setValues(v=>({...v, factor_uso_nivel: (e.target.value || null) as any}))}>
              <option value="">(heredar del puesto)</option>
              <option value="low">Bajo</option>
              <option value="medium">Medio</option>
              <option value="high">Alto</option>
            </select>
          </label>
          <label className={`${styles.field} ${styles.span2}`}>Notas<textarea className="pm-input" rows={3} value={values.notas ?? ''} onChange={e=>setValues(v=>({...v, notas: e.target.value}))} placeholder="Detalles adicionales (opcional)" /></label>
        </div>
        <div className="pm-actions">
          <button className="pm-btn" onClick={onCancel} disabled={submitting}>Cancelar</button>
          <button className="pm-btn pm-btn-primary" onClick={handleConfirm} disabled={!canSubmit || submitting}>{submitting ? 'Guardando…' : (mode === 'edit' ? 'Guardar' : 'Crear')}</button>
        </div>
      </div>
    </div>
  );
}
