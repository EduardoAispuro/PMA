import AppRoutes from './app/router/routes.tsx';
import { ToastProvider } from './components/Toast/ToastProvider';

export default function App() {
  return (
    <ToastProvider>
      <AppRoutes />
    </ToastProvider>
  );
}
