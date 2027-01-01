// server/src/exportSignups.js
// Excel of every college that registered, taken straight from the database on each click.
//
//   "Colleges"  one row per college: CC code, college, CL and ACL name / phone / e-mail, when it registered
//   "Logins"    one row per CL / ACL login, in the order they registered
//
// Highlights: red = a detail is missing or the person never signed in; yellow = no students or registrations yet.
//
// Used by CP and PR HOD (Colleges tab -> "Download sign-ups").

import ExcelJS from 'exceljs';
import { many } from './db.js';
import { finishLook, YELLOW } from './excelLook.js';

const num = (code) => {
  const m = /^(?:CC|TC)-(\d+)$/i.exec(code || '');
  return m ? Number(m[1]) : Number.MAX_SAFE_INTEGER;
};

const HEAD = { font: 'FFFFFFFF', fill: 'FF0B3A5E' };

function sheet(wb, name, columns, rows, look) {
  const ws = wb.addWorksheet(name);
  ws.columns = columns;
  rows.forEach((r) => ws.addRow(r));
  finishLook(ws, { head: HEAD, ...look });
  return ws;
}

const when = (v) => (v ? new Date(v) : '');
const fmt = 'dd-mmm-yyyy hh:mm';

// kind: 'cc'   = only colleges that registered with a CC code (normal login)
//       'temp' = only colleges that have a temporary code (temporary login)
//       'all'  = every college
const KIND_WHERE = { cc: 'c.cc_code IS NOT NULL', temp: 'c.temp_code IS NOT NULL', all: 'TRUE' };

export async function buildSignupsWorkbook({ kind = 'all' } = {}) {
  const where = KIND_WHERE[kind] || KIND_WHERE.all;
  const colleges = await many(
    `SELECT c.id, c.cc_code, c.temp_code, c.name, c.city, c.created_at,
            cl.name AS cl_name, cl.phone AS cl_phone, cl.email AS cl_email, cl.last_login_at AS cl_last,
            acl.name AS acl_name, acl.phone AS acl_phone, acl.email AS acl_email, acl.last_login_at AS acl_last,
            (SELECT count(*)::int FROM participants p WHERE p.college_id = c.id) AS students,
            (SELECT count(*)::int FROM participant_registrations r JOIN participants p ON p.id = r.participant_id
              WHERE p.college_id = c.id) AS registrations
       FROM colleges c
       LEFT JOIN college_accounts cl  ON cl.college_id = c.id AND cl.role = 'cl'
       LEFT JOIN college_accounts acl ON acl.college_id = c.id AND acl.role = 'acl'
      WHERE ${where}`
  );
  const logins = await many(
    `SELECT a.id, a.role, a.name, a.phone, a.email, a.created_at, a.last_login_at, c.cc_code, c.temp_code, c.name AS college, c.city
       FROM college_accounts a JOIN colleges c ON c.id = a.college_id
      WHERE ${where}
      ORDER BY a.created_at, a.id`
  );
  // CC codes first, then the temporary codes (TC-01 ...): the two series are kept apart
  colleges.sort((a, b) => num(a.cc_code) - num(b.cc_code) || String(a.cc_code).localeCompare(String(b.cc_code))
    || num(a.temp_code) - num(b.temp_code) || String(a.temp_code).localeCompare(String(b.temp_code)));

  const wb = new ExcelJS.Workbook();
  wb.creator = 'Tremor';
  sheet(wb, 'Colleges', [
    { header: 'Sr No', key: 'sr', width: 7 },
    { header: 'CC Code', key: 'cc', width: 11 },
    { header: 'Temp Code', key: 'temp', width: 11 },
    { header: 'College', key: 'college', width: 38 },
    { header: 'City', key: 'city', width: 16 },
    { header: 'CL name', key: 'clName', width: 26 },
    { header: 'CL phone', key: 'clPhone', width: 16 },
    { header: 'CL email', key: 'cl', width: 34 },
    { header: 'CL last sign-in', key: 'clLast', width: 18, style: { numFmt: fmt } },
    { header: 'ACL name', key: 'aclName', width: 26 },
    { header: 'ACL phone', key: 'aclPhone', width: 16 },
    { header: 'ACL email', key: 'acl', width: 34 },
    { header: 'ACL last sign-in', key: 'aclLast', width: 18, style: { numFmt: fmt } },
    { header: 'Students', key: 'students', width: 10 },
    { header: 'Event registrations', key: 'registrations', width: 18 },
    { header: 'Registered', key: 'at', width: 18, style: { numFmt: fmt } }
  ], colleges.map((c, i) => ({
    sr: i + 1, cc: c.cc_code || '', temp: c.temp_code || '', college: c.name, city: c.city || '',
    clName: c.cl_name || '', clPhone: c.cl_phone || '', cl: c.cl_email || '', clLast: when(c.cl_last),
    aclName: c.acl_name || '', aclPhone: c.acl_phone || '', acl: c.acl_email || '', aclLast: when(c.acl_last),
    students: c.students, registrations: c.registrations,
    at: when(c.created_at)
  })), {
    bold: ['college'],
    missing: ['clName', 'clPhone', 'cl', 'clLast', 'aclName', 'aclPhone', 'acl', 'aclLast'],
    values: { students: [[0, YELLOW]], registrations: [[0, YELLOW]] }
  });

  sheet(wb, 'Logins', [
    { header: 'Sr No', key: 'sr', width: 7 },
    { header: 'CC Code', key: 'cc', width: 11 },
    { header: 'Temp Code', key: 'temp', width: 11 },
    { header: 'College', key: 'college', width: 38 },
    { header: 'City', key: 'city', width: 16 },
    { header: 'Role', key: 'role', width: 8 },
    { header: 'Name', key: 'name', width: 26 },
    { header: 'Phone', key: 'phone', width: 16 },
    { header: 'Email', key: 'email', width: 34 },
    { header: 'Registered', key: 'at', width: 18, style: { numFmt: fmt } },
    { header: 'Last sign-in', key: 'last', width: 18, style: { numFmt: fmt } }
  ], logins.map((a, i) => ({ sr: i + 1, cc: a.cc_code || '', temp: a.temp_code || '', college: a.college, city: a.city || '', role: a.role.toUpperCase(), name: a.name || '', phone: a.phone || '', email: a.email, at: when(a.created_at), last: when(a.last_login_at) })), {
    bold: ['name'], missing: ['name', 'phone', 'last']
  });
  return wb;
}

const FILE_NAME = { cc: 'cc-code-signups', temp: 'temporary-signups', all: 'signups' };

export async function sendSignupsExcel(res, { kind = 'all' } = {}) {
  const k = KIND_WHERE[kind] ? kind : 'all';
  const wb = await buildSignupsWorkbook({ kind: k });
  const today = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="tremor-${FILE_NAME[k]}-${today}.xlsx"`);
  res.setHeader('Cache-Control', 'no-store');
  await wb.xlsx.write(res);
  res.end();
}