import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Suspense } from 'react';
import AppLayout from '../layout/AppLayout';
import DashboardPage from '../../features/dashboard/pages/DashboardPage/DashboardPage';
import DepartmentsPage from '../../features/departments/pages/DepartmentsPage/DepartmentsPage';
import EquipmentsPage from '../../features/equipments/pages/EquipmentsPage/EquipmentsPage';
import ControlPage from '../../features/maintenance/pages/ControlPage/ControlPage';
import PracticantesPage from '../../features/maintenance/pages/PracticantesPage/PracticantesPage';
import { Navigate } from 'react-router-dom';

function NotFound() {
  return <div style={{ padding: '2rem' }}>404 - Página no encontrada</div>;
}

export default function AppRoutes() {
  return (
    <BrowserRouter>
      <AppLayout>
        <Suspense fallback={<div style={{ padding: '2rem' }}>Cargando...</div>}>
          <Routes>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/equipos" element={<EquipmentsPage />} />
            <Route path="/departamentos" element={<DepartmentsPage />} />
            <Route path="/mantenimiento" element={<ControlPage />} />
            <Route path="/mantenimiento/practicantes" element={<PracticantesPage />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </AppLayout>
    </BrowserRouter>
  );
}
