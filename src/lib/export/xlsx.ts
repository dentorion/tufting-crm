// Книга Excel из готовых таблиц. Её же открывают Google Таблицы и LibreOffice.
import { DAY_MS } from "../format";
import { zip } from "./zip";

/** date: «2026-12-24». time: местное время «2026-12-24T21:05:00». Они станут настоящими датами. */
export type ColumnType = "text" | "number" | "money" | "date" | "time";
export type Column = { title: string; type: ColumnType };
export type Cell = string | number | null;
export type Sheet = { name: string; columns: Column[]; rows: Cell[][] };

/** Номер стиля ячейки в STYLES. */
const STYLE: Record<ColumnType | "head", number> = { text: 0, number: 0, money: 1, date: 2, time: 3, head: 4 };
const XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n`;
const NS = "http://schemas.openxmlformats.org";
const STYLES = `${XML}<styleSheet xmlns="${NS}/spreadsheetml/2006/main">
<numFmts count="3"><numFmt numFmtId="164" formatCode="#,##0.00"/><numFmt numFmtId="165" formatCode="dd\\.mm\\.yyyy"/><numFmt numFmtId="166" formatCode="dd\\.mm\\.yyyy\\ hh:mm"/></numFmts>
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF1E4D8"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="5">${[0, 164, 165, 166]
  .map((id) => `<xf numFmtId="${id}" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>`)
  .join("")}<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
/** Управляющие знаки в XML запрещены: с ними Excel не откроет файл. */
const escape = (s: string) =>
  s.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, "").replace(/[&<>"]/g, (c) => ESCAPES[c]);

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
/** 0 → A, 26 → AA. */
export const columnName = (i: number): string =>
  (i >= LETTERS.length ? columnName(Math.floor(i / LETTERS.length) - 1) : "") + LETTERS[i % LETTERS.length];

/** Excel считает дни от 30 декабря 1899 года. */
const EXCEL_START = Date.UTC(1899, 11, 30);
const excelDay = (local: string) => (Date.parse(local.includes("T") ? `${local}Z` : local) - EXCEL_START) / DAY_MS;

/** Текст всегда остаётся текстом: «=1+1» в названии не станет формулой. */
const textCell = (ref: string, text: string, style: number) =>
  `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${escape(text)}</t></is></c>`;
function cellXml(ref: string, type: ColumnType, v: Cell): string {
  if (v === null) return "";
  if (type === "text") return textCell(ref, String(v), STYLE.text);
  return `<c r="${ref}" s="${STYLE[type]}"><v>${typeof v === "string" ? excelDay(v) : v}</v></c>`;
}

const MIN_WIDTH = 8;
const MAX_WIDTH = 60;
/** Стрелка фильтра в заголовке занимает место двух букв, ещё одна остаётся на поля. */
const HEAD_EXTRA = 3;
const DATE_WIDTH = { date: 10, time: 16 };
function width({ title, type }: Column, cells: Cell[]): number {
  const longest = cells.reduce<number>((n, v) => {
    if (type === "date" || type === "time") return DATE_WIDTH[type];
    const text = typeof v === "number" && type === "money" ? v.toFixed(2) + " " : String(v ?? "");
    return Math.max(n, text.length);
  }, 0);
  return Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, title.length + HEAD_EXTRA, longest + 2));
}

const area = ({ columns, rows }: Sheet) => `$A$1:$${columnName(columns.length - 1)}$${rows.length + 1}`;
function sheetXml(sheet: Sheet, isFirst: boolean): string {
  const { columns, rows } = sheet;
  const lines = [
    columns.map((c, i) => textCell(`${columnName(i)}1`, c.title, STYLE.head)).join(""),
    ...rows.map((row, r) => row.map((v, i) => cellXml(`${columnName(i)}${r + 2}`, columns[i].type, v)).join("")),
  ];
  const cols = columns.map(
    (c, i) =>
      `<col min="${i + 1}" max="${i + 1}" width="${width(
        c,
        rows.map((r) => r[i]),
      )}" customWidth="1"/>`,
  );
  return `${XML}<worksheet xmlns="${NS}/spreadsheetml/2006/main"><sheetViews><sheetView ${isFirst ? 'tabSelected="1" ' : ""}workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols.join("")}</cols><sheetData>${lines
    .map((cells, i) => `<row r="${i + 1}">${cells}</row>`)
    .join("")}</sheetData><autoFilter ref="${area(sheet).replaceAll("$", "")}"/></worksheet>`;
}

export function xlsx(sheets: Sheet[]): Uint8Array<ArrayBuffer> {
  const numbers = sheets.map((_, i) => i + 1),
    office = `${NS}/officeDocument/2006/relationships`,
    types = "application/vnd.openxmlformats-officedocument.spreadsheetml";
  const relations = (list: [id: string, type: string, target: string][]) =>
    `${XML}<Relationships xmlns="${NS}/package/2006/relationships">${list
      .map(([id, type, target]) => `<Relationship Id="${id}" Type="${office}/${type}" Target="${target}"/>`)
      .join("")}</Relationships>`;
  return zip({
    "[Content_Types].xml": `${XML}<Types xmlns="${NS}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${types}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${types}.styles+xml"/>${numbers
      .map((n) => `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="${types}.worksheet+xml"/>`)
      .join("")}</Types>`,
    "_rels/.rels": relations([["rId1", "officeDocument", "xl/workbook.xml"]]),
    "xl/workbook.xml": `${XML}<workbook xmlns="${NS}/spreadsheetml/2006/main" xmlns:r="${office}"><sheets>${sheets
      .map((s, i) => `<sheet name="${escape(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
      .join("")}</sheets><definedNames>${sheets
      .map(
        (s, i) =>
          `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${escape(s.name)}'!${area(s)}</definedName>`,
      )
      .join("")}</definedNames></workbook>`,
    "xl/_rels/workbook.xml.rels": relations([
      ...numbers.map((n): [string, string, string] => [`rId${n}`, "worksheet", `worksheets/sheet${n}.xml`]),
      ["rIdStyles", "styles", "styles.xml"],
    ]),
    "xl/styles.xml": STYLES,
    ...Object.fromEntries(sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s, !i)])),
  });
}
