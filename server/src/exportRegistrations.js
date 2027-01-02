// server/src/exportRegistrations.js  (college version, replaces the old file)
// One-click Excel download, built fresh from the database on every click.
//
//   "Summary"        each event: how many students registered
//   "Colleges"       each college: students and registrations; its name is a link to its students
//   "Students"       every student with the list of events they're in
//   "Registrations"  one row per student per event, with all details
//   "Team events"       registrations in team events, grouped by event, college and team
//   "Individual events" registrations in events for one person
//   one sheet per event category (Cultural, Sports, ...)
//   one sheet per event, named after it: its registrations, by college and team
//
// Highlights (see excelLook.js): each category has its own colour, in the cells and on the sheet tabs;
// red = phone, email, department or year missing; yellow = a student or college with no event yet.
//
// The team's file (marks: true) also has empty columns to fill in by hand on every registrations sheet:
// Status (a Yes / No list) and the replacement's name, number and CC. Colleges don't get these.
//
// Used by:
//   CP / PR HOD / Events HOD  -> every college (or one, with ?college_id=)
//   CL / ACL                  -> only their own college

import ExcelJS from 'exceljs';
import { many } from './db.js';
import { teamSize } from './teamSize.js';
import { finishLook, colours, GREEN, RED, YELLOW } from './excelLook.js';

const REG_COLUMNS = [
  { header: 'Sr No', key: 'sr', width: 7 },
  { header: 'College', key: 'college', width: 32 },
  { header: 'Event', key: 'event', width: 26 },
  { header: 'Category', key: 'category', width: 14 },
  { header: 'Team', key: 'team', width: 9 },
  { header: 'Event Date', key: 'eventDate', width: 13 },
  { header: 'Student Name', key: 'name', width: 26 },
  { header: 'Department', key: 'department', width: 15 },
  { header: 'Year', key: 'year', width: 8 },
  { header: 'Phone', key: 'phone', width: 15 },
  { header: 'Email', key: 'email', width: 28 },
  { header: 'Age', key: 'age', width: 6 },
  { header: 'Registered By', key: 'addedBy', width: 20 },
  { header: 'Registered On', key: 'registeredAt', width: 18 }
];

// Empty columns the team fills in, placed right after the student's name
const MARK_COLUMNS = [
  { header: 'Status', key: 'status', width: 10 },
  { header: 'Replacement Name', key: 'repName', width: 26 },
  { header: 'Replacement Number', key: 'repPhone', width: 18 },
  { header: 'Replacement CC', key: 'repCc', width: 14 }
];
const MARKED_COLUMNS = REG_COLUMNS.flatMap((c) => (c.key === 'name' ? [c, ...MARK_COLUMNS] : [c]));

const STUDENT_COLUMNS = [
  { header: 'Sr No', key: 'sr', width: 7 },
  { header: 'College', key: 'college', width: 32 },
  { header: 'Student Name', key: 'name', width: 26 },
  { header: 'Department', key: 'department', width: 15 },
  { header: 'Year', key: 'year', width: 8 },
  { header: 'Phone', key: 'phone', width: 15 },
  { header: 'Email', key: 'email', width: 28 },
  { header: 'Age', key: 'age', width: 6 },
  { header: 'No. of Events', key: 'eventCount', width: 13 },
  { header: 'Events', key: 'events', width: 60 }
];

const HEAD = { font: 'FF9FE9FF', fill: 'FF03070B' };

// ---------- data ----------

export function fetchRegistrationRows(collegeId = null) {
  return many(
    `SELECT e.id AS event_id, e.category, e.name AS event_name, e.event_date, e.facts_json, r.team, p.college_id, COALESCE(c.cc_code, c.temp_code) AS cc_code, c.name AS college_name,
            r.created_at AS registered_at,
            CASE WHEN c.cc_code IS NULL THEN c.name ELSE c.cc_code || ' – ' || c.name END AS college,
            p.full_name, p.department, p.year, p.phone, p.email, p.age,
            a.name AS added_by_name, a.role AS added_by_role
       FROM participant_registrations r
       JOIN participants p ON p.id = r.participant_id
       JOIN colleges     c ON c.id = p.college_id
       JOIN events       e ON e.id = r.event_id
       LEFT JOIN college_accounts a ON a.id = r.added_by
      WHERE ($1::int IS NULL OR p.college_id = $1::int)
      ORDER BY e.category NULLS LAST, e.name, c.name, p.college_id, r.team NULLS LAST, p.full_name`,
    [collegeId]
  );
}

