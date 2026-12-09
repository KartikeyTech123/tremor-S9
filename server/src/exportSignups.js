// server/src/exportSignups.js
// Excel of every college that registered, taken straight from the database on each click.
//
//   "Colleges"  one row per college: CC code, college, CL and ACL name / phone / e-mail, when it registered
//   "Logins"    one row per CL / ACL login, in the order they registered
//
// Used by CP and PR HOD (Colleges tab -> "Download sign-ups").

import ExcelJS from 'exceljs';
import { many } from './db.js';

const num = (code) => {
  const m = /^(?:CC|TC)-(\d+)$/i.exec(code || '');
  return m ? Number(m[1]) : Number.MAX_SAFE_INTEGER;
};

const HEAD = { bold: true, color: { argb: 'FFFFFFFF' } };
const FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B3A5E' } };

function sheet(wb, name, columns, rows) {
  const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = columns;
  ws.getRow(1).eachCell((c) => { c.font = HEAD; c.fill = FILL; c.alignment = { vertical: 'middle' }; });
  rows.forEach((r) => ws.addRow(r));
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
  return ws;
}

const when = (v) => (v ? new Date(v) : '');
const fmt = 'dd-mmm-yyyy hh:mm';

export async function buildSignupsWorkbook() {
  const colleges = await many(
    `SELECT c.id, c.cc_code, c.temp_code, c.name, c.city, c.created_at,
            cl.name AS cl_name, cl.phone AS cl_phone, cl.email AS cl_email,
            acl.name AS acl_name, acl.phone AS acl_phone, acl.email AS acl_email
       FROM colleges c
       LEFT JOIN college_accounts cl  ON cl.college_id = c.id AND cl.role = 'cl'
       LEFT JOIN college_accounts acl ON acl.college_id = c.id AND acl.role = 'acl'`
  );
  const logins = await many(
    `SELECT a.id, a.role, a.name, a.phone, a.email, a.created_at, a.last_login_at, c.cc_code, c.temp_code, c.name AS college
       FROM college_accounts a JOIN colleges c ON c.id = a.college_id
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
    { header: 'CL name', key: 'clName', width: 26 },
    { header: 'CL phone', key: 'clPhone', width: 16 },
    { header: 'CL email', key: 'cl', width: 34 },
    { header: 'ACL name', key: 'aclName', width: 26 },
    { header: 'ACL phone', key: 'aclPhone', width: 16 },
    { header: 'ACL email', key: 'acl', width: 34 },
    { header: 'Registered', key: 'at', width: 18, style: { numFmt: fmt } }
  ], colleges.map((c, i) => ({
    sr: i + 1, cc: c.cc_code || '', temp: c.temp_code || '', college: c.name,
    clName: c.cl_name || '', clPhone: c.cl_phone || '', cl: c.cl_email || '',
    aclName: c.acl_name || '', aclPhone: c.acl_phone || '', acl: c.acl_email || '',
    at: when(c.created_at)
  })));

  sheet(wb, 'Logins', [
    { header: 'Sr No', key: 'sr', width: 7 },
    { header: 'CC Code', key: 'cc', width: 11 },
    { header: 'Temp Code', key: 'temp', width: 11 },
    { header: 'College', key: 'college', width: 38 },
    { header: 'Role', key: 'role', width: 8 },
    { header: 'Name', key: 'name', width: 26 },
    { header: 'Phone', key: 'phone', width: 16 },
    { header: 'Email', key: 'email', width: 34 },
    { header: 'Registered', key: 'at', width: 18, style: { numFmt: fmt } },
    { header: 'Last sign-in', key: 'last', width: 18, style: { numFmt: fmt } }
  ], logins.map((a, i) => ({ sr: i + 1, cc: a.cc_code || '', temp: a.temp_code || '', college: a.college, role: a.role.toUpperCase(), name: a.name || '', phone: a.phone || '', email: a.email, at: when(a.created_at), last: when(a.last_login_at) })));
  return wb;
}

export async function sendSignupsExcel(res) {
  const wb = await buildSignupsWorkbook();
  const today = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="tremor-signups-${today}.xlsx"`);
  res.setHeader('Cache-Control', 'no-store');
  await wb.xlsx.write(res);
  res.end();
}