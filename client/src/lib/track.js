import { api } from './api.js';

// Sends page views and clicks to the backend log (no personal data is included)
export function track(event, target = '') {
  api('/track', {
    method: 'POST',
    body: { event, target: String(target).slice(0, 200), path: window.location.pathname }
  }).catch(() => {});
}
