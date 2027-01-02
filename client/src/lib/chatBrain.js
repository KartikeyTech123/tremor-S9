// client/src/lib/chatBrain.js
// What the chat helper (components/ChatPanel.jsx) answers. It is not an AI service: it looks for known words
// in the question (English and Hinglish) and answers only from the site's own data, so it can't make up a rule.
//
//   answer(question, data, lastEvent) -> { blocks, links, chips, event }
//     blocks  [{ title, text, items, ordered }]   what the bubble shows
//     links   [{ label, to | href }]              buttons that open a page, a map, a phone number
//     chips   [[label, question]]                 quick replies under the answer
//     event   slug of the event it is about, kept for follow-up questions ("and the rules?")
//   data: { events, live, regOpen, sportsSolo, docs, mode, site }
//
// Plain JavaScript with no JSX, so it can be tested with node.

import { CATEGORIES, CATEGORY_ORDER, CONDUCT, NO_SHOW, POINTS, TIERS } from '../eventsData.js';
import { DAYS, VENUES, mapFor } from '../schedule.js';

// Other words people use for an event, by its slug. Its name and type always work too.
const ALIASES = {
  'bluff-bullet': ['lucifer', 'lucifers', 'bluff', 'bluffing'],
  supernova: ['murder', 'murder mystery'],
  'merchant-s-gambit': ['merchant', 'merchants gambit', 'gambit', 'trading', 'trade', 'market simulation'],
  sackstorm: ['territory', 'takeover'],
  'shadow-hunters': ['shadow hunter', 'hunters'],
  'the-lost-city-of-code': ['lost city', 'treasure', 'treasure hunt'],
  'beyond-the-canvas': ['canvas', 'painting', 'face painting', 't shirt painting', 'paint'],
  'point-break': ['table tennis', 'tt', 'ping pong'],
  'the-renaissance-of-betrayal': ['betrayal'],
  'the-survivors': ['trial by shadow', 'survival'],
  'eclipse-the-final-night': ['final night'],
  'the-rebirth-reveal': ['euphoria', 'fashion', 'ramp walk'],
  'voices-unplugged': ['voices', 'unplugged', 'singing', 'singer', 'song', 'band'],
  'wrath-of-wav': ['wrath', 'wav', 'dj'],
  'summer-renaissance': ['freeze', 'dance', 'dancing', 'dancer'],
  'six-mania': ['cricket', 'box cricket'],
  'bend-it-like-bekham': ['beckham', 'bekham', 'football', 'soccer', 'futsal'],
  'catch-me-if-you-can': ['kho kho', 'khokho', 'kho'],
  'dodge-the-odds': ['dodgeball', 'dodge ball', 'dodge'],
  'speed-demons': ['sprint', 'athletics', 'running', 'relay'],
  'battle-of-titans': ['titans', 'tug of war', 'rope'],
  'battlegrounds-mobile': ['bgmi', 'pubg', 'battlegrounds', 'battleground'],
  'valorant-championship': ['valorant', 'valo'],
  'asphalt-racing-tournament': ['asphalt', 'racing', 'car race'],
  'mortal-kombat': ['mortal combat', 'kombat', 'mk']
};

const CAT_WORDS = {
  management: /\b(management|mgmt|manegment|managment)\b/,
  cultural: /\b(cultural|culturals|culture|cultral)\b/,
  esports: /\b(e ?sports?|gaming|video games?)\b/,
  sports: /\b(sports?|khel)\b/
};

// What is being asked. More than one can match: "rules and venue of cricket" answers both.
const ASKS = {
  rules: /\b(rules?|regulations?|rool|niyam|guidelines?|terms of play|disqualif\w*)\b/,
  venue: /\b(where|venues?|location|locations|place|address|map|maps|kaha|kahan|kidhar|jagah|reach there|directions?)\b/,
  date: /\b(when|dates?|day|days|kab|schedule|timetable|time table|time|timing|timings|baje|aaj|today|kal|tomorrow|reporting)\b/,
  cap: /\b(cap|caps|limit|limits|capacity|full|seats?|slots?|spots?|left|bacha|bachi|kitni teams?|kitne teams?|how many teams?|max(imum)? teams?)\b/,
  team: /\b(team size|size|members?|participants?|players?|per team|kitne log|kitne players?|kitne bande|how many (people|members|players|participants|students)|solo|individual|substitutes?)\b/,
  length: /\b(how long|duration|hours?|minutes?|kitna time|kitni der)\b/,
  points: /\b(points?|prizes?|scor\w*|podium|winners?|winning|negative|penalt\w*|inaam|jeet\w*|no show)\b/
};

