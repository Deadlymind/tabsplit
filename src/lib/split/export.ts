import { locale, rtl, t } from "../../i18n";
import { displayGroup } from "./presentation";
import { strToU8, zipSync } from "fflate";
import { categoryOf } from "./categories";
import { computeBalances, computeEntry } from "./compute";
import { currencyDecimals, toMajor } from "./money";
import { settle } from "./settle";
import { sortEntries } from "./stats";
import type { Entry, Group } from "./types";

export type Cell = string | number;
export type Sheet = { name: string; rows: Cell[][] };

const KIND_LABEL: Record<Entry["kind"], string> = { expense: "Expense", income: "Income / refund", transfer: "Transfer" };
const SPLIT_LABEL: Record<Entry["split"]["type"], string> = {
  equal: "Equally",
  exact: "Exact amounts",
  percent: "Percentages",
  shares: "Shares",
  itemized: "Itemised",
};

/**
 * One row per entry, oldest first. Money columns are plain numbers in major units.
 * The "paid" and "share" columns are in the group currency and are signed so that for
 * every row, and for every member's column pair, paid − share is the effect on the balance.
 */
export function entryRows(raw: Group): Cell[][] {
  const group = displayGroup(raw);
  const gd = currencyDecimals(group.currency);
  const names = new Map(group.members.map((m) => [m.id, m.name]));
  const header: Cell[] = [
    t("Date"),
    t("Type"),
    t("Description"),
    t("Category"),
    t("Amount"),
    t("Currency"),
    t("Rate to {currency}", { currency: group.currency }),
    t("Amount ({currency})", { currency: group.currency }),
    t("Paid by"),
    t("Split"),
    ...group.members.flatMap((m) => [t("{name} paid", { name: m.name }), t("{name} share", { name: m.name })]),
    t("Note"),
  ];
  const rows: Cell[][] = [header];
  for (const e of sortEntries(group.entries).reverse()) {
    const r = computeEntry(e, group);
    const sign = e.kind === "income" ? -1 : 1;
    rows.push([
      e.date,
      t(KIND_LABEL[e.kind]),
      e.description,
      e.kind === "transfer" ? "" : t(categoryOf(e.category).label),
      toMajor(e.amount, currencyDecimals(e.currency)),
      e.currency,
      e.currency === group.currency ? 1 : e.rate,
      toMajor(sign * r.totalGroup, gd),
      Object.keys(r.paid)
        .map((id) => names.get(id) ?? "?")
        .join(", "),
      e.kind === "transfer" ? t("To {names}", { names: Object.keys(r.shares).map((id) => names.get(id) ?? "?").join(", ") }) : t(SPLIT_LABEL[e.split.type]),
      ...group.members.flatMap((m) => [toMajor(sign * (r.paidGroup[m.id] ?? 0), gd), toMajor(sign * (r.sharesGroup[m.id] ?? 0), gd)]),
      e.note ?? "",
    ]);
  }
  return rows;
}

export function balanceRows(group: Group): Cell[][] {
  const gd = currencyDecimals(group.currency);
  const balances = computeBalances(group);
  return [
    [t("Member"), t("Balance ({currency})", { currency: group.currency }), t("Status")],
    ...group.members.map((m): Cell[] => {
      const v = balances[m.id] ?? 0;
      return [m.name, toMajor(v, gd), t(v > 0 ? "is owed" : v < 0 ? "owes" : "settled")];
    }),
  ];
}

export function settlementRows(group: Group): Cell[][] {
  const gd = currencyDecimals(group.currency);
  const names = new Map(group.members.map((m) => [m.id, m.name]));
  const transfers = settle(computeBalances(group), group.members.map((m) => m.id));
  return [
    [t("From"), t("To"), t("Amount ({currency})", { currency: group.currency })],
    ...transfers.map((t): Cell[] => [names.get(t.from) ?? "?", names.get(t.to) ?? "?", toMajor(t.amount, gd)]),
  ];
}