export function fetchStudentRows(collegeId = null) {
  return many(
    `SELECT CASE WHEN c.cc_code IS NULL THEN c.name ELSE c.cc_code || ' – ' || c.name END AS college, p.full_name, p.department, p.year, p.phone, p.email, p.age,
            count(r.id)::int AS event_count,
            COALESCE(string_agg(e.name, ', ' ORDER BY e.name), '') AS events
       FROM participants p
       JOIN colleges c ON c.id = p.college_id
       LEFT JOIN participant_registrations r ON r.participant_id = p.id
       LEFT JOIN events e ON e.id = r.event_id
      WHERE ($1::int IS NULL OR p.college_id = $1::int)
      GROUP BY p.id, c.name, c.cc_code
      ORDER BY c.name, p.full_name`,
    [collegeId]
  );
}

// ---------- workbook ----------

function sheetName(raw, used) {
  let base = String(raw || 'Uncategorised').replace(/[[\]*?/\\:]/g, ' ').trim() || 'Uncategorised';
  base = base.slice(0, 31);
  let name = base;
  let n = 2;
  while (used.has(name.toLowerCase())) {
    const suffix = ` (${n++})`;
    name = base.slice(0, 31 - suffix.length) + suffix;
  }
  used.add(name.toLowerCase());
  return name;
}

