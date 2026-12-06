import {createRoot} from 'react-dom/client';
import AdminPortalApp from './AdminPortalApp.tsx';
import App from './App.tsx';
import './index.css';

function isAdminPortalRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const pathname = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  const params = new URLSearchParams(window.location.search);
  return (
    /^\/(admin|verifikasi-admin)(\/|$)/.test(pathname) ||
    /^#\/?(admin|verifikasi-admin)(\/|$)/.test(hash) ||
    params.get('page') === 'admin'
  );
}

createRoot(document.getElementById('root')!).render(
  isAdminPortalRoute() ? <AdminPortalApp /> : <App />
);
