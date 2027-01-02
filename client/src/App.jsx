import { Suspense, lazy, useEffect, useLayoutEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import BackgroundVideo from './components/BackgroundVideo.jsx';
import IntroGate from './components/IntroGate.jsx';
import Navbar from './components/Navbar.jsx';
import Footer from './components/Footer.jsx';
import SchedulePopup from './components/SchedulePopup.jsx';
import ChatBot from './components/ChatBot.jsx';
import { track } from './lib/track.js';
import { loadAnalytics, pageView } from './lib/analytics.js';
import { applySeo } from './lib/seo.js';
import Home from './pages/Home.jsx';
import { SITE } from './config.js';
import { Gate } from './lib/launch.jsx';

// Every page except Home is its own small file, downloaded when it is opened. So a visitor on a phone
// never downloads, for example, the staff dashboard.
const About = lazy(() => import('./pages/About.jsx'));
const Archive = lazy(() => import('./pages/Archive.jsx'));
const Events = lazy(() => import('./pages/Events.jsx'));
const Sponsors = lazy(() => import('./pages/Sponsors.jsx'));
const Members = lazy(() => import('./pages/Members.jsx'));
const Contact = lazy(() => import('./pages/Contact.jsx'));
const SignIn = lazy(() => import('./pages/SignIn.jsx'));
const StaffLogin = lazy(() => import('./pages/StaffLogin.jsx'));
const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const CollegePortal = lazy(() => import('./pages/CollegePortal.jsx'));
const Privacy = lazy(() => import('./pages/Privacy.jsx'));
const Terms = lazy(() => import('./pages/Terms.jsx'));
const ThankYou = lazy(() => import('./pages/ThankYou.jsx'));
const NotFound = lazy(() => import('./pages/NotFound.jsx'));

// CollegesPanel (the staff Colleges tab) is NOT a route. It is shown inside Dashboard.jsx.

export default function App() {
  const { pathname, hash } = useLocation();

  // Lets styles.css style one page differently: body[data-page="about"] { ... }
  useLayoutEffect(() => {
    // the Core Login page is styled as "staff-login" whatever its secret address is
    document.body.dataset.page = pathname === SITE.staffLoginPath ? 'staff-login' : pathname.split('/')[1] || 'home';
    applySeo(pathname); // this page's title, description, robots and canonical link (lib/seo.js)
  }, [pathname]);

  // Every new page opens at the top. A link with #section (e.g. /about#faq) goes to that section instead.
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    if (!hash) return undefined;
    const t = setTimeout(() => {
      document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 150);
    return () => clearTimeout(t);
  }, [pathname, hash]);

  // Activity tracking: page views and clicks on anything marked data-track
  useEffect(() => { track('page_view', pathname); }, [pathname]);
  // Google Tag Manager / Analytics: starts on the first public page (see lib/analytics.js)
  useEffect(() => { loadAnalytics(); }, []);
  useEffect(() => { pageView(pathname); }, [pathname]);
  useEffect(() => {
    const onClick = (e) => {
      const el = e.target.closest('[data-track]');
      if (el) track('click', el.dataset.track);
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);

  return (
    <IntroGate>
      <BackgroundVideo />
      <Navbar />
      {/* The three days and their venues, shown once when someone opens the site */}
      <SchedulePopup />
      {/* "Ask Tremor": answers about events, venues, caps, signing in and registering */}
      <ChatBot />
      {/* While a page's file downloads, the current page stays on screen */}
      <Suspense fallback={<div className="route-wrap" aria-busy="true" />}>
      <div key={pathname} className="route-wrap">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/about" element={<About />} />
          <Route path="/archive" element={<Gate to="/archive"><Archive /></Gate>} />
          <Route path="/events" element={<Gate to="/events"><Events /></Gate>} />
          <Route path="/sponsors" element={<Gate to="/sponsors"><Sponsors /></Gate>} />
          <Route path="/members" element={<Members team="core" />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/thank-you" element={<ThankYou />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/terms" element={<Terms />} />

          {/* CL / ACL: sign in, then their own dashboard (separate from the staff login) */}
          <Route path="/signin" element={<SignIn />} />
          <Route path="/register" element={<SignIn mode="register" />} />
          <Route path="/college" element={<CollegePortal />} />

          {/* Staff: not linked from the menu. Staff use this URL directly. */}
          {SITE.staffLoginPath && <Route path={SITE.staffLoginPath} element={<StaffLogin />} />}
          <Route path="/dashboard" element={<Dashboard />} />

          {/* Design preview on your computer only (npm run dev). Not in the live build, not launched. */}
          {import.meta.env.DEV && <Route path="/preview/events" element={<Events />} />}

          {/* Any other address, and /404 (where the server sends untrusted browsers away from the staff pages) */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </div>
      </Suspense>
      {/* The footer is shown on Home and About Us only */}
      {(pathname === '/' || pathname.replace(/\/+$/, '') === '/about') && <Footer />}
    </IntroGate>
  );
}