// client/src/components/TeamsView.jsx
// "Teams" page of the contingent dashboard (pages/CollegePortal.jsx): put a whole team into an event at once.
// Any number of teams, of any size. The size from the event's rules (server/src/teamSize.js) is only a guide.
// Server side: "/teams" in server/src/routes/college.js. Styles: "cd-tm" classes at the end of styles.css.

import { useEffect, useMemo, useRef, useState } from 'react';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const sizeText = ({ min, max }) => (min === max ? `${min}` : `${min} to ${max}`);

/** What the rules say, next to how many are picked. It never stops a team from being saved. */
function sizeNote(size, n) {
  if (!size.min) return 'Pick everyone who is in this team.';
  if (!n) return `The rules say ${sizeText(size)} in a team.`;
  if (n < size.min) return `${n} picked. The rules say ${sizeText(size)}, so you can add ${size.min - n} more now or later.`;
  if (n > size.max) return `${n} picked. The rules say ${sizeText(size)}. You can still save it.`;
  return `${n} picked. That’s a full team.`;
}

function TeamForm({ start, events, students, canPick, saving, onSave, onClose, onAddStudent }) {
  const [eventId, setEventId] = useState(start.eventId || '');
  const [picked, setPicked] = useState(() => new Set(start.ids || []));
  const [q, setQ] = useState('');
  const box = useRef(null);
  useEffect(() => { box.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }); box.current?.querySelector('select, input')?.focus({ preventScroll: true }); }, []);

  const event = events.find((e) => String(e.id) === String(eventId));
  const groups = useMemo(() => {
    const m = new Map();
    events.filter(canPick).forEach((e) => m.set(e.categoryLabel, [...(m.get(e.categoryLabel) || []), e]));
    return [...m];
  }, [events, canPick]);
  const needle = q.trim().toLowerCase();
  const shown = students.filter((s) => !needle || `${s.full_name} ${s.department || ''} ${s.phone || ''}`.toLowerCase().includes(needle));
  const toggle = (id) => setPicked((old) => {
    const next = new Set(old);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  // Where this student already is in the chosen event
  const elsewhere = (s) => {
    const r = event && s.registrations.find((x) => String(x.event_id) === String(event.id));
    return r?.team && r.team !== start.team ? `In Team ${r.team} now${picked.has(s.id) ? ', will move here' : ''}` : '';
  };

  return (
    <form className="cd-panel cd-tm-form" ref={box} onSubmit={(e) => { e.preventDefault(); if (event && picked.size) onSave(event, start.team, [...picked]); }}>
      <h2>{start.team ? `${event?.name}: change Team ${start.team}` : 'Make a team'}</h2>
      {!start.team && (
        <label>
          Event
          <select value={eventId} onChange={(e) => setEventId(e.target.value)} required>
            <option value="">Choose an event</option>
            {groups.map(([label, list]) => (
              <optgroup key={label} label={label}>
                {list.map((e) => <option key={e.id} value={String(e.id)}>{e.name}{e.full ? ' (full: no new teams)' : ''}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
      )}

      {students.length === 0 ? (
        <div className="cd-tm-none">
          <p className="cd-hint">Add your students first, then put them in a team here.</p>
          <button type="button" className="cd-btn is-main" onClick={onAddStudent}>Register a student</button>
        </div>
      ) : event && (
        <>
          <p className="cd-tm-size" role="status">{sizeNote(event.size, picked.size)}</p>
          {event.size.text && <p className="cd-hint">From the rules: {event.size.text}</p>}
          {start.team && <p className="cd-hint">If you untick someone, they leave this event. They stay in your student list.</p>}
          {students.length > 8 && (
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a student" aria-label="Find a student" />
          )}
          <div className="cd-tm-pick" role="group" aria-label="Students in this team">
            {shown.map((s) => (
              <label key={s.id} className={`cd-evpick${picked.has(s.id) ? ' is-on' : ''}`}>
                <input type="checkbox" checked={picked.has(s.id)} onChange={() => toggle(s.id)} />
                <span>{s.full_name}<small>{elsewhere(s) || [s.department, s.year].filter(Boolean).join(', ')}</small></span>
              </label>
            ))}
            {shown.length === 0 && <p className="cd-hint">Nobody matches “{q.trim()}”.</p>}
          </div>
        </>
      )}

      <div className="cd-actions">
        {students.length > 0 && (
          <button type="submit" className="cd-btn is-main" disabled={saving || !event || !picked.size}>{saving ? 'Saving…' : 'Save team'}</button>
        )}
        <button type="button" className="cd-btn" onClick={onClose}>Cancel</button>
      </div>
    </form>
  );
}

/**
 * events: every event, with .size and .categoryLabel     students: with .registrations [{ event_id, team }]
 * openIds: ids of the events that can be changed now      message: the saved / error box of the dashboard
 * onStart() clears the last message. onSave(event, team, ids) and onRemove(event, team) return true when it worked
 */
export default function TeamsView({ events, students, openIds, regsOpen, message, onSave, onRemove, onStart, onAddStudent }) {
  const [form, setForm] = useState(null); // { eventId, team, ids } while making or changing a team
  const [saving, setSaving] = useState(false);
  const canPick = useMemo(() => (e) => !e.size.solo && openIds.has(String(e.id)) && (!e.full || Number(e.registered) > 0), [openIds]);
  const anyOpen = events.some(canPick);

  // Each event with its teams, and students registered for it who are not in a team yet
  const cards = useMemo(() => events.map((event) => {
    const teams = new Map();
    const loose = [];
    students.forEach((s) => {
      const r = s.registrations.find((x) => String(x.event_id) === String(event.id));
      if (!r) return;
      if (r.team) teams.set(r.team, [...(teams.get(r.team) || []), s]);
      else if (!event.size.solo) loose.push(s);
    });
    return { event, loose, teams: [...teams].sort(([a], [b]) => a - b) };
  }).filter((c) => c.teams.length || c.loose.length), [events, students]);

  const open = (start) => { onStart(); setForm({ ...start, key: Date.now() }); };
  const save = async (event, team, ids) => {
    setSaving(true);
    const ok = await onSave(event, team, ids);
    setSaving(false);
    if (ok) setForm(null);
  };

  return (
    <>
      <header className="cd-head">
        <div>
          <h1>Teams</h1>
          <p>Put a whole team into an event in one go. Make as many teams as you want, with as many students as you want.</p>
        </div>
        {anyOpen && !form && (
          <div className="cd-actions"><button type="button" className="cd-btn is-main" onClick={() => open({})}>Make a team</button></div>
        )}
      </header>
      {message}
      {!anyOpen && (
        <p className="cd-msg is-warn">
          {regsOpen ? 'No team event is open right now. You can make teams once one opens.' : 'Event registrations are closed right now, so teams can’t be changed. The ones you made are safe.'}
        </p>
      )}

      {form && (
        <TeamForm key={form.key} start={form} events={events} students={students} canPick={canPick} saving={saving}
          onSave={save} onClose={() => setForm(null)} onAddStudent={onAddStudent} />
      )}

      {cards.length === 0 && !form && (
        <div className="cd-panel cd-empty">
          <p>No teams yet.</p>
          <p className="cd-hint">For solo events, just tick the event when you register a student.</p>
        </div>
      )}

      <div className="cd-tm-events">
        {cards.map(({ event, teams, loose }) => {
          const editable = openIds.has(String(event.id));
          return (
            <section key={event.id} className={`cd-panel cd-c-${event.color}`}>
              <div className="cd-panel-head">
                <h2>{event.name}</h2>
                <span className="cd-hint">{teams.length ? plural(teams.length, 'team') : 'No team yet'}</span>
              </div>
              {teams.map(([team, list]) => (
                <div className="cd-tm-team" key={team}>
                  <div>
                    <b>Team {team}</b>
                    <span className="cd-hint">
                      {plural(list.length, 'student')}{list.length < (event.size.min || 0) && `, ${event.size.min - list.length} more to fill the team`}
                    </span>
                    <p>{list.map((s) => s.full_name).join(', ')}</p>
                  </div>
                  {editable && (
                    <div className="cd-actions">
                      <button type="button" className="cd-btn" aria-label={`Change Team ${team} of ${event.name}`}
                        onClick={() => open({ eventId: String(event.id), team, ids: list.map((s) => s.id) })}>Change</button>
                      <button type="button" className="cd-btn is-danger" aria-label={`Remove Team ${team} from ${event.name}`}
                        onClick={async () => { if (await onRemove(event, team, list.length)) setForm(null); }}>Remove</button>
                    </div>
                  )}
                </div>
              ))}
              {loose.length > 0 && (
                <div className="cd-tm-team is-loose">
                  <div>
                    <b>Not in a team yet</b>
                    <p>{loose.map((s) => s.full_name).join(', ')}</p>
                  </div>
                  {editable && (
                    <div className="cd-actions">
                      <button type="button" className="cd-btn" onClick={() => open({ eventId: String(event.id), ids: loose.map((s) => s.id) })}>Make them a team</button>
                    </div>
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}
