import { useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import BackgroundVideo from './components/BackgroundVideo.jsx';
import IntroGate from './components/IntroGate.jsx';
import Navbar from './components/Navbar.jsx';
import Footer from './components/Footer.jsx';
import ConsentBanner from './components/ConsentBanner.jsx';
import { track } from './lib/track.js';
import { applySeo } from './lib/seo.js';
import { loadAnalytics, pageView } from './lib/analytics.js';
import Home from './pages/Home.jsx';
import About from './pages/About.jsx';
import Archive from './pages/Archive.jsx';
import Events from './pages/Events.jsx';
import Sponsors from './pages/Sponsors.jsx';
import Members from './pages/Members.jsx';
import Contact from './pages/Contact.jsx';
import ThankYou from './pages/ThankYou.jsx';
import Privacy from './pages/Privacy.jsx';
import Terms from './pages/Terms.jsx';
import NotFound from './pages/NotFound.jsx';
import SignIn from './pages/SignIn.jsx';
import StaffLogin from './pages/StaffLogin.jsx';
import Dashboard from './pages/Dashboard.jsx';
import CollegePortal from './pages/CollegePortal.jsx';
import { SITE } from './config.js';

// The page list must match PUBLIC_PAGES / PRIVATE_PAGES in server/src/index.js
// (the server uses it for the sitemap and to answer unknown addresses with a 404 status).

export default function App() {
  const { pathname, hash } = useLocation();
  // Lets styles.css style one page differently: body[data-page="about"] { ... }
  // (the staff login address is a secret setting, so that page is always labelled "staff-login")
  useEffect(() => {
    document.body.dataset.page = pathname === SITE.staffLoginPath ? 'staff-login' : pathname.split('/')[1] || 'home';
  }, [pathname]);

  // Title, description and search-engine rules for this page, then analytics
  useEffect(() => {
    applySeo(pathname);
    pageView(pathname);
  }, [pathname]);
  useEffect(() => { loadAnalytics(); }, []);

  // Links like /about#faq: scroll to that section once the page has rendered
  useEffect(() => {
    if (!hash) return undefined;
    const t = setTimeout(() => {
      document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 150);
    return () => clearTimeout(t);
  }, [pathname, hash]);

  // Activity tracking: page views and clicks on anything marked data-track
  useEffect(() => { track('page_view', pathname); }, [pathname]);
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
      <main key={pathname} className="route-wrap" id="main">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/about" element={<About />} />
          <Route path="/archive" element={<Archive />} />
          <Route path="/events" element={<Events />} />
          <Route path="/sponsors" element={<Sponsors />} />
          <Route path="/members" element={<Members />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/thank-you" element={<ThankYou />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/terms" element={<Terms />} />

          {/* CL / ACL: sign in, then their own dashboard (separate from the staff login) */}
          <Route path="/signin" element={<SignIn />} />
          <Route path="/college" element={<CollegePortal />} />

          {/* Staff: never linked anywhere. The address is a secret set in client/.env (see config.js). */}
          <Route path={SITE.staffLoginPath} element={<StaffLogin />} />
          <Route path="/dashboard" element={<Dashboard />} />

          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      {/* The footer is shown only on the Home and About Us pages */}
      {(pathname === '/' || pathname === '/about') && <Footer />}
      <ConsentBanner />
    </IntroGate>
  );
}
