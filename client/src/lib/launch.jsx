// Which pages are open yet. Used by pages/Home.jsx to choose its cards and its main button.
// Driven by the "coming soon" switches in config.js (SITE.comingSoon), so there is one place
// to open a page: set comingSoon.events / comingSoon.archive to false there.
import { SITE } from '../config.js';

// Pages that stay closed while their "coming soon" switch is on. Every other page is open.
const SWITCHES = {
  '/events': 'events',
  '/archive': 'archive'
};

/** true when the page at this address is open to visitors. */
export function isLive(path) {
  const page = String(path).split(/[?#]/)[0].replace(/\/+$/, '') || '/';
  const key = SWITCHES[page];
  return key ? !SITE.comingSoon?.[key] : true;
}
