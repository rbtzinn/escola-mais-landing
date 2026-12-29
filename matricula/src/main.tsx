import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { isAdminPath } from './config';
import './styles.css';

// O painel (/admin, /integrado/admin, /subsequente/admin) fica num arquivo separado: quem só se
// matricula não baixa o código dele.
const AdminApp = lazy(() => import('./admin/AdminApp'));
const isAdmin = isAdminPath(window.location.pathname);
if (isAdmin) document.title = 'Painel · Escola+';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isAdmin ? (
      <Suspense fallback={null}>
        <AdminApp />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
);
