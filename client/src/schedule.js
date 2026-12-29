// client/src/schedule.js
// The Season 9 event flow: the three days, where each one happens, and a Google Maps link to each venue.
// Used by the pop-up shown when someone opens the site (components/SchedulePopup.jsx) and by the
// Events page, which links an event's venue to its map. The full timetable is the PDF below.
// Each event's own date and venue are stored with the event (dashboard -> Events & rules).

export const EVENT_FLOW_PDF = '/videos/Tremor-Season-9-Event-Flow.pdf';

export const VENUES = {
  hinduja: { name: 'Hinduja College, Worli Campus', map: 'https://share.google/v0RoKn5QzAoPtCjkh' },
  auditorium: { name: 'Ravindra Natya Mandir, Auditorium', map: 'https://share.google/E53TgEabp3IwZuJwL' },
  turf: { name: 'Jain Gymkhana Turf, Marine Lines', map: 'https://share.google/W64tBlY1qlWmVi4wW' },
  cafe: { name: 'Void Gaming, Charni Road', map: 'https://share.google/DV7pm70Dhch53Co8h' },
  lawn: { name: 'Pancharatna Lawns, Charni Road', map: 'https://share.google/WPiYHpfNEV7aew9cE' }
};

export const DAYS = [
  { n: 1, date: 'Sunday, 3 January 2027', short: '3 Jan', title: 'Management Day', places: [{ what: 'Management events', venue: 'hinduja' }] },
  { n: 2, date: 'Monday, 4 January 2027', short: '4 Jan', title: 'Cultural Day', places: [{ what: 'Cultural events', venue: 'auditorium' }] },
  {
    n: 3, date: 'Tuesday, 5 January 2027', short: '5 Jan', title: 'Sports, E-Sports & Pro Night', places: [
      { what: 'Sports', venue: 'turf' },
      { what: 'E-Sports', venue: 'cafe' },
      { what: 'Wrath of .WAV & Pro Night', venue: 'lawn' }
    ]
  }
];

/** The map link for a venue written on an event ("Void Gaming, Charni Road"), or null. */
export function mapFor(venueText) {
  const v = String(venueText || '').trim().toLowerCase();
  if (!v) return null;
  const hit = Object.values(VENUES).find((x) => x.name.toLowerCase() === v || v.startsWith(x.name.split(',')[0].toLowerCase()));
  return hit ? hit.map : null;
}

/** "Sunday, 3 January 2027" -> "Sun, 3 Jan" for the small event cards. Anything else is shown as it is. */
export function shortDate(text) {
  const m = String(text || '').match(/^(\w{3})\w*,\s*(\d{1,2})\s+(\w{3})/);
  return m ? `${m[1]}, ${m[2]} ${m[3]}` : String(text || '');
}
