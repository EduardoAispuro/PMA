import React, { useEffect, useRef, useState } from 'react';
import './PromptModal.css';

interface PromptModalProps {
  open: boolean;
  title: string;
  description?: string;
  placeholder?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  defaultValue?: string;
  onConfirm: (value: string) => void | Promise<void>;
  onCancel: () => void;
}

export const PromptModal: React.FC<PromptModalProps> = ({
  open,
  title,
  description,
  placeholder,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  defaultValue = '',
  onConfirm,
  onCancel,
}) => {
  const [value, setValue] = useState(defaultValue);
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setValue(defaultValue);
      setSubmitting(false);
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open, defaultValue]);

  if (!open) return null;

  const handleConfirm = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await onConfirm(value.trim());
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
        {description && <p className="pm-desc">{description}</p>}
        <input
          ref={inputRef}
          className="pm-input"
          placeholder={placeholder}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleConfirm();
            if (e.key === 'Escape') onCancel();
          }}
        />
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
