import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {initOfflineSyncEngine} from './services/offlineSyncService';
import {ErrorBoundary} from './components/common/ErrorBoundary';

initOfflineSyncEngine();

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
