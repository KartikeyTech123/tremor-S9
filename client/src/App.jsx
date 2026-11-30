import { useEffect, useLayoutEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import BackgroundVideo from './components/BackgroundVideo.jsx';
import IntroGate from './components/IntroGate.jsx';
import Navbar from './components/Navbar.jsx';
import Footer from './components/Footer.jsx';
import { track } from './lib/track.js';
import Home from './pages/Home.jsx';
import About from './pages/About.jsx';
import Archive from './pages/Archive.jsx';
import Events from './pages/Events.jsx';
import Sponsors from './pages/Sponsors.jsx';
import Members from './pages/Members.jsx';
import Contact from './pages/Contact.jsx';
import SignIn from './pages/SignIn.jsx';
import StaffLogin from './pages/StaffLogin.jsx';
import Dashboard from './pages/Dashboard.jsx';
import CollegePortal from './pages/CollegePortal.jsx';
import Privacy from './pages/Privacy.jsx';
import Terms from './pages/Terms.jsx';
import { Gate } from './lib/launch.jsx';

// CollegesPanel (the staff Colleges tab) is NOT a route. It is shown inside Dashboard.jsx.

export default function App() {
  const { pathname, hash } = useLocation();

  // Lets styles.css style one page differently: body[data-page="about"] { ... }
  useLayoutEffect(() => {
    document.body.dataset.page = pathname.split('/')[1] || 'home';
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
      <div key={pathname} className="route-wrap">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/about" element={<About />} />
          <Route path="/archive" element={<Gate to="/archive"><Archive /></Gate>} />
          <Route path="/events" element={<Gate to="/events"><Events /></Gate>} />
          <Route path="/sponsors" element={<Gate to="/sponsors"><Sponsors /></Gate>} />
          <Route path="/members" element={<Members team="core" />} />
          <Route path="/members/web" element={<Members team="web" />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/terms" element={<Terms />} />

          {/* CL / ACL: sign in, then their own dashboard (separate from the staff login) */}
          <Route path="/signin" element={<SignIn />} />
          <Route path="/register" element={<SignIn mode="register" />} />
          <Route path="/college" element={<CollegePortal />} />

          {/* Staff: not linked from the menu. Staff use this URL directly. */}
          <Route path="/staff-login" element={<StaffLogin />} />
          <Route path="/dashboard" element={<Dashboard />} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
      {/* The footer is shown on Home and About Us only */}
      {(pathname === '/' || pathname.replace(/\/+$/, '') === '/about') && <Footer />}
    </IntroGate>
  );
}