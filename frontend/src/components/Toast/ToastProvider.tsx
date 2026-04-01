import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import styles from './ToastProvider.module.css';

export type ToastType = 'success' | 'error' | 'info';

type Toast = {
  id: string;
  message: string;
  type?: ToastType;
  actionLabel?: string;
  onAction?: () => void;
  durationMs?: number;
};

type ToastContextType = {
  showToast: (t: Omit<Toast, 'id'>) => void;
};

const ToastContext = createContext<ToastContextType | null>(null);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}

export const ToastProvider: React.FC<{ children: React.ReactNode }>
  = ({ children }) => {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const remove = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const showToast = useCallback((t: Omit<Toast, 'id'>) => {
    const id = Math.random().toString(36).slice(2);
    const toast: Toast = { id, durationMs: 3500, type: 'info', ...t };
    setToasts(prev => [...prev, toast]);
    const ms = toast.durationMs ?? 3500;
    if (ms > 0) {
      setTimeout(() => remove(id), ms);
    }
  }, [remove]);

  const value = useMemo(() => ({ showToast }), [showToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className={styles.container}>
        {toasts.map(t => (
          <div key={t.id} className={`${styles.toast} ${styles[t.type || 'info']}`}>
            <span className={styles.msg}>{t.message}</span>
            {t.actionLabel && t.onAction && (
              <button className={styles.action} onClick={() => { t.onAction?.(); remove(t.id); }}>
                {t.actionLabel}
              </button>
            )}
            <button className={styles.close} onClick={() => remove(t.id)} aria-label="Cerrar">
              ×
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};
