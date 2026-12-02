import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { AuthProvider } from './contexts/AuthContext';
import { CollegeProvider } from './contexts/CollegeContext';
import { ToastProvider } from './components/ToastProvider';
import './index.css';

// Register PWA Service Worker for offline draft capabilities
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  let refreshing = false;
  if (navigator.serviceWorker.controller) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!refreshing) {
        refreshing = true;
        window.location.reload();
      }
    });
  }

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((registration) => {
        registration.update().catch(() => {});
      })
      .catch((error) => {
        console.error('[PWA] ServiceWorker registration failed:', error);
      });
  });
}

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <ToastProvider>
      <AuthProvider>
        <CollegeProvider>
          <App />
        </CollegeProvider>
      </AuthProvider>
    </ToastProvider>
  </React.StrictMode>
);
