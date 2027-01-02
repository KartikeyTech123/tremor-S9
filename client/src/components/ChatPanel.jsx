// client/src/components/ChatPanel.jsx
// The chat window behind the "Ask Tremor" button. The answers come from ../lib/chatBrain.js, in the browser:
// nothing a visitor types is sent or stored anywhere. Events, rules, venues and "full" come live from the
// server (/api/fest-events), so a change in the dashboard shows here too. To change what it says, edit chatBrain.js.

import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, collegeApi } from '../lib/api.js';
import { WELCOME, answer } from '../lib/chatBrain.js';
import { CATEGORIES, CATEGORY_ORDER } from '../eventsData.js';
import { SITE } from '../config.js';

// Until the live list arrives, or if it can't be loaded
const FALLBACK = CATEGORY_ORDER.flatMap((k) => CATEGORIES[k].events.map((e) => ({ ...e, cat: k, status: 'open', podium: e.podium || 3 })));
const FRESH_MS = 60000; // ask the server again after a minute

async function loadData() {
  const [ev, st, md] = await Promise.allSettled([api('/fest-events'), api('/students/status'), collegeApi('/auth/mode')]);
  const live = ev.status === 'fulfilled' && Array.isArray(ev.value.events);
  return {
    events: live ? ev.value.events : FALLBACK,
    live,
    regOpen: st.value?.open !== false,
    sportsSolo: st.value?.sportsSolo === true,
    docs: st.value?.docs,
    mode: md.value?.mode || 'classic',
    site: SITE
  };
}

function Bubble({ m, onPage }) {
  return (
    <div className="cb-bot">
      {m.blocks.map((b, i) => {
        const List = b.ordered ? 'ol' : 'ul';
        return (
          <div className="cb-block" key={i}>
            {b.title && <p className="cb-t">{b.title}</p>}
            {b.text && <p>{b.text}</p>}
            {b.items?.length > 0 && <List>{b.items.map((t, n) => <li key={n}>{t}</li>)}</List>}
          </div>
        );
      })}
      {m.links.length > 0 && (
        <div className="cb-links">
          {m.links.map((l) => (l.to
            ? <Link key={l.label} to={l.to} onClick={onPage}>{l.label}</Link>
            : <a key={l.label} href={l.href} {...(l.href.startsWith('tel:') ? {} : { target: '_blank', rel: 'noopener noreferrer' })}>{l.label}</a>))}
        </div>
      )}
    </div>
  );
}

export default function ChatPanel({ open, onClose }) {
  const [log, setLog] = useState([{ id: 0, ...WELCOME }]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const data = useRef({ at: 0, load: null });
  const topic = useRef(null);  // the event being talked about, for "and the rules?"
  const turn = useRef(0);      // goes up on "Start again", so a late answer is dropped
  const nextId = useRef(1);
  const list = useRef(null);
  const input = useRef(null);
  const box = useRef(null);

  const getData = useCallback(() => {
    if (!data.current.load || Date.now() - data.current.at > FRESH_MS) data.current = { at: Date.now(), load: loadData() };
    return data.current.load;
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    getData();
    // On a phone, focusing the box would push the keyboard over the quick replies
    if (window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) input.current?.focus();
    else box.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // A new question: show it at the top, so a long answer is read from its start
  useEffect(() => {
    const el = list.current;
    const mine = el?.querySelectorAll('.cb-me');
    const last = mine?.[mine.length - 1];
    if (last) el.scrollTo({ top: last.offsetTop - el.offsetTop - 12, behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [log, busy]);

  const ask = async (q) => {
    const question = q.trim();
    if (!question || busy) return;
    const t = turn.current;
    setText('');
    setBusy(true);
    setLog((l) => [...l, { id: nextId.current++, me: question }]);
    const [d] = await Promise.all([getData(), new Promise((r) => setTimeout(r, 450))]);
    if (t !== turn.current) return;
    const a = answer(question, d, topic.current);
    topic.current = a.event;
    setLog((l) => [...l, { id: nextId.current++, ...a }]);
    setBusy(false);
  };

  const restart = () => {
    turn.current += 1;
    topic.current = null;
    setBusy(false);
    setText('');
    setLog([{ id: nextId.current++, ...WELCOME }]);
  };

  const latest = log[log.length - 1];
  return (
    <section className="cb" role="dialog" aria-label="Ask Tremor" hidden={!open} tabIndex={-1} ref={box}>
      <header className="cb-head">
        <img src="/images/butterfly.webp" alt="" />
        <div><h2>Ask Tremor</h2><p>Automatic helper for events and sign-in</p></div>
        <button type="button" onClick={restart}>Start again</button>
        <button type="button" className="cb-x" onClick={onClose} aria-label="Close chat">&times;</button>
      </header>

      <div className="cb-log" ref={list} role="log" aria-live="polite">
        {log.map((m) => (m.me ? <p className="cb-me" key={m.id}>{m.me}</p> : <Bubble key={m.id} m={m} onPage={onClose} />))}
        {busy && <div className="cb-bot cb-typing" aria-label="Typing"><i /><i /><i /></div>}
        {!busy && latest.chips?.length > 0 && (
          <div className="cb-chips" role="group" aria-label="Quick replies">
            {latest.chips.map(([label, q]) => <button type="button" key={label} onClick={() => ask(q)}>{label}</button>)}
          </div>
        )}
      </div>

      <form className="cb-form" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
        <input ref={input} value={text} onChange={(e) => setText(e.target.value)} maxLength={200} placeholder="e.g. cricket rules" aria-label="Your question" autoComplete="off" enterKeyHint="send" />
        <button className="cb-send" disabled={busy || !text.trim()} aria-label="Send">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" /></svg>
        </button>
      </form>
    </section>
  );
}
