// ===== SITE SETTINGS: change these to update the whole site =====
export const SITE = {
  festName: 'TREMOR',
  edition: 'S9',
  theme: 'ECLIPSE · AGE OF RENAISSANCE',
  college: 'K.P.B. Hinduja College of Commerce',
  address: 'Sadhana House, Pandurang Budhkar Marg, Behind Mahindra Towers, Worli, Mumbai 400018',
  url: 'https://tremor.in',
  ogImage: '/images/og-image.png', // for social media sharing
  eventDate: '2027-01-03T01:00:00+05:30',       // countdown target
  contactEmail: 'tremor@hindujacollege.com',
  contactPhone: '+91 99494 20780',
  // PR HOD and Events HOD (shown on the Contact page for student / event queries)
  eventsPhone: '+91 94288 64245',
  // Sponsorship enquiries (shown on the Contact page when "Sponsors" is selected)
  sponsorPhone: '+91 85912 67554',
  // Staff login address. It is never linked or listed anywhere. Set a hard-to-guess one in
  // client/.env (VITE_STAFF_LOGIN_PATH=/your-secret-path) and the same value as STAFF_LOGIN_PATH
  // in server/.env. Anyone opening the old /staff-login then just sees the 404 page.
  staffLoginPath: '/' + String(import.meta.env.VITE_STAFF_LOGIN_PATH || 'staff-login').replace(/^\/+|\/+$/g, ''),
  // "Coming soon" switches. Set to false to open the page and registrations.
  comingSoon: { events: true, archive: true, registrations: true },
  // When a visitor closes or leaves the tab, the login cookie is deleted
  logoutOnExit: true,
  idleLogoutMinutes: 20,
  // Google Analytics 4 measurement ID (G-XXXXXXXXXX), set in client/.env. Empty = analytics off.
  // It only loads after the visitor accepts the cookie notice.
  gaMeasurementId: import.meta.env.VITE_GA_MEASUREMENT_ID || '',
  // Date shown on the Privacy Policy and Terms pages. Update it whenever you change them.
  legalUpdated: '27 November 2026'
};


// ===== BACKGROUND VIDEOS =====
// Only list files that really exist in client/public/videos. A page whose video is not
// listed shows the plain background and makes no request. To add one, put the file in
// client/public/videos and add its line here, e.g.  home: '/videos/home.mp4',
// Page keys: home, about, events, archive, sponsors, members, contact
export const MEDIA = {
  intro: '/videos/intro.mp4',
  about: '/videos/about.mp4',
  signin: '/videos/signin.mp4',
  members: '/videos/members.mp4',
  contact: '/videos/contact.mp4'
};