const REGISTER = /\b(regist\w*|regester|registr\w*|resister|reg|sign ?up|enrol\w*|participate|take part|join|bhag|hissa|apply|entry)\b/;
const LOGIN = /\b(log ?in|log ?on|sign ?in|signin|portal|account)\b/;
const FORGOT = /\b(forgot|forget|forgotten|reset|bhul|bhool|change password|password)\b/;
const CODE = /\b(cc|cc code|contingent code|temporary code|temp code|tc)\b/;

export const norm = (s) => ` ${String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .replace(/['’`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()} `;
const has = (text, phrase) => text.includes(` ${phrase} `);
const fmt = (n) => (n < 0 ? '−' : '') + Math.abs(n).toLocaleString('en-IN');

// Small spelling slips: one wrong letter in 5+ letters, two in 8+
function near(a, b) {
  if (a === b) return true;
  const allow = b.length >= 8 ? 2 : b.length >= 5 ? 1 : 0;
  if (!allow || a[0] !== b[0] || Math.abs(a.length - b.length) > allow) return false;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length] <= allow;
}

const phrasesOf = (e) => [norm(e.name).trim(), norm(e.name).trim().replace(/^the /, ''), norm(e.kind).trim(), ...(ALIASES[e.slug] || [])]
  .filter((p) => p.length > 1);

/** The events a question names: usually one, several for "cricket and football". */
export function findEvents(text, events) {
  const hits = [];
  for (const e of events) {
    const best = phrasesOf(e).filter((p) => has(text, p)).sort((a, b) => b.length - a.length)[0];
    if (best) hits.push({ e, p: best });
  }
  if (hits.length) {
    // "trial by shadow" must not also count as another event's shorter word inside it
    return hits.filter((h) => !hits.some((o) => o !== h && o.p.length > h.p.length && has(` ${o.p} `, h.p))).map((h) => h.e);
  }
  const words = text.trim().split(' ').filter((w) => w.length >= 5);
  return events.filter((e) => phrasesOf(e).some((p) => !p.includes(' ') && p.length >= 5 && words.some((w) => near(w, p))));
}

// ---------- facts ----------
const capFact = (e) => e.facts.find((f) => /\bcap\b/i.test(f)) || e.facts.find((f) => /^\d+\s+teams?\b(?!\s+per\b)/i.test(f));
const lengthFacts = (e) => e.facts.filter((f) => /\b(hours?|minutes?|overs)\b/i.test(f));
const teamFacts = (e) => e.facts.filter((f) => f !== capFact(e) && !lengthFacts(e).includes(f));

const STATUS = {
  open: 'Registrations are open.',
  full: 'This event is full, so registrations have stopped.',
  closed: 'Registrations for this event are closed.',
  coming_soon: 'Registrations for this event open soon.'
};
function statusLine(e, d) {
  if (!d.live) return 'I could not load the live status right now. Open the event page to check if it still has space.';
  if (!d.regOpen && e.status === 'open') return 'Registrations are closed right now.';
  return STATUS[e.status] || '';
}

const eventLink = (e) => ({ label: `Open ${e.name}`, to: `/events?c=${e.cat}&g=${e.slug}` });
const mapLink = (e) => (mapFor(e.venue) ? [{ label: 'Open in Maps', href: mapFor(e.venue) }] : []);
const phone = (n) => `tel:${n.replace(/[^\d+]/g, '')}`;
const callLinks = (d) => [
  { label: `Call ${d.site.eventsPhone}`, href: phone(d.site.eventsPhone) },
  { label: 'Contact form', to: '/contact' }
];

const START = [['Events', 'Show all events'], ['Venues & dates', 'Where and when is Tremor?'], ['How to register', 'How do I register?'],
  ['How to log in', 'How do I log in?'], ['Which events are full?', 'Which events are full?'], ['Points', 'How do points work?']];
const eventChips = (e, skip = []) => [['Rules', 'rules'], ['Date & venue', 'venue'], ['Team & cap', 'cap'], ['Points', 'points'], ['Register', 'register']]
  .filter(([, k]) => !skip.includes(k))
  .map(([label, k]) => [label, { rules: `Rules of ${e.name}`, venue: `When and where is ${e.name}?`, cap: `Team size and cap of ${e.name}`,
    points: `Points for ${e.name}`, register: `How do I register for ${e.name}?` }[k]]);
const catChips = () => CATEGORY_ORDER.map((k) => [CATEGORIES[k].label, `${CATEGORIES[k].label} events`]);
const pickChips = (list) => list.map((e) => [e.name, `Tell me about ${e.name}`]);

export const WELCOME = {
  blocks: [{ text: 'Hi! I’m the Tremor helper. Ask me about any event: its rules, venue, cap, team size or points. I can also show you how to log in and register.' },
    { text: 'You can type in English or Hinglish, or tap a button.' }],
  links: [], chips: START, event: null
};

// ---------- one event ----------
function aboutEvent(e, asks, d) {
  const blocks = [];
  const links = [];
  const skip = [];
  if (asks.has('date') || asks.has('venue')) {
    blocks.push({ title: `${e.name}: date and venue`, items: [e.event_date || 'The date is not on the site yet.', e.venue || 'The venue is not on the site yet.'] });
    if (asks.has('date')) blocks.push({ text: 'Exact timings are not published on the site. Your CL or Team Tremor can confirm the reporting time.' });
    links.push(...mapLink(e));
    skip.push('venue');
  }
  if (asks.has('cap') || asks.has('team')) {
    blocks.push({ title: `${e.name}: team and cap`, items: [...teamFacts(e), capFact(e) || 'No cap is written for this event.'] }, { text: statusLine(e, d) });
    skip.push('cap');
  }
  if (asks.has('length')) {
    const l = lengthFacts(e);
    blocks.push(l.length ? { title: `${e.name}: duration`, items: l } : { text: `The duration of ${e.name} is not written on the site.` });
  }
  if (asks.has('points')) {
    const p = (POINTS[e.tier] || []).slice(0, e.podium === 2 ? 2 : 3);
    const miss = NO_SHOW.find(([t]) => t === e.tier);
    blocks.push({ title: `${e.name}: points (${e.tier})`, items: [...p.map((n, i) => `${['1st', '2nd', '3rd'][i]} place: ${fmt(n)}`), ...(miss ? [`Registered but did not take part: ${fmt(miss[1])}`] : [])] });
    skip.push('points');
  }
  if (asks.has('rules')) {
    blocks.push({ title: `${e.name}: rules`, items: e.rules, ordered: true });
    skip.push('rules');
  }
  if (!blocks.length) {
    blocks.push({ title: e.name, text: `${[e.kind, CATEGORIES[e.cat].label, e.tier].filter(Boolean).join(' · ')}. ${e.hook}` },
      { items: [[e.event_date, e.venue].filter(Boolean).join(', '), ...e.facts].filter(Boolean) }, { text: statusLine(e, d) });
    links.push(...mapLink(e));
  }
  return { blocks, links: [...links, eventLink(e)], chips: eventChips(e, skip), event: e.slug };
}

// "Are phones allowed in Supernova?": the rules that mention it
const STOP = new Set(('a an the is are am was be do does did can could i we you my our your me us it its in on at of for to from with and or not no any if ' +
  'what which who how why there this that about tell show give please event events tremor allow allowed use bring need have has get will would should ' +
  'kya hai hain ka ki ke ko mein me se aur kar karna sakte sakta sakti hum main mujhe batao bata na ho kaise koi').split(' '));
const SAME = { phone: 'mobile', phones: 'mobile', mobiles: 'mobile', cellphone: 'mobile', late: 'time', shoes: 'footwear', clothes: 'attire', music: 'track', cheat: 'unfair', cheating: 'unfair' };
function rulesAbout(text, e) {
  const own = phrasesOf(e).join(' ').split(' ');
  const words = text.trim().split(' ').filter((w) => w.length > 2 && !STOP.has(w) && !own.includes(w));
  if (!words.length) return [];
  const stem = (w) => w.replace(/(ing|ed|es|s)$/, '');
  return e.rules.map((rule) => {
    const r = norm(rule).trim().split(' ').map(stem);
    return { rule, n: words.filter((w) => r.includes(stem(w)) || (SAME[w] && r.includes(stem(SAME[w])))).length };
  }).filter((x) => x.n).sort((a, b) => b.n - a.n).slice(0, 3).map((x) => x.rule);
}

// ---------- registering and signing in ----------
const noCode = (d) => d.mode === 'temporary';

function howToRegister(d, e) {
  const blocks = [];
  const links = [];
  const solo = d.sportsSolo && d.regOpen;
  if (e) {
    blocks.push({ title: `Register for ${e.name}`, text: statusLine(e, d) });
    links.push(eventLink(e));
    if (d.live && (e.status !== 'open' || !d.regOpen)) return { blocks, links: [...links, ...callLinks(d)], chips: [['Other events', 'Show all events'], ...eventChips(e, ['register'])], event: e.slug };
  } else if (!d.regOpen) blocks.push({ text: 'Event registrations are closed right now.' });

  if (solo && (!e || e.cat === 'sports')) {
    blocks.push({ title: 'Sports: on your own', ordered: true, items: [e ? `Open ${e.name} on the Events page.` : 'Open a Sports event on the Events page.', 'Press “Register on your own”.', 'Fill in your details and send the form.'] });
  }
  blocks.push({ title: 'If you are a student', text: 'Your college’s CL (Contingent Leader) or ACL (Assistant Contingent Leader) registers you. Give them your details and documents. You do not need a login.' });
  blocks.push({ title: 'If you are a CL or ACL', ordered: true, items: noCode(d)
    ? ['Open Sign In and choose Register.', 'Choose CL or ACL. No CC code is needed right now.', 'Fill in your college name, full name, email, phone and a password (at least 8 characters).', 'You get a code for your college. Note it down and share it with your CL / ACL.', 'Adding students to events is paused in the portal right now. Contact Team Tremor if you need to add someone.']
    : ['Open Sign In and choose Register. Already registered? Just sign in.', 'Choose CL or ACL and type the CC code Team Tremor gave your college.', 'Fill in your college name, full name, email, phone and a password (at least 8 characters).', `In the college portal, add each student and tick ${e ? e.name : 'their events'}.`, 'Upload each student’s documents.'] });
  return { blocks, links: [{ label: 'Register as CL / ACL', to: '/register' }, { label: 'Sign in', to: '/signin' }, ...links],
    chips: [['Documents needed', 'Which documents are needed?'], ['What is a CC code?', 'What is a CC code?'], ['How to log in', 'How do I log in?'], ...(e ? [['Rules', `Rules of ${e.name}`]] : [['Events', 'Show all events']])], event: e ? e.slug : undefined };
}

const howToLogin = (d) => ({
  blocks: [{ title: 'How to log in (CL / ACL)', ordered: true, items: ['Open the Sign In page.', 'Type the email and password you registered with.', 'Press Sign in. Your college portal opens.'] },
    { text: 'Only a college’s CL and ACL have a login. Students do not need one.' },
    ...(noCode(d) ? [{ text: 'First time here? Register first. No CC code is needed right now.' }] : [{ text: 'First time here? Register first with your college’s CC code.' }])],
  links: [{ label: 'Sign in', to: '/signin' }, { label: 'Register', to: '/register' }],
  chips: [['Forgot password', 'I forgot my password'], ['How to register', 'How do I register?'], ['What is a CC code?', 'What is a CC code?']]
});

const forgot = (d) => ({
  blocks: [{ title: 'Forgot your password?', ordered: true, items: ['On the Sign In page, press “Forgot password?”.', 'Type the email you registered with. A 6-digit code comes by email; check spam too.', 'Type the code, then choose a new password (at least 8 characters).'] },
    { text: 'Never share your password or the code with anyone, including in this chat.' }],
  links: [{ label: 'Sign in', to: '/signin' }, callLinks(d)[1]], chips: [['How to log in', 'How do I log in?'], ['Contact', 'Contact Team Tremor']]
});

const ccCode = (d) => ({
  blocks: [{ title: 'CC code', text: 'A CC code (contingent code, for example CC-07) is given to each college by Team Tremor. One code allows one CL and one ACL login.' },
    { text: noCode(d) ? 'Right now you can register without one. After registering you get a code for your college.' : 'You need it to register as CL or ACL. No code yet, or a problem with it? Contact Team Tremor.' }],
  links: callLinks(d), chips: [['How to register', 'How do I register?'], ['How to log in', 'How do I log in?']]
});

function documents(d) {
  const need = [d.docs?.aadhaar !== false && 'Aadhaar card (masked, if possible)', d.docs?.college_id !== false && 'College ID card'].filter(Boolean);
  return {
    blocks: [need.length ? { title: 'Documents for each student', items: need } : { text: 'No document upload is needed right now.' },
      ...(need.length ? [{ text: 'A copy as JPG, PNG or PDF, up to 5 MB each.' }] : []), { text: 'Bring your college ID card to the venue too.' }],
    links: [], chips: [['How to register', 'How do I register?'], ['Venues & dates', 'Where and when is Tremor?']]
  };
}

const contact = (d) => ({
  blocks: [{ title: 'Contact Team Tremor', items: [`PR Head of Department: ${d.site.eventsPhone}`, `Sponsorships: ${d.site.sponsorPhone}`, `Email: ${d.site.contactEmail}`] }],
  links: [...callLinks(d), { label: 'Instagram', href: d.site.instagram }], chips: START.slice(0, 4)
});

// ---------- the whole fest ----------
function venues(only) {
  const days = only ? DAYS.filter((x) => only.includes(x.n)) : DAYS;
  const keys = [...new Set(days.flatMap((x) => x.places.map((p) => p.venue)))];
  return {
    blocks: [...days.map((x) => ({ title: `Day ${x.n}: ${x.date}`, text: x.title, items: x.places.map((p) => `${p.what}: ${VENUES[p.venue].name}`) })),
      { text: 'Exact timings are not published on the site. Your CL or Team Tremor can confirm them.' }],
    links: keys.map((k) => ({ label: `Map: ${VENUES[k].name.split(',')[0]}`, href: VENUES[k].map })),
    chips: only ? days.map((x) => [`Day ${x.n} events`, `Events on day ${x.n}`]) : DAYS.map((x) => [`Day ${x.n}`, `Events on day ${x.n}`])
  };
}

const dayEvents = (n, d) => {
  const day = DAYS.find((x) => x.n === n);
  const list = d.events.filter((e) => e.event_date === day.date);
  if (!list.length) return venues([n]);
  const v = venues([n]);
  return { blocks: [{ title: `Day ${n}: ${day.date}`, text: day.title, items: list.map((e) => `${e.name}${e.venue ? `, ${e.venue}` : ''}`) }], links: v.links, chips: pickChips(list) };
};

// Today or tomorrow in India, as a day of the fest (or null)
function dayFrom(text, now) {
  const m = /\bday ?([123])\b/.exec(text) || /\b([123])(?:st|nd|rd) day\b/.exec(text);
  if (m) return Number(m[1]);
  const j = /\b([345]) ?(?:th|rd)? ?jan(?:uary)?\b/.exec(text) || /\bjan(?:uary)? ([345])\b/.exec(text);
  if (j) return Number(j[1]) - 2;
  const plus = /\b(aaj|today)\b/.test(text) ? 0 : /\b(kal|tomorrow)\b/.test(text) ? 1 : null;
  if (plus === null) return null;
  const date = new Date(now + plus * 86400000).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
  return DAYS.find((x) => x.date.endsWith(`, ${date}`))?.n ?? 0; // 0: not a day of the fest
}

function caps(d, cat) {
  const list = d.events.filter((e) => !cat || e.cat === cat);
  const full = list.filter((e) => e.status === 'full');
  const blocks = [];
  if (!d.live) blocks.push({ text: 'I could not load the live status right now, so I can’t say which events are full.' });
  else blocks.push(full.length ? { title: 'Full right now', items: full.map((e) => e.name) } : { text: `No ${cat ? `${CATEGORIES[cat].label} ` : ''}event has reached its cap right now.` });
  blocks.push({ title: 'Cap of each event', items: list.filter(capFact).map((e) => `${e.name}: ${capFact(e).replace(/^cap\s*:\s*/i, '')}${e.status === 'full' ? ' (full)' : ''}`) });
  return { blocks, links: [{ label: 'Events page', to: '/events' }], chips: cat ? pickChips(list) : catChips() };
}

const points = () => ({
  blocks: [{ title: 'Points for a podium finish', items: TIERS.map((t) => `${t}: ${POINTS[t].map((p, i) => `${['1st', '2nd', '3rd'][i]} ${fmt(p)}`).join(', ')}`) },
    { title: 'Registered but did not take part', items: NO_SHOW.map(([t, p]) => `${t}: ${fmt(p)}`) },
    { title: 'Conduct', items: CONDUCT.map(([r, p]) => `${r}: ${fmt(p)}`) }],
  links: [{ label: 'How points work', to: '/events#points' }], chips: catChips()
});

function category(k, d) {
  const list = d.events.filter((e) => e.cat === k);
  return { blocks: [{ title: `${CATEGORIES[k].label}: ${list.length} events`, text: 'Tap one to see its details.' }, { items: list.map((e) => `${e.name}${e.kind ? ` (${e.kind})` : ''}${e.status === 'full' ? ', full' : ''}`) }],
    links: [{ label: `${CATEGORIES[k].label} page`, to: `/events?c=${k}` }], chips: pickChips(list) };
}

const allEvents = (d, text = 'Pick a category:') => ({
  blocks: [{ title: `${d.events.length} events in 4 categories`, text, items: CATEGORY_ORDER.map((k) => `${CATEGORIES[k].label}: ${d.events.filter((e) => e.cat === k).length} events`) }],
  links: [{ label: 'Events page', to: '/events' }, ...(d.site.eventsPdf?.url ? [{ label: 'Brochure (PDF)', href: d.site.eventsPdf.url }] : [])], chips: catChips()
});

const unknown = (d) => ({
  blocks: [{ text: 'Sorry, I don’t have an answer to that on the site. Try an event’s name with “rules”, “venue” or “cap”, or ask Team Tremor directly.' }],
  links: callLinks(d), chips: START
});

// ---------- the answer ----------
export function answer(question, d, last = null, now = Date.now()) {
  const q = norm(question);
  const reply = (r) => ({ links: [], chips: [], ...r, event: r.event === undefined ? null : r.event });
  if (!q.trim()) return reply(WELCOME);

  const found = findEvents(q, d.events);
  // An event's own name is not part of the question ("The Winning Edge" does not ask who wins)
  const rest = found.flatMap(phrasesOf).sort((a, b) => b.length - a.length).reduce((t, p) => t.split(` ${p} `).join('  '), q);
  const asks = new Set(Object.keys(ASKS).filter((k) => ASKS[k].test(rest)));
  // Not on the site: say so instead of answering something else
  if (/\b(fees?|price|cost|charges?|paisa|paise|parking|food|khana|lunch|certificates?|hotel|stay|accommodation|hostel|refund|tickets?|pass|passes)\b/.test(rest)) {
    return reply({ ...unknown(d), event: last });
  }
  const cat = CATEGORY_ORDER.find((k) => k !== 'sports' && CAT_WORDS[k].test(q)) || (CAT_WORDS.sports.test(q) ? 'sports' : null);

  if (!found.length) {
    if (FORGOT.test(q)) return reply(forgot(d));
    if (/\b(documents?|docs?|aadhaa?r|adhar|id card|college id|upload)\b/.test(q)) return reply(documents(d));
    if (/\b(sponsor\w*|partner\w*|stall)\b/.test(q)) {
      return reply({ blocks: [{ title: 'Sponsor Tremor', text: 'Send a sponsorship enquiry and the Marketing team will get back to you.' }],
        links: [{ label: 'Sponsorship form', to: '/contact?kind=sponsor' }, { label: `Call ${d.site.sponsorPhone}`, href: phone(d.site.sponsorPhone) }, { label: 'Our sponsors', to: '/sponsors' }], chips: START.slice(0, 3) });
    }
    if (CODE.test(q)) return reply(ccCode(d));
    if (REGISTER.test(q) && !asks.has('points')) {
      const e = last && /\b(it|this|that|isme|iske|is event|this event)\b/.test(q) ? d.events.find((x) => x.slug === last) : null;
      return reply(howToRegister(d, e));
    }
    if (LOGIN.test(q)) return reply(howToLogin(d));
    if (/\b(contact|call|phone number|number|email|mail|help|support|instagram|insta|baat)\b/.test(q)) return reply(contact(d));
    if (/\b(brochure|pdf)\b/.test(q) && d.site.eventsPdf?.url) return reply({ blocks: [{ text: 'Here is the Season 9 brochure.' }], links: [{ label: 'Brochure (PDF)', href: d.site.eventsPdf.url }], chips: catChips() });
    if (/\bpro ?(nite|night)\b/.test(q)) return reply(venues([3]));
  }

  // One or more events by name
  if (found.length > 3) return reply({ blocks: [{ text: 'Which event do you mean?' }], chips: pickChips(found) });
  if (found.length) {
    if (REGISTER.test(q) && !asks.size) return reply(howToRegister(d, found[0]));
    if (found.length === 1) {
      const hits = asks.size ? [] : rulesAbout(rest, found[0]);
      if (hits.length) return reply({ blocks: [{ title: `From the rules of ${found[0].name}`, items: hits }], links: [eventLink(found[0])], chips: [['All rules', `Rules of ${found[0].name}`], ...eventChips(found[0], ['rules'])], event: found[0].slug });
      if (!asks.size && /\b(allowed|allow|can|bring|use|sakte|sakta|sakti|chalega)\b/.test(rest)) {
        const a = aboutEvent(found[0], new Set(['rules']), d);
        return reply({ ...a, blocks: [{ text: 'I could not find a rule that mentions that. Here are all the rules; if it is still not clear, ask Team Tremor.' }, ...a.blocks], links: [...a.links, ...callLinks(d)] });
      }
      return reply(aboutEvent(found[0], asks, d));
    }
    const all = found.map((e) => aboutEvent(e, asks, d));
    return reply({ blocks: all.flatMap((a) => a.blocks), links: found.map(eventLink), chips: pickChips(found) });
  }

  const day = dayFrom(q, now);
  if (day) return reply(dayEvents(day, d));
  if (day === 0) return reply({ ...venues(), blocks: [{ text: 'There are no Tremor events on that day.' }, ...venues().blocks] });

  // A follow-up about the event we were just talking about ("and the rules?")
  const whole = cat || /\b(all|every|sab|sabhi|saare|which|konsa|konse|kaunsa|kaunse|events|tremor|fest|work)\b/.test(q);
  const prev = last && !whole ? d.events.find((e) => e.slug === last) : null;
  if (prev && asks.size) return reply(aboutEvent(prev, asks, d));

  if (asks.has('cap')) return reply(caps(d, cat));
  if (asks.has('points')) return reply(points());
  if (asks.has('rules') || asks.has('team') || asks.has('length')) {
    const list = cat ? d.events.filter((e) => e.cat === cat) : null;
    const what = asks.has('rules') ? 'Rules of' : asks.has('team') ? 'Team size and cap of' : 'How long is';
    return reply(list ? { blocks: [{ text: `Which ${CATEGORIES[cat].label} event?` }], chips: list.map((e) => [e.name, `${what} ${e.name}`]) }
      : { ...allEvents(d, 'Every event has its own. Pick a category, then an event:') });
  }
  if (asks.has('venue') || asks.has('date')) {
    const keys = cat && { management: [1], cultural: [2], sports: [3], esports: [3] }[cat];
    return reply(venues(keys));
  }
  if (cat) return reply(category(cat, d));
  if (/\b(events?|competitions?|list|games?)\b/.test(q)) return reply(allEvents(d));
  if (/\b(what is tremor|about tremor|tremor kya|tremor|fest)\b/.test(q)) {
    return reply({ blocks: [{ text: `Tremor is the annual intercollege fest of ${d.site.college}. Season 9 runs from 3 to 5 January 2027.` }], links: [{ label: 'About Tremor', to: '/about' }], chips: START });
  }
  if (/\b(thanks?|thank you|thx|shukriya|dhanyavaad|ok|okay|great|nice|bye)\b/.test(q)) return reply({ blocks: [{ text: 'Happy to help. All the best for Tremor!' }], chips: START, event: last });
  if (/\b(hi|hii+|hello|hey|hlo|namaste|yo|start|menu)\b/.test(q)) return reply(WELCOME);
  if (prev) {
    const hits = rulesAbout(q, prev);
    if (hits.length) return reply({ blocks: [{ title: `From the rules of ${prev.name}`, items: hits }], links: [eventLink(prev)], chips: eventChips(prev), event: last });
  }
  return reply({ ...unknown(d), event: last });
}
