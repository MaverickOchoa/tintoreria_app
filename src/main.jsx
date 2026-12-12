import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter as Router } from 'react-router-dom';
import { installFirebaseApiBridge } from './firebase/apiBridge';
import { RealTimeProvider } from './context/RealTimeContext';
import App from './App.jsx';
import './App.css';

installFirebaseApiBridge();

if (import.meta.env.DEV && 'serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then((regs) => {
    regs.forEach((r) => r.unregister());
  });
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
