import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter as Router } from 'react-router-dom';
import { installFirebaseApiBridge } from './firebase/apiBridge';
import { RealTimeProvider } from './context/RealTimeContext';
import App from './App.jsx';
import './App.css';

installFirebaseApiBridge();

if ('serviceWorker' in navigator) {
  if (import.meta.env.DEV) {
    navigator.serviceWorker.getRegistrations().then((regs) => {
      regs.forEach((r) => r.unregister());
    });
  } else {
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!refreshing) {
        refreshing = true;
        window.location.reload();
      }
    });
  }
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <RealTimeProvider>
      <Router>
        <App />
      </Router>
    </RealTimeProvider>
  </React.StrictMode>,
);
