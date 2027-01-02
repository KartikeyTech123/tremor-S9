// client/src/components/ChatBot.jsx
// The "Ask Tremor" button (bottom right) on the public pages and the CL / ACL sign-in page.
// The chat window itself (ChatPanel.jsx) is its own small file, downloaded when it is first opened.
// Not on the staff pages, the college portal or unknown addresses. Styles: "cb-" at the end of ../styles.css.

import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { useIntroPlaying } from './IntroGate.jsx';

const ChatPanel = lazy(() => import('./ChatPanel.jsx'));
const PAGES = ['/', '/about', '/archive', '/events', '/sponsors', '/members', '/contact', '/signin', '/register', '/thank-you', '/privacy', '/terms'];

export default function ChatBot() {
  const { pathname } = useLocation();
  const playing = useIntroPlaying();
  const [open, setOpen] = useState(false);
  const [used, setUsed] = useState(false); // once opened it stays in the page, so the conversation is kept
  const fab = useRef(null);
  const wasOpen = useRef(false);
  const here = PAGES.includes(pathname.replace(/\/+$/, '') || '/');

  // Closed: the keyboard goes back to the button
  useEffect(() => {
    if (wasOpen.current && !open) fab.current?.focus({ preventScroll: true });
    wasOpen.current = open;
  }, [open]);

  if (playing || !here) return null;
  return createPortal(
    <>
      {!open && (
        <button type="button" className="cb-fab" ref={fab} onClick={() => { setUsed(true); setOpen(true); }} aria-haspopup="dialog" aria-label="Ask Tremor" data-track="chat:open">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M20.5 11.5a8 8 0 0 1-11.8 7L4 20l1.5-4.4a8 8 0 1 1 15-4.1z" /><path d="M9 11.5h.01M12.5 11.5h.01M16 11.5h.01" />
          </svg>
          <span>Ask Tremor</span>
        </button>
      )}
      {used && (
        <Suspense fallback={null}>
          <ChatPanel open={open} onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </>,
    document.body
  );
}
