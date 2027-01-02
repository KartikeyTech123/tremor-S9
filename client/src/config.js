// ===== SITE SETTINGS: change these to update the whole site =====
// The Core Login address, as the server wrote it into this page (see staffLoginPath below)
function staffPath() {
  const meta = typeof document !== 'undefined' && document.querySelector('meta[name="tremor-staff-path"]');
  const path = (meta && meta.getAttribute('content')) || '';
  if (/^\/[A-Za-z0-9_-]{6,64}$/.test(path)) return path;
  if (import.meta.env.DEV) return '/' + String(import.meta.env.VITE_STAFF_LOGIN_PATH || 'staff-login').replace(/^\/+|\/+$/g, '');
  return null;
}

export const SITE = {
  festName: 'TREMOR',
  edition: 'S9',
  theme: 'ECLIPSE · AGE OF RENAISSANCE',
  college: 'K.P.B. Hinduja College of Commerce',
  address: 'Sadhana House, Pandurang Budhkar Marg, Behind Mahindra Towers, Worli, Mumbai 400018',
  eventDate: '2027-01-03T09:00:00+05:30',       // countdown target
  contactEmail: 'tremor@hindujacollege.com',
  contactPhone: '+91 99494 20780',
  // "Follow us" in the footer
  instagram: 'https://www.instagram.com/hinduja.tremor?fqnt=a29xNnVlamFrYTZ5',
  instagramHandle: '@hinduja.tremor',
  // PDF link at the top of the Events page (the file is in client/public). Empty url = no link.
  eventsPdf: { label: 'Season 9 Brochure (PDF)', url: '/videos/Tremor-Season-9-Brochure.pdf' },
  // PR HOD and Events HOD (shown on the Contact page for student / event queries)
  eventsPhone: '+91 94288 64245',
  // Sponsorship enquiries (shown on the Contact page when "Sponsors" is selected)
  sponsorPhone: '+91 85912 67554',
  // Core Login address. It is not in the website's code: the server writes it into the page
  // (<meta name="tremor-staff-path">) only for the login page and the dashboard on a trusted device,
  // from STAFF_LOGIN_PATH in server/.env. Everywhere else this is null and the address is unknown.
  // Local `npm run dev` (no server in front) uses /staff-login or VITE_STAFF_LOGIN_PATH; a built site never does.
  staffLoginPath: staffPath(),
  // Which pages are open is set in client/src/lib/launch.jsx (LIVE_PAGES)
  // When a visitor closes or leaves the tab, the login cookie is deleted
  logoutOnExit: true,
  idleLogoutMinutes: 20,
  // Google Analytics 4 measurement ID (G-XXXXXXXXXX), set in client/.env. Empty = analytics off.
  gaMeasurementId: import.meta.env.VITE_GA_MEASUREMENT_ID || '',
  // Google Tag Manager container (GTM-XXXXXXX). Loads on every public page (not the login pages).
  // Override in client/.env with VITE_GTM_ID=..., or set VITE_GTM_ID=off to turn it off.
  gtmId: import.meta.env.VITE_GTM_ID || 'GTM-5MGZBRG5',
  // Date shown on the Privacy Policy and Terms pages. Update it whenever you change them.
  legalUpdated: '7 December 2026'
};


// ===== BACKGROUND VIDEOS =====
// Only list files that really exist in client/public/videos. A page whose video is not
// listed shows the plain background and makes no request. To add one, put the file in
// client/public/videos and add its line here, e.g.  home: '/videos/home.mp4',
// Page keys: home, about, events, archive, sponsors, members, contact
export const MEDIA = {
  intro: '/videos/intro.mp4',
  introMobile: '/videos/intro-mobile.mp4', // smaller copy of the opening film, for phones
  about: '/videos/about.mp4',
  signin: '/videos/signin.mp4',
  members: '/videos/members-bg.mp4',
  contact: '/videos/contact.mp4'
};
