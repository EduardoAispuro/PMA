import '../../../../components/ui/PromptModal/PromptModal.css';
import styles from '../../pages/EquipmentsPage/EquipmentsPage.module.css';

export type EquipmentDetails = {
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
  procesador?: string | null;
  memoria_ram_gb?: number | null;
  almacenamiento_marca?: string | null;
  almacenamiento_tipo?: string | null;
  almacenamiento_capacidad_gb?: number | null;
  // Segundo almacenamiento (opcional)
  almacenamiento2_marca?: string | null;
  almacenamiento2_tipo?: string | null;
  almacenamiento2_capacidad_gb?: number | null;
  software?: { items?: string[] } | null;
  factor_uso_nivel?: 'low' | 'medium' | 'high' | null;
};

export function EquipmentDetailsModal({ open, item, onClose }: { open: boolean; item: EquipmentDetails | null; onClose: () => void; }) {
  if (!open || !item) return null;
  const years = item.vida_util_meses != null ? Math.round((item.vida_util_meses/12)*10)/10 : null;
  const prettyUsoNivel = (nivel?: 'low'|'medium'|'high'|null) => {
    if (!nivel) return '(heredado)';
    switch (nivel) {
      case 'low': return 'Bajo';
      case 'medium': return 'Medio';
      case 'high': return 'Alto';
      default: return String(nivel);
    }
  };
  const prettyEstado = (estado: string) => {
    const map: Record<string, string> = { activo: 'Activo', en_mantenimiento: 'En Mantenimiento', obsoleto: 'Obsoleto', retirado: 'Retirado' };
    return map[estado] || estado;
  };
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
  return (
    <div className="pm-backdrop" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="pm-modal" onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
        <div className="pm-header">
          <h2 className="pm-title">Detalle del equipo</h2>
          <p className="pm-desc">Información completa del equipo seleccionado.</p>
        </div>
        <div className={styles.card}>
          <div className={styles.cardTitle}>{item.numero_serie}</div>
          <div className={styles.cardBody}>
            <div><b>Tipo:</b> {item.tipo}</div>
            {item.marca && <div><b>Marca:</b> {item.marca}</div>}
            {item.modelo && <div><b>Modelo:</b> {item.modelo}</div>}
            {item.fecha_compra && <div><b>Compra:</b> {item.fecha_compra}</div>}
            {item.fecha_cambio_planeada && <div><b>Cambio planeado:</b> {item.fecha_cambio_planeada}</div>}
            {years != null && (<div><b>Vida útil:</b> {years} años</div>)}
            <div><b>Nivel de uso:</b> {prettyUsoNivel(item.factor_uso_nivel ?? null)}</div>
            <div><b>Estado:</b> <span className={getEstadoBadgeClass(item.estado)}>{prettyEstado(item.estado)}</span></div>
            {(item.procesador || item.memoria_ram_gb != null || item.almacenamiento_marca || item.almacenamiento_tipo || item.almacenamiento_capacidad_gb != null || item.almacenamiento2_marca || item.almacenamiento2_tipo || item.almacenamiento2_capacidad_gb != null) && (
              <div className={styles.hardware}>
                <div className={styles.hardwareTitle}>Hardware</div>
                {item.procesador && <div className={styles.hardwareItem}>- CPU: {item.procesador}</div>}
                {item.memoria_ram_gb != null && <div className={styles.hardwareItem}>- RAM: {item.memoria_ram_gb} GB</div>}
                {(item.almacenamiento_marca || item.almacenamiento_tipo || item.almacenamiento_capacidad_gb != null) && (
                  <div className={styles.hardwareItem}>- Almacenamiento: {[item.almacenamiento_marca, item.almacenamiento_tipo, item.almacenamiento_capacidad_gb != null ? `${item.almacenamiento_capacidad_gb} GB` : ''].filter(Boolean).join(' / ')}</div>
                )}
                {(item.almacenamiento2_marca || item.almacenamiento2_tipo || item.almacenamiento2_capacidad_gb != null) && (
                  <div className={styles.hardwareItem}>- Almacenamiento 2: {[item.almacenamiento2_marca, item.almacenamiento2_tipo, item.almacenamiento2_capacidad_gb != null ? `${item.almacenamiento2_capacidad_gb} GB` : ''].filter(Boolean).join(' / ')}</div>
                )}
              </div>
            )}
            {item.software?.items && item.software.items.length > 0 && (
              <div className={styles.hardware}>
                <div className={styles.hardwareTitle}>Software</div>
                <ul style={{margin: '4px 0 0 16px', padding: 0}}>
                  {item.software.items.map((s, idx) => (
                    <li key={idx} className={styles.hardwareItem} style={{listStyle: 'disc'}}>{s}</li>
                  ))}
                </ul>
              </div>
            )}
            {item.notas && <div className={styles.notes}><b>Notas:</b> {item.notas}</div>}
          </div>
        </div>
        <div className="pm-actions">
          <button className="pm-btn" onClick={onClose}>Cerrar</button>
        </div>
      </div>
    </div>
  );
}
