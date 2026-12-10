import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter as Router } from 'react-router-dom';
import { installFirebaseApiBridge } from './firebase/apiBridge';
import { RealTimeProvider } from './context/RealTimeContext';
import App from './App.jsx';
import './App.css';

installFirebaseApiBridge();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <RealTimeProvider>
      <Router>
        <App />
      </Router>
    </RealTimeProvider>
  </React.StrictMode>,
);
