// Page titles, meta descriptions, keywords and search-engine rules for every route.
// App.jsx calls applySeo() on every page change. Edit the text here.
// Keep titles under about 60 characters and descriptions under about 160, or Google cuts them off.

import { SITE } from '../config.js';

const BRAND = 'TREMOR S9 - ECLIPSE';

// Added to every page's keywords
const PRIMARY_KEYWORDS = [
  'TREMOR S9', 'TREMOR ECLIPSE', 'Hinduja College Fest', 'Annual conclave Fest Mumbai',
  'K.P.B. Hinduja College of Commerce', 'Hinduja college'
];

export const SEO = {
  '/': {
    title: `${BRAND} | K.P.B Hinduja College Annual conclave Fest Mumbai`,
    description: 'Think you have what it takes? Bring your talent, challenge your limits and own the spotlight at TREMOR S9 – ECLIPSE. This time, we\'re #BiggerThanEver!',
    keywords: ['Hinduja College Fest', 'Annual Conclave Fest Mumbai', 'College Fest Mumbai', 'Annual College Festival',
      'ECLIPSE Age of Renaissance', 'Mumbai College Events']
  },
  '/about': {
    title: `About TREMOR S9: History & FAQ | ${BRAND}`,
    description: 'About TREMOR S9, the annual fest of K.P.B. Hinduja College of Commerce: the history of TREMOR, the Age of Renaissance theme, and answers to common questions.',
    keywords: ['About TREMOR S9', 'TREMOR Annual Fest', 'Hinduja College of Commerce Festival', 'History of TREMOR',
      'TREMOR Age of Renaissance', 'annual conclave Festival']
  },
  '/events': {
    title: `Events, Rules & Registration | ${BRAND}`,
    description: 'Every TREMOR S9 event at the Hinduja College annual conclave fest in Mumbai, with its rules and regulations. College representatives register students online.',
    keywords: ['TREMOR S9 Events', 'Mumbai College Events', 'Intercollegiate Competitions Mumbai']
  },
  '/archive': {
    title: `Archive: Past Editions & Highlights | ${BRAND}`,
    description: 'TREMOR previous editions in photos and videos: fest highlights, event memories and winners from past seasons of the Hinduja College festival in Mumbai.',
    keywords: ['TREMOR Previous Editions', 'TREMOR Fest Highlights', 'TREMOR Event Memories', 'Previous Hinduja College Festival',
      'TREMOR Past Events', 'TREMOR Photo Gallery']
  },
  '/sponsors': {
    title: `Sponsors & Partners | ${BRAND}`,
    description: 'The brands that power TREMOR S9 – ECLIPSE. Sponsor the Hinduja College annual conclave fest and reach students from colleges across Mumbai.',
    keywords: ['TREMOR S9 Sponsors', 'College Fest Sponsorship Mumbai']
  },
  '/members': {
    title: `Organising Committee & Core Team | ${BRAND}`,
    description: 'Meet the TREMOR organising committee: faculty mentors, the core team and the student organisers who run the Hinduja College fest committee for TREMOR S9.',
    keywords: ['TREMOR Organising Committee', 'TREMOR Core Team', 'TREMOR Team Members', 'Hinduja College Fest Committee',
      'TREMOR Student Organisers']
  },
  '/members/web': {
    title: `Web Team | ${BRAND}`,
    description: 'Meet the TREMOR web team: the students who designed and built the TREMOR S9 Eclipse website for the K.P.B. Hinduja College fest.',
    keywords: ['TREMOR Web Team', 'TREMOR Website Team', 'TREMOR Team Members']
  },
  '/contact': {
    title: `Contact the Organising Committee | ${BRAND}`,
    description: 'Contact the TREMOR organising committee: event enquiries, registration questions and sponsorships for the Hinduja College fest, plus our Mumbai contact details.',
    keywords: ['TREMOR Organising Committee', 'Hinduja College Fest Contact', 'TREMOR Event Enquiries', 'TREMOR Mumbai Contact Details']
  },
  '/privacy': {
    title: `Privacy Policy | ${BRAND}`,
    description: 'The TREMOR privacy policy: how this website collects, uses and protects your personal data and user information, including cookies and analytics.',
    keywords: ['TREMOR Privacy Policy', 'Website Privacy Policy', 'Personal Data Protection', 'User Information Privacy']
  },
  '/terms': {
    title: `Terms & Conditions | ${BRAND}`,
    description: 'TREMOR website terms and conditions, event participation rules, college fest registration terms and the items not allowed at the venue.',
    keywords: ['TREMOR Website Terms and Conditions', 'TREMOR Event Participation Rules', 'College Fest Registration Terms',
      'Event Terms and Conditions']
  },
  // Not for search engines (noindex): confirmation and sign-in pages
  '/thank-you': {
    title: `Thank You | ${BRAND}`,
    description: 'Your message has reached the TREMOR organising committee.',
    keywords: ['TREMOR Registration Confirmation', 'TREMOR Successful Registration', 'College Fest Registration Confirmation'],
    noindex: true
  },
  '/signin': {
    title: `CL / ACL Sign In | ${BRAND}`,
    description: 'TREMOR account access: sign in or register as a college representative (CL / ACL) for TREMOR S9.',
    keywords: ['TREMOR Account Access', 'TREMOR CL/ACL login'],
    noindex: true
  },
  '/register': {
    title: `CL / ACL Registration | ${BRAND}`,
    description: 'Register your college for TREMOR S9 as its Contingent Leader (CL) or Assistant Contingent Leader (ACL).',
    keywords: ['TREMOR CL/ACL Registration', 'TREMOR College Registration'],
    noindex: true
  },
  '/college': {
    title: `College Participation Portal | ${BRAND}`,
    description: 'The Hinduja College participation portal for TREMOR annual conclave fest registration and event participation.',
    keywords: ['Hinduja College Participation Portal', 'Tremor Annual Conclave Fest Registration', 'Tremor Event Participation',
      'Tremor Fest Registration Mumbai', 'TREMOR College Registration'],
    noindex: true
  },
  // Staff pages: plain titles and no keywords, so nothing advertises that they exist
  [SITE.staffLoginPath]: { title: `Sign In | ${BRAND}`, description: 'Sign in.', keywords: [], noindex: true },
  '/dashboard': { title: `Dashboard | ${BRAND}`, description: 'Dashboard.', keywords: [], noindex: true }
};

