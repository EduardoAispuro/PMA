import styles from './Topbar.module.css';

type TopbarProps = {
  onImportExcel?: () => void;
  onExportExcel?: () => void;
  onExportPDF?: () => void;
};

export default function Topbar({ onImportExcel, onExportExcel, onExportPDF }: TopbarProps) {
  return (
    <div className={styles.topbar}>
      <div className={`${styles.inner} container`}>
        <div className={styles.left}>
          <div style={{ fontWeight: 700 }}>Menú desplegable de filtro para la fórmula</div>
        </div>
        <div className={styles.right}>
          <button className={styles.btn} onClick={onImportExcel}>Importar Excel</button>
          <button className={styles.btn} onClick={onExportExcel}>Exportar Excel</button>
          <button className={styles.btn} onClick={onExportPDF}>Exportar PDF</button>
        </div>
      </div>
    </div>
  );
}
