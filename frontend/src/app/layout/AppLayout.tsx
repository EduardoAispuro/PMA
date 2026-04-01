import type { PropsWithChildren } from 'react';
import { useEffect, useState } from 'react';
import styles from './AppLayout.module.css';
import Sidebar from '../../components/layout/Sidebar/Sidebar.tsx';
import { useLocation } from 'react-router-dom';

export default function AppLayout({ children }: PropsWithChildren) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const closeSidebar = () => setSidebarOpen(false);
  const openSidebar = () => setSidebarOpen(true);
  // Auto-close sidebar when route changes (useful on mobile/tablet)
  useEffect(() => {
    closeSidebar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  // Derive a compact, route-synced title for the mini header (tablet only)
  const miniTitle = (() => {
    const p = location.pathname || '';
    if (p.startsWith('/dashboard')) return 'Dashboard';
    if (p.startsWith('/equipos/')) return 'Detalle de Equipo';
    if (p.startsWith('/equipos')) return 'Equipos';
    if (p.startsWith('/departamentos')) return 'Departamentos';
    if (p === '/mantenimiento') return 'Control de Mantenimiento';
    if (p.startsWith('/mantenimiento/agenda')) return 'Agenda de Mantenimiento';
    if (p.startsWith('/mantenimiento/practicantes')) return 'Practicantes';
    return 'Sistema de Inventario';
  })();
  return (
    <div className={styles.shell}>
      <div className={`${styles.sidebar} ${sidebarOpen ? styles.sidebarOpen : ''}`}>
        <Sidebar />
      </div>
      <div className={styles.content}>
        {/* Mini header for tablets (shows route-synced title + menu button) */}
        <div className={styles.miniHeader}>
          <div className={styles.brand}>{miniTitle}</div>
          <button
            type="button"
            className={styles.menuBtn}
            aria-label="Abrir menú"
            aria-expanded={sidebarOpen}
            onClick={openSidebar}
          >
            <span className={styles.menuIcon} aria-hidden>☰</span>
          </button>
        </div>
        <main className={styles.main}>
          <div className="container">
            {children}
          </div>
        </main>
        {/* Overlay to close sidebar on small screens */}
        {sidebarOpen && (
          <div className={styles.sidebarOverlay} role="presentation" onClick={closeSidebar} />
        )}
        <footer className={styles.footer}>
          <div className="container">
          Programa de Mantenimiento Anual PMA © {new Date().getFullYear()} — Todos los derechos reservados
          </div>
        </footer>
      </div>
    </div>
  );
}