export function groupSheets(group: Group): Sheet[] {
  return [
    { name: t("Entries"), rows: entryRows(group) },
    { name: t("Balances"), rows: balanceRows(group) },
    { name: t("Settle up"), rows: settlementRows(group) },
  ];
}

/** Text that a spreadsheet would run as a formula is prefixed with an apostrophe. */
function safeText(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

/** RFC 4180 CSV with CRLF line ends. `bom` adds the marker Excel needs to read UTF-8. */
export function toCsv(rows: Cell[][], bom = true): string {
  const cell = (c: Cell) => {
    const s = typeof c === "number" ? String(c) : safeText(c);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return (bom ? "\uFEFF" : "") + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

const xml = (s: string) =>
  s
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function columnName(index: number): string {
  let name = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
}

function sheetXml(rows: Cell[][]): string {
  const widths: number[] = [];
  const body = rows
    .map((row, r) => {
      const cells = row
        .map((c, i) => {
          const ref = `${columnName(i)}${r + 1}`;
          const style = r === 0 ? ' s="1"' : "";
          widths[i] = Math.min(50, Math.max(widths[i] ?? 8, String(c).length + 2));
          if (typeof c === "number") return Number.isFinite(c) ? `<c r="${ref}"${style}><v>${c}</v></c>` : "";
          if (c === "") return "";
          return `<c r="${ref}"${style} t="inlineStr"><is><t xml:space="preserve">${xml(c)}</t></is></c>`;
        })
        .join("");
      return `<row r="${r + 1}">${cells}</row>`;
    })
    .join("");
  const cols = widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("");
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<sheetViews><sheetView workbookViewId="0"${rtl() ? ' rightToLeft="1"' : ""}><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    (cols ? `<cols>${cols}</cols>` : "") +
    `<sheetData>${body}</sheetData></worksheet>`
  );
}

/** Sheet names may not be longer than 31 characters or contain \ / ? * [ ] : */
function sheetName(name: string, index: number): string {
  return name.replace(/[\\/?*[\]:]/g, " ").trim().slice(0, 31) || `Sheet${index + 1}`;
}

/** A small, dependency-light .xlsx writer: inline strings, numbers, a bold frozen header row. */
export function toXlsx(sheets: Sheet[]): Uint8Array {
  const ns = "http://schemas.openxmlformats.org";
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="${ns}/package/2006/content-types">` +
        `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
        `<Default Extension="xml" ContentType="application/xml"/>` +
        `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
        `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
        sheets
          .map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
          .join("") +
        `</Types>`,
    ),
    "_rels/.rels": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${ns}/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="${ns}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ),
    "xl/workbook.xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="${ns}/spreadsheetml/2006/main" xmlns:r="${ns}/officeDocument/2006/relationships"><sheets>` +
        sheets.map((s, i) => `<sheet name="${xml(sheetName(s.name, i))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("") +
        `</sheets></workbook>`,
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${ns}/package/2006/relationships">` +
        sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${ns}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("") +
        `<Relationship Id="rId${sheets.length + 1}" Type="${ns}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    ),
    "xl/styles.xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="${ns}/spreadsheetml/2006/main">` +
        `<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>` +
        `<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>` +
        `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
        `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
        `<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>` +
        `</styleSheet>`,
    ),
  };
  sheets.forEach((s, i) => (files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(sheetXml(s.rows))));
  return zipSync(files, { level: 6 });
}

/** File-system friendly version of a group name. */
export function fileStem(name: string): string {
  if (locale() !== "en") {
    const words = name.normalize("NFC").replace(/[^\p{L}\p{M}\p{N}_-]+/gu, "-").replace(/^-+|-+$/g, "");
    return [...words].slice(0, 40).join("") || t("Group");
  }
  const stem = name
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .toLowerCase()
    .slice(0, 40);
  return stem || "group";
}
