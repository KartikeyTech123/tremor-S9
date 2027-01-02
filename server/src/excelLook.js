// server/src/excelLook.js
// The look shared by every Excel download: a header that stays in view with filter / sort buttons, and
// highlights. The highlights are rules in the sheet, not painted cells, so they stay right after sorting.

const solid = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb }, bgColor: { argb } });

export const RED = { fill: 'FFFFC7CE', font: 'FF9C0006' };
const DARK_GREEN = { fill: 'FF2E9E5B', font: 'FFFFFFFF' };
const DARK_RED = { fill: 'FFC62828', font: 'FFFFFFFF' };
export const YELLOW = { fill: 'FFFFEB9C', font: 'FF7F6000' };
export const GREEN = { fill: 'FFC6EFCE', font: 'FF006100' };
export const GREY = { fill: 'FFD9D9D9', font: 'FF595959' };

const PALETTE = ['FFD9C8F5', 'FFBFE3C6', 'FFFFD8A8', 'FFB8DCF5', 'FFF7C6DC', 'FFE6DFA0', 'FFC5E8E6', 'FFD8D8E8'];

// Empty columns the team fills in by hand: Status (green, a Yes / No list) and the replacement (red).
// They go right after the student's name:  withMarks(columns), then addMarks(ws) once the rows are in,
// and MARK_LOOK in the values / columns of finishLook.
const MARK_COLUMNS = [
  { header: 'Status', key: 'mark', width: 10 },
  { header: 'Replacement Name', key: 'repName', width: 26 },
  { header: 'Replacement Number', key: 'repPhone', width: 18 },
  { header: 'Replacement CC', key: 'repCc', width: 14 }
];
export const withMarks = (cols) => cols.flatMap((c) => (c.key === 'name' ? [c, ...MARK_COLUMNS] : [c]));
export const MARK_LOOK = {
  values: { mark: [['Yes', DARK_GREEN], ['No', DARK_RED]] },
  columns: { mark: GREEN, repName: RED, repPhone: RED, repCc: RED }
};
export function addMarks(ws) {
  ws.getColumn('repPhone').numFmt = '@'; // text, so a leading + or 0 is kept
  if (ws.rowCount < 2) return;
  const { letter } = ws.getColumn('mark');
  ws.dataValidations.add(`${letter}2:${letter}${ws.rowCount}`, {
    type: 'list', allowBlank: true, formulae: ['"Yes,No"'],
    showErrorMessage: true, errorTitle: 'Status', error: 'Pick Yes or No from the list.'
  });
}

/** Gives each name its own colour: colours(['Sports', 'Cultural']) -> Map { 'Sports' => 'FF...', ... } */
export const colours = (names) => new Map([...new Set(names)].map((n, i) => [n, PALETTE[i % PALETTE.length]]));

const quote = (v) => (typeof v === 'number' ? v : `"${String(v).replace(/"/g, '""')}"`);

/**
 * Call it last, when the rows are in. Columns are named by their key.
 *   head     { font, fill }: the header's colours
 *   last     the last row to sort and highlight (leave out a TOTAL row below); default: the last row
 *   bold     columns in bold
 *   missing  columns where an empty cell turns red
 *   values   { column: [[value, colour], ...] }: cells with that value get the colour (RED, GREEN, ...)
 *   columns  { column: colour }: the whole column gets the colour, except where a value above has its own
 *   groups   columns; a line is drawn where one of them differs from the row above
 *   tab      colour of the sheet's tab
 */
export function finishLook(ws, { head, last = ws.rowCount, bold = [], missing = [], values = {}, columns = {}, groups = [], tab }) {
  const count = ws.columns.length;
  const letter = (key) => ws.getColumn(key).letter;
  const header = ws.getRow(1);
  header.height = 24;
  for (let i = 1; i <= count; i += 1) {
    const cell = header.getCell(i);
    cell.font = { bold: true, color: { argb: head.font } };
    cell.fill = solid(head.fill);
    cell.alignment = { vertical: 'middle' };
  }
  // room for the sort button beside the heading
  ws.columns.forEach((c) => { c.width = Math.max(c.width || 9, String(c.header).length + 5); });
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  if (tab) ws.properties.tabColor = { argb: tab };
  if (last < 2) return;

  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: last, column: count } };
  bold.forEach((key) => { for (let r = 2; r <= last; r += 1) ws.getCell(`${letter(key)}${r}`).font = { bold: true }; });

  let priority = 0;
  const rule = (ref, formula, style) => ws.addConditionalFormatting({
    ref, rules: [{ type: 'expression', formulae: [formula], priority: (priority += 1), style }]
  });
  const column = (key) => `${letter(key)}2:${letter(key)}${last}`;
  const all = `A2:${ws.getColumn(count).letter}${last}`;

  for (const [key, list] of Object.entries(values)) {
    for (const [value, colour] of list) {
      const { fill, font } = typeof colour === 'string' ? { fill: colour } : colour;
      // an empty cell counts as 0 in Excel, hence the second check
      rule(column(key), `AND(${letter(key)}2=${quote(value)},${letter(key)}2<>"")`, { fill: solid(fill), ...(font ? { font: { color: { argb: font } } } : {}) });
    }
  }
  for (const key of missing) rule(column(key), `LEN(${letter(key)}2)=0`, { fill: solid(RED.fill) });
  for (const [key, colour] of Object.entries(columns)) rule(column(key), 'TRUE', { fill: solid(colour.fill) });
  if (groups.length) {
    const differs = groups.map((key) => `$${letter(key)}2<>$${letter(key)}1`).join(',');
    rule(all, `OR(${differs})`, { border: { top: { style: 'thin', color: { argb: 'FF5B7C93' } } } });
  }
  rule(all, 'MOD(ROW(),2)=1', { fill: solid('FFEAF8FF') });
}
