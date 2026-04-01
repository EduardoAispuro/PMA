import { useEffect, useState } from 'react';
import { api } from '../../../../lib/api';

type Maint = {
  id: string;
  equipment_id: string;
  tipo: 'operacional' | 'laboratorio';
  fecha_programada: string;
  fecha_realizada?: string | null;
  estado: 'programado' | 'realizado' | 'cancelado';
};

export default function AgendaPage() {
  const [kpis, setKpis] = useState<any | null>(null);
  const [items, setItems] = useState<Maint[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [scheduling, setScheduling] = useState(false);

  async function refresh() {
    try {
      setLoading(true);
      const [k, u] = await Promise.all([
        api.maintenance.kpis(),
        api.maintenance.upcoming(),
      ]);
      setKpis(k);
      setItems(u);
    } catch (e: any) {
      setError(e?.message || 'Error al cargar agenda');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  async function schedule(count = 3) {
    try {
      setScheduling(true);
      await api.maintenance.schedule(count);
      await refresh();
    } catch (e: any) {
      setError(e?.message || 'Error al programar mantenimientos');
    } finally {
      setScheduling(false);
    }
  }

  async function complete(id: string) {
    try {
      await api.maintenance.complete(id);
      await refresh();
    } catch (e: any) {
      setError(e?.message || 'Error al completar mantenimiento');
    }
  }

  if (loading) return <div style={{ padding: '1rem' }}>Cargando agenda…</div>;
  return (
    <div style={{ padding: '1rem' }}>
      <h1>Agenda Semanal</h1>
      {error && <div style={{ color: 'crimson', marginBottom: '1rem' }}>{error}</div>}
      {kpis && (
        <div style={{ display: 'flex', gap: '1rem', marginBottom: '1rem' }}>
          <div><strong>Meta:</strong> {kpis.meta}</div>
          <div><strong>Programados:</strong> {kpis.programados}</div>
          <div><strong>Realizados:</strong> {kpis.realizados}</div>
          <div><strong>Restantes:</strong> {kpis.restantes}</div>
        </div>
      )}
      <div style={{ marginBottom: '1rem' }}>
        <button disabled={scheduling} onClick={() => schedule(3)}>Programar 3 esta semana</button>
      </div>
      <ul>
        {(items || []).map(m => (
          <li key={m.id}>
            <strong>{m.tipo}</strong> — Equipo: {m.equipment_id} — {new Date(m.fecha_programada).toLocaleString()} — Estado: {m.estado}
            {m.estado !== 'realizado' && (
              <button style={{ marginLeft: 8 }} onClick={() => complete(m.id)}>Marcar como realizado</button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
