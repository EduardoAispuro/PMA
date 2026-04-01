import React, { useEffect, useRef, useState } from 'react';
import '../../../../components/ui/PromptModal/PromptModal.css';

export type UsageLevel = 'low' | 'medium' | 'high';

interface Props {
  open: boolean;
  title?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  defaultNombre?: string;
  defaultNivelUso?: UsageLevel;
  onConfirm: (data: { nombre: string; nivel_uso: UsageLevel }) => void | Promise<void>;
  onCancel: () => void;
}

export const PositionCreateModal: React.FC<Props> = ({
  open,
  title = 'Crear nuevo puesto',
  confirmLabel = 'Crear',
  cancelLabel = 'Cancelar',
  defaultNombre = '',
  defaultNivelUso = 'medium',
  onConfirm,
  onCancel,
}) => {
  const [nombre, setNombre] = useState(defaultNombre);
  const [nivelUso, setNivelUso] = useState<UsageLevel>(defaultNivelUso);
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setNombre(defaultNombre);
      setNivelUso(defaultNivelUso);
      setSubmitting(false);
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open, defaultNombre, defaultNivelUso]);

  if (!open) return null;

  const handleConfirm = async () => {
    if (submitting) return;
    const trimmed = (nombre || '').trim();
    if (!trimmed) return;
    setSubmitting(true);
    try {
      await onConfirm({ nombre: trimmed, nivel_uso: nivelUso });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="pm-backdrop" onClick={onCancel}>
      <div className="pm-modal" onClick={(e) => e.stopPropagation()}>
        <div className="pm-header">
          <h3 className="pm-title">{title}</h3>
        </div>
        <div style={{ display: 'grid', gap: 12 }}>
          <label style={{ display: 'grid', gap: 6 }}>
            <span className="pm-desc">Nombre del puesto</span>
            <input
              ref={inputRef}
              className="pm-input"
              placeholder="Ej. Director administrativo"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleConfirm();
                if (e.key === 'Escape') onCancel();
              }}
            />
          </label>
          <label style={{ display: 'grid', gap: 6 }}>
            <span className="pm-desc">Nivel de uso</span>
            <select
              className="pm-input"
              value={nivelUso}
              onChange={(e) => setNivelUso(e.target.value as UsageLevel)}
            >
              <option value="low">Bajo</option>
              <option value="medium">Medio</option>
              <option value="high">Alto</option>
            </select>
          </label>
        </div>
        <div className="pm-actions">
          <button className="pm-btn pm-btn-secondary" onClick={onCancel} disabled={submitting}>
            {cancelLabel}
          </button>
          <button className="pm-btn pm-btn-primary" onClick={handleConfirm} disabled={submitting}>
            {submitting ? 'Guardando…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
