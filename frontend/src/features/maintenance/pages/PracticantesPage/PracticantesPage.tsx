import { useEffect, useState } from 'react';
import { api } from '../../../../lib/api';

export default function PracticantesPage() {
  const [items, setItems] = useState<any[] | null>(null);
  const [nombre, setNombre] = useState('');
  const [prioridad, setPrioridad] = useState<'alta' | 'media' | 'baja'>('media');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    try {
      setLoading(true);
      const data = await api.maintenance.practicantes.list();
      setItems(data);
    } catch (e: any) {
      setError(e?.message || 'Error al cargar practicantes');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  async function createPracticante() {
    try {
      await api.maintenance.practicantes.create({ nombre, prioridad });
      setNombre('');
      setPrioridad('media');
      await refresh();
    } catch (e: any) {
      setError(e?.message || 'Error al crear practicante');
    }
  }

  if (loading) return <div style={{ padding: '1rem' }}>Cargando practicantes…</div>;
  return (
    <div style={{ padding: '1rem' }}>
      <h1>Practicantes</h1>
      {error && <div style={{ color: 'crimson', marginBottom: '1rem' }}>{error}</div>}
      <div style={{ marginBottom: '1rem', display: 'flex', gap: 8, alignItems: 'center' }}>
        <input
          type="text"
          placeholder="Nombre"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
        />
        <select value={prioridad} onChange={(e) => setPrioridad(e.target.value as any)}>
          <option value="alta">Alta</option>
          <option value="media">Media</option>
          <option value="baja">Baja</option>
        </select>
        <button onClick={createPracticante} disabled={!nombre.trim()}>Agregar</button>
      </div>

      <ul>
        {(items || []).map((p) => (
          <li key={p.id}>
            {p.nombre} — prioridad: {p.prioridad} — activo: {p.activo ? 'sí' : 'no'}
          </li>
        ))}
      </ul>
    </div>
  );
}