function toDate(value) {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

// events.event_date is free text ("2026-12-10", "Day 1, 10 AM", ...). Real dates become
// Excel dates; anything else is written exactly as the Events HOD typed it.
function eventDateCell(value) {
  if (!value) return '';
  if (value instanceof Date) return value;
  const s = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return toDate(s) ?? s;
  return s;
}

const categoryOf = (r) => (r.category || '').trim() || 'Uncategorised';

// A college's name that jumps to its first row on the Students sheet. It looks the row up when clicked, so it
// still works after either sheet is sorted. (~ * ? mean something to MATCH, so they are escaped.)
function collegeLink(college) {
  const quoted = (v) => `"${v.replace(/"/g, '""')}"`;
  const row = `MATCH(${quoted(college.replace(/[~*?]/g, '~$&'))},Students!$B:$B,0)`;
  return { formula: `HYPERLINK("#Students!B"&${row},${quoted(college)})`, result: college };
}

// tint: colour of each category; marks: with the columns the team fills in
function addRegistrationSheet(wb, name, rows, { tint, marks }, tab) {
  const ws = wb.addWorksheet(name);
  ws.columns = marks ? MARKED_COLUMNS : REG_COLUMNS;
  rows.forEach((r, i) => {
    ws.addRow({
      sr: i + 1,
      college: r.college,
      event: r.event_name,
      category: categoryOf(r),
      team: r.team || '', // a number shown as "Team 2", so Team 10 sorts after Team 2
      eventDate: eventDateCell(r.event_date),
      name: r.full_name,
      department: r.department || '',
      year: r.year || '',
      phone: r.phone || '', // text, so a leading + or 0 is kept
      email: r.email || '',
      age: r.age ?? '',
      addedBy: r.added_by_name ? `${r.added_by_name} (${String(r.added_by_role).toUpperCase()})` : '',
      registeredAt: toDate(r.registered_at)
    });
  });
  ws.getColumn('team').numFmt = '"Team "0';
  ws.getColumn('team').alignment = { horizontal: 'left' };
  ws.getColumn('eventDate').numFmt = 'dd-mmm-yyyy';
  ws.getColumn('registeredAt').numFmt = 'dd-mmm-yyyy hh:mm';
  if (marks) {
    ws.getColumn('repPhone').numFmt = '@'; // text, so a leading + or 0 is kept
    if (rows.length) {
      const { letter } = ws.getColumn('status');
      ws.dataValidations.add(`${letter}2:${letter}${rows.length + 1}`, {
        type: 'list', allowBlank: true, formulae: ['"Yes,No"'],
        showErrorMessage: true, errorTitle: 'Status', error: 'Pick Yes or No from the list.'
      });
    }
  }
  finishLook(ws, {
    head: HEAD, tab, bold: ['name'], missing: ['phone', 'email', 'department', 'year'], groups: ['event', 'college', 'team'],
    values: { category: [...tint], ...(marks ? { status: [['Yes', GREEN], ['No', RED]] } : {}) }
  });
}

export function buildWorkbook(registrations, students, { marks = false } = {}) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Tremor S9 website';
  wb.created = new Date();
  const used = new Set();

  const byCategory = new Map();
  for (const r of registrations) {
    const cat = categoryOf(r);
    if (!byCategory.has(cat)) byCategory.set(cat, []);
    byCategory.get(cat).push(r);
  }

  const tint = colours(byCategory.keys());
  const look = { tint, marks };

  // Summary: per event
  const summary = wb.addWorksheet(sheetName('Summary', used));
  summary.columns = [
    { header: 'Category', key: 'category', width: 20 },
    { header: 'Event', key: 'event', width: 32 },
    { header: 'Students Registered', key: 'count', width: 20 },
    { header: 'Teams', key: 'teams', width: 10 }
  ];
  for (const [cat, list] of byCategory) {
    const perEvent = new Map();
    for (const r of list) {
      if (!perEvent.has(r.event_name)) perEvent.set(r.event_name, { count: 0, teams: new Set() });
      const e = perEvent.get(r.event_name);
      e.count += 1;
      if (r.team) e.teams.add(`${r.college_id}/${r.team}`);
    }
    for (const [event, e] of perEvent) summary.addRow({ category: cat, event, count: e.count, teams: e.teams.size || '' });
  }
  // an empty row keeps TOTAL at the bottom when the list is sorted
  const lastEvent = summary.rowCount;
  summary.addRow({});
  summary.addRow({ category: 'TOTAL', event: '', count: registrations.length }).font = { bold: true };
  finishLook(summary, { head: HEAD, last: lastEvent, bold: ['event'], values: { category: [...tint] } });

  // Colleges
  const perCollege = new Map();
  for (const s of students) {
    if (!perCollege.has(s.college)) perCollege.set(s.college, { students: 0, registered: 0, registrations: 0 });
    const c = perCollege.get(s.college);
    c.students += 1;
    if (s.event_count > 0) c.registered += 1;
    c.registrations += s.event_count;
  }
  const colleges = wb.addWorksheet(sheetName('Colleges', used));
  colleges.columns = [
    { header: 'College', key: 'college', width: 40 },
    { header: 'Students Added', key: 'students', width: 16 },
    { header: 'Students in Events', key: 'registered', width: 18 },
    { header: 'Total Registrations', key: 'registrations', width: 20 }
  ];
  [...perCollege.entries()]
    .sort((a, b) => b[1].registrations - a[1].registrations)
    .forEach(([college, c]) => colleges.addRow({ college: collegeLink(college), ...c }));
  finishLook(colleges, { head: HEAD, values: { registrations: [[0, YELLOW]] } });
  colleges.getColumn('college').eachCell((cell, row) => {
    if (row > 1) cell.font = { bold: true, underline: true, color: { argb: 'FF0563C1' } };
  });

  // Students
  const st = wb.addWorksheet(sheetName('Students', used));
  st.columns = STUDENT_COLUMNS;
  students.forEach((s, i) => {
    st.addRow({
      sr: i + 1,
      college: s.college,
      name: s.full_name,
      department: s.department || '',
      year: s.year || '',
      phone: s.phone || '',
      email: s.email || '',
      age: s.age ?? '',
      eventCount: s.event_count,
      events: s.events
    });
  });
  finishLook(st, { head: HEAD, bold: ['name'], missing: ['phone', 'email', 'department', 'year'], groups: ['college'], values: { eventCount: [[0, YELLOW]] } });

  addRegistrationSheet(wb, sheetName('Registrations', used), registrations, look);

  // Team events and individual events, each on its own sheet. An event is individual when its facts
  // say so ("Individual", "1 Participant"); with no size written, it is a team event if any of its
  // registrations has a team number.
  const hasTeam = new Set(registrations.filter((r) => r.team).map((r) => r.event_id));
  const solo = new Map();
  for (const r of registrations) {
    if (solo.has(r.event_id)) continue;
    let facts = [];
    try { facts = JSON.parse(r.facts_json || '[]'); } catch { /* not a list */ }
    const size = teamSize(Array.isArray(facts) ? facts : []);
    solo.set(r.event_id, size.solo || (size.min === null && !hasTeam.has(r.event_id)));
  }
  addRegistrationSheet(wb, sheetName('Team events', used), registrations.filter((r) => !solo.get(r.event_id)), look);
  addRegistrationSheet(wb, sheetName('Individual events', used), registrations.filter((r) => solo.get(r.event_id)), look);

  for (const [cat, list] of byCategory) addRegistrationSheet(wb, sheetName(cat, used), list, look, tint.get(cat));

  // One sheet per event that has registrations, named after the event, grouped by college and team
  const byEvent = new Map();
  for (const r of registrations) {
    if (!byEvent.has(r.event_id)) byEvent.set(r.event_id, []);
    byEvent.get(r.event_id).push(r);
  }
  for (const list of byEvent.values()) addRegistrationSheet(wb, sheetName(list[0].event_name, used), list, look, tint.get(categoryOf(list[0])));
  return wb;
}

/** Builds and streams the file. collegeId = null means every college; marks adds the team's columns to fill in. */
export async function sendRegistrationsExcel(res, { collegeId = null, label = 'registrations', marks = false } = {}) {
  const [registrations, students] = await Promise.all([
    fetchRegistrationRows(collegeId),
    fetchStudentRows(collegeId)
  ]);
  const wb = buildWorkbook(registrations, students, { marks });
  const today = new Date().toISOString().slice(0, 10);
  const safe = String(label).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'registrations';

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="tremor-${safe}-${today}.xlsx"`);
  res.setHeader('Cache-Control', 'no-store');
  await wb.xlsx.write(res);
  res.end();
}