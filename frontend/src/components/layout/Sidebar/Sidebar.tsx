import { NavLink } from 'react-router-dom';
import styles from './Sidebar.module.css';

export default function Sidebar() {
  return (
    <aside className={styles.sidebar}>
      <div className={styles.title}>Programa de Mantenimiento Anual PMA</div>
      <nav className={styles.nav}>
        <NavLink to="/dashboard" className={styles.link}>Dashboard</NavLink>
        <NavLink to="/equipos" className={styles.link}>Equipos</NavLink>
        <NavLink to="/departamentos" className={styles.link}>Departamentos</NavLink>
        <NavLink to="/mantenimiento" className={styles.link}>Mantenimiento</NavLink>
        <NavLink to="/mantenimiento/practicantes" className={styles.link}>Practicantes</NavLink>
      </nav>
    </aside>
  );
}
