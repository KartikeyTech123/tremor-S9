import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { AuthProvider } from './lib/auth.jsx';
import { BackgroundProvider } from './lib/background.jsx';
import './styles.css';

// After an update of the site, a tab that was already open can ask for a page file that no longer
// exists. Reload once, so it gets the new version instead of an error.
window.addEventListener('vite:preloadError', (event) => {
  try {
    if (Date.now() - Number(sessionStorage.getItem('tremor_reloaded') || 0) < 30000) return;
    sessionStorage.setItem('tremor_reloaded', String(Date.now()));
  } catch { return; }
  event.preventDefault();
  window.location.reload();
});

// Photos and videos can't be saved with a right-click or dragged out of the page
// (the server side is server/src/photoGuard.js). The album of the Archive background is inside its own
// element, so the clicked element is read from the event's path.
const isMedia = (e) => {
  const el = e.composedPath ? e.composedPath()[0] : e.target;
  return el instanceof Element && (el.matches('img, video, picture, canvas') || Boolean(el.closest?.('picture, figure')));
};
document.addEventListener('contextmenu', (e) => { if (isMedia(e)) e.preventDefault(); }, true);
document.addEventListener('dragstart', (e) => { if (isMedia(e)) e.preventDefault(); }, true);

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AuthProvider>
        <BackgroundProvider>
          <App />
        </BackgroundProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);