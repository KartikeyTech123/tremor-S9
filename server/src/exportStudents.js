// server/src/exportStudents.js
// Excel of the students who registered themselves on the Events page, built fresh on every click.
// Same look as the other Excel downloads (dark header, frozen first row, filter buttons on every column).
//
//   "Students"    one row per registration, in the order and with the filters shown on the dashboard
//   "By event"    how many students each event has (new / confirmed / cancelled)
//   one sheet per category (Management, Cultural, Sports, E-Sports)
//
// Highlights: yellow = New, green = Confirmed / Uploaded, grey = Cancelled, red = a card is missing.
//
// Used by CP and PR HOD (Dashboard -> Student registrations -> Download Excel).

import ExcelJS from 'exceljs';
import { finishLook, withMarks, addMarks, MARK_LOOK, GREEN, GREY, RED, YELLOW } from './excelLook.js';

const HEAD = { font: 'FFFFFFFF', fill: 'FF0B3A5E' };
const DATE_FMT = 'dd-mmm-yyyy hh:mm';
const STATUS = { new: 'New', confirmed: 'Confirmed', cancelled: 'Cancelled' };

const CARD = [['Uploaded', GREEN], ['Missing', RED]];
const LOOK = {
  bold: ['name'],
  values: { status: [['New', YELLOW], ['Confirmed', GREEN], ['Cancelled', GREY]], aadhaar: CARD, college_id: CARD }
};

// The Sports individuals file also has the columns the team fills in (excelLook.js)
const SOLO_LOOK = { ...LOOK, values: { ...LOOK.values, ...MARK_LOOK.values }, columns: MARK_LOOK.columns };

const COLUMNS = [
  { header: 'Sr No', key: 'sr', width: 7 },
  { header: 'Student name', key: 'name', width: 26 },
  { header: 'College', key: 'college', width: 36 },
  { header: 'Age', key: 'age', width: 6 },
  { header: 'Email', key: 'email', width: 32 },
  { header: 'Mobile', key: 'phone', width: 14 },
  { header: 'Event', key: 'event', width: 28 },
  { header: 'Category', key: 'category', width: 12 },
  { header: 'Status', key: 'status', width: 11 },
  { header: 'Aadhaar card', key: 'aadhaar', width: 13 },
  { header: 'College ID card', key: 'college_id', width: 15 },
  { header: 'Registered on', key: 'at', width: 18, style: { numFmt: DATE_FMT } },
  { header: 'Notes', key: 'notes', width: 34 }
];

function sheet(wb, name, columns, rows, look = LOOK) {
  const ws = wb.addWorksheet(name);
  ws.columns = columns;
  rows.forEach((r) => ws.addRow(r));
  if (look === SOLO_LOOK) addMarks(ws);
  finishLook(ws, { head: HEAD, ...look });
  return ws;
}

const toRow = (r, i) => ({
  sr: i + 1,
  name: r.full_name,
  college: r.college,
  age: r.age,
  email: r.email,
  phone: r.phone, // kept as text so Excel doesn't turn it into 9.87E+09
  event: r.event_name,
  category: r.category,
  status: STATUS[r.status] || r.status,
  at: r.created_at ? new Date(r.created_at) : '',
  aadhaar: r.aadhaar_type ? 'Uploaded' : 'Missing',
  college_id: r.college_id_type ? 'Uploaded' : 'Missing',
  notes: r.notes || ''
});

export async function sendStudentsExcel(res, rows, events) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Tremor';

  sheet(wb, 'Students', COLUMNS, rows.map(toRow));

  const count = new Map();
  for (const r of rows) {
    const c = count.get(r.event_slug) || { new: 0, confirmed: 0, cancelled: 0 };
    c[r.status] = (c[r.status] || 0) + 1;
    count.set(r.event_slug, c);
  }
  sheet(wb, 'By event', [
    { header: 'Event', key: 'event', width: 30 },
    { header: 'Category', key: 'category', width: 12 },
    { header: 'Tier', key: 'tier', width: 9 },
    { header: 'Total', key: 'total', width: 8 },
    { header: 'New', key: 'new', width: 8 },
    { header: 'Confirmed', key: 'confirmed', width: 11 },
    { header: 'Cancelled', key: 'cancelled', width: 11 }
  ], events.map((e) => {
    const c = count.get(e.slug) || { new: 0, confirmed: 0, cancelled: 0 };
    return { event: e.name, category: e.category, tier: e.tier, total: c.new + c.confirmed + c.cancelled, ...c };
  }), { bold: ['event'], values: { total: [[0, YELLOW]] } });

  for (const category of [...new Set(events.map((e) => e.category))]) {
    sheet(wb, category, COLUMNS, rows.filter((r) => r.category === category).map(toRow));
  }

  await send(res, wb, 'tremor-student-registrations');
}

async function send(res, wb, name) {
  const today = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${name}-${today}.xlsx"`);
  res.setHeader('Cache-Control', 'no-store');
  await wb.xlsx.write(res);
  res.end();
}

// Excel sheet names: at most 31 characters, none of : \ / ? * [ ], and no two the same
function sheetName(raw, used) {
  const base = String(raw || 'Event').replace(/[:\\/?*[\]]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 31) || 'Event';
  let name = base;
  for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base.slice(0, 31 - String(n).length - 1)} ${n}`;
  used.add(name.toLowerCase());
  return name;
}

/**
 * Sports students who registered on their own on the Events page (not through a CL / ACL).
 *   "All sports individuals"   everyone, one row per sign-up
 *   one sheet per Sports event, even when it has no one yet
 */
export async function sendSportsSoloExcel(res, rows, sportsEvents) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Tremor';
  const used = new Set();
  // "Status" is the Yes / No column here, so the sign-up's own status (New, Confirmed ...) is named apart
  const cols = withMarks(COLUMNS.filter((c) => c.key !== 'category')
    .map((c) => (c.key === 'status' ? { ...c, header: 'Sign-up status' } : c)));
  sheet(wb, sheetName('All sports individuals', used), cols, rows.map(toRow), SOLO_LOOK);
  for (const e of sportsEvents) {
    sheet(wb, sheetName(e.name, used), cols, rows.filter((r) => r.event_slug === e.slug).map(toRow), SOLO_LOOK);
  }
  await send(res, wb, 'tremor-sports-individual');
}