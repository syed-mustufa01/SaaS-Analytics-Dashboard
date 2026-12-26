import PDFDocument from 'pdfkit';
import type { Invoice } from '../models/index.js';
import type { Cell, Format, Report, Section } from '../services/report.service.js';
import { formatMoney } from './money.js';

const INK = '#171a33';
const MUTED = '#666b85';
const LINE = '#e2e4ee';
const INDIGO = '#4f46e5';
const NAVY = '#13163a';
const MARGIN = 48;
type Doc = PDFKit.PDFDocument;

/** The built-in PDF fonts cover Latin text only. Anything else prints as "?" rather than as wrong letters. */
const latin = (value: string) => value.normalize('NFC').replace(/[^\u0020-\u007E\u00A0-\u00FF\u2013\u2014\u2018-\u201D\u2022\u2026\u20AC]/g, '?');
const longDate = (day: string) => new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));
const month = (day: string) => new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));

function show(value: Cell | undefined, format: Format, currency: string): string {
  if (value === null || value === undefined) return '-';
  if (typeof value === 'string') return format === 'date' ? longDate(value) : format === 'month' ? month(value) : value;
  if (format === 'money') return formatMoney(value, currency);
  if (format === 'percent') return `${(value * 100).toFixed(1)}%`;
  return value.toLocaleString('en-US', { maximumFractionDigits: 1 });
}
const width = (doc: Doc) => doc.page.width - MARGIN * 2;
const bottom = (doc: Doc) => doc.page.height - MARGIN - 16;
const room = (doc: Doc, height: number) => void (doc.y + height > bottom(doc) && doc.addPage());

function collect(title: string, draw: (doc: Doc) => void): Promise<Buffer> {
  const doc = new PDFDocument({ size: 'A4', margin: MARGIN, bufferPages: true, info: { Title: title, Author: 'Tessaly' } });
  const chunks: Buffer[] = [];
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
  draw(doc);
  const pages = doc.bufferedPageRange().count;
  for (let i = 0; i < pages; i++) {
    doc.switchToPage(i);
    // Text below the bottom margin would otherwise start another page.
    doc.page.margins.bottom = 0;
    doc.font('Helvetica').fontSize(8).fillColor(MUTED);
    doc.text(latin(title), MARGIN, doc.page.height - 32, { width: width(doc) / 2, lineBreak: false });
    doc.text(`Page ${i + 1} of ${pages}`, MARGIN, doc.page.height - 32, { width: width(doc), align: 'right' });
  }
  doc.end();
  return done;
}

function banner(doc: Doc, title: string, detail: string) {
  doc.rect(0, 0, doc.page.width, 96).fill(NAVY);
  doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(19).text(latin(title), MARGIN, 30, { width: width(doc) - 90, height: 22, ellipsis: true });
  doc.font('Helvetica').fontSize(9.5).fillColor('#c5c8e6').text(latin(detail), MARGIN, 58, { width: width(doc) });
  doc.font('Helvetica-Bold').fontSize(12).fillColor('#ffffff').text('Tessaly', MARGIN, 34, { width: width(doc), align: 'right' });
  doc.x = MARGIN;
  doc.y = 120;
}

function figures(doc: Doc, r: Report) {
  const perRow = 4;
  const cell = width(doc) / perRow;
  for (let i = 0; i < r.figures.length; i += perRow) {
    const top = doc.y;
    r.figures.slice(i, i + perRow).forEach((f, n) => {
      const x = MARGIN + n * cell;
      doc.font('Helvetica').fontSize(8.5).fillColor(MUTED).text(f.label, x, top, { width: cell - 10, height: 11, ellipsis: true });
      doc.font('Helvetica-Bold').fontSize(13).fillColor(INK).text(show(f.value, f.format, r.currency), x, top + 13, { width: cell - 10, height: 16, ellipsis: true });
      if (f.change !== undefined) doc.font('Helvetica').fontSize(8.5).fillColor(MUTED).text(f.change === null ? 'no comparison' : `${f.change >= 0 ? '+' : ''}${(f.change * 100).toFixed(1)}% vs. before`, x, top + 31, { width: cell - 10 });
    });
    doc.x = MARGIN;
    doc.y = top + 54;
  }
}

/** A plain bar chart. Lines are drawn as bars too, which reads better in print at this size. */
function chart(doc: Doc, s: Section, currency: string) {
  if (!s.chart) return;
  const key = s.chart.y[0]!;
  const column = s.columns.find((c) => c.key === key);
  const x = s.columns.find((c) => c.key === s.chart!.x);
  const values = s.rows.map((r) => Math.max(0, Number(r[key] ?? 0)));
  const top = Math.max(...values, 0);
  if (!column || !x || !top || values.length < 2 || x.format === 'text') return;
  const height = 88;
  room(doc, height + 40);
  const y = doc.y + 12;
  const slot = width(doc) / values.length;
  const bar = Math.min(18, Math.max(1, slot - 2));
  doc.font('Helvetica').fontSize(8).fillColor(MUTED).text(`${column.label}, highest ${show(top, column.format, currency)}`, MARGIN, doc.y, { lineBreak: false });
  values.forEach((v, i) => void (v && doc.rect(MARGIN + i * slot + (slot - bar) / 2, y + height - (v / top) * (height - 6), bar, (v / top) * (height - 6)).fill(INDIGO)));
  doc.moveTo(MARGIN, y + height).lineTo(MARGIN + width(doc), y + height).lineWidth(0.7).strokeColor(LINE).stroke();
  doc.font('Helvetica').fontSize(8).fillColor(MUTED);
  doc.text(show(s.rows[0]![x.key], x.format, currency), MARGIN, y + height + 4, { lineBreak: false });
  doc.text(show(s.rows.at(-1)![x.key], x.format, currency), MARGIN, y + height + 4, { width: width(doc), align: 'right' });
  doc.x = MARGIN;
  doc.y = y + height + 22;
}

function table(doc: Doc, s: Section, currency: string) {
  const first = Math.max(100, width(doc) * (s.columns.length > 6 ? 0.16 : 0.3));
  const rest = (width(doc) - first) / Math.max(1, s.columns.length - 1);
  const size = s.columns.length > 6 ? 7.5 : 8.5;
  const line = (cells: string[], bold: boolean) => {
    const y = doc.y;
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(size).fillColor(bold ? MUTED : INK);
    cells.forEach((text, i) => {
      const right = s.columns[i]!.format !== 'text' && i > 0;
      doc.text(latin(text), i ? MARGIN + first + (i - 1) * rest : MARGIN, y + 5, { width: (i ? rest : first) - 6, height: 10, align: right ? 'right' : 'left', ellipsis: true, lineBreak: false });
    });
    doc.y = y + 18;
    doc.moveTo(MARGIN, doc.y).lineTo(MARGIN + width(doc), doc.y).lineWidth(0.5).strokeColor(LINE).stroke();
  };
  const head = () => line(s.columns.map((c) => c.label), true);
  room(doc, 60);
  head();
  for (const row of s.rows) {
    if (doc.y + 18 > bottom(doc)) {
      doc.addPage();
      head();
    }
    line(s.columns.map((c) => show(row[c.key], c.format, currency)), false);
  }
  doc.x = MARGIN;
}

export function reportToPdf(r: Report): Promise<Buffer> {
  return collect(`${r.title} report, ${r.organization}`, (doc) => {
    const period = `${longDate(r.range.from)} to ${longDate(r.range.to)}`;
    banner(doc, `${r.title} report`, [r.organization, period, ...r.filters].join('  |  '));
    figures(doc, r);
    for (const s of r.sections) {
      room(doc, 110);
      doc.moveDown(0.9).font('Helvetica-Bold').fontSize(12).fillColor(INK).text(s.title, MARGIN);
      if (s.note) doc.font('Helvetica').fontSize(8.5).fillColor(MUTED).text(s.note, { width: width(doc) });
      doc.moveDown(0.5);
      if (!s.rows.length) {
        doc.font('Helvetica').fontSize(9).fillColor(MUTED).text('Nothing was recorded in this period.');
        continue;
      }
      chart(doc, s, r.currency);
      table(doc, s, r.currency);
    }
  });
}

/** For invoices without a PDF from Stripe, such as the ones of the demo data. */
export function invoiceToPdf(invoice: Invoice, organization: string): Promise<Buffer> {
  const day = (at: Date) => longDate(at.toISOString().slice(0, 10));
  return collect(`Invoice ${invoice.number}`, (doc) => {
    banner(doc, `Invoice ${invoice.number}`, `Billed to ${organization}`);
    const rows: [string, string][] = [
      ['Issued', day(invoice.issuedAt)],
      ['Period', `${day(invoice.periodStart)} to ${day(invoice.periodEnd)}`],
      ['Status', invoice.status[0]!.toUpperCase() + invoice.status.slice(1)],
      ['Paid', invoice.paidAt ? day(invoice.paidAt) : '-'],
      [invoice.description, formatMoney(invoice.amountDue, invoice.currency)],
      ['Amount paid', formatMoney(invoice.amountPaid, invoice.currency)],
    ];
    for (const [label, value] of rows) {
      const y = doc.y;
      doc.font('Helvetica').fontSize(10).fillColor(MUTED).text(latin(label), MARGIN, y + 7, { width: width(doc) * 0.6, height: 12, ellipsis: true });
      doc.font('Helvetica-Bold').fillColor(INK).text(latin(value), MARGIN, y + 7, { width: width(doc), align: 'right' });
      doc.y = y + 28;
      doc.moveTo(MARGIN, doc.y).lineTo(MARGIN + width(doc), doc.y).lineWidth(0.5).strokeColor(LINE).stroke();
    }
    doc.moveDown(2).font('Helvetica').fontSize(9).fillColor(MUTED).text('This invoice comes from demonstration or sandbox data. It is not a request for payment.', MARGIN);
  });
}