const NOT_FOUND = {
  title: `Page Not Found (404) | ${BRAND}`,
  description: 'This page does not exist. Go back to the TREMOR S9 home page.',
  keywords: [],
  noindex: true
};

export const seoFor = (pathname) => SEO[pathname.replace(/\/+$/, '') || '/'] || NOT_FOUND;

function setMeta(attr, key, content) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function setCanonical(href) {
  let el = document.head.querySelector('link[rel="canonical"]');
  if (!el) {
    el = document.createElement('link');
    el.rel = 'canonical';
    document.head.appendChild(el);
  }
  el.href = href;
}

export function applySeo(pathname) {
  const page = seoFor(pathname);
  const url = `${window.location.origin}${pathname === '/' ? '/' : pathname.replace(/\/+$/, '')}`;
  // primary keywords first, then this page's own, without repeats
  const keywords = [...new Set([...PRIMARY_KEYWORDS, ...(page.keywords || [])])].join(', ');
  document.title = page.title;
  setMeta('name', 'description', page.description);
  setMeta('name', 'keywords', keywords);
  setMeta('name', 'robots', page.noindex ? 'noindex, nofollow' : 'index, follow');
  setMeta('property', 'og:title', page.title);
  setMeta('property', 'og:description', page.description);
  setMeta('property', 'og:url', url);
  setMeta('name', 'twitter:title', page.title);
  setMeta('name', 'twitter:description', page.description);
  setCanonical(url);
}
