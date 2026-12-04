import { GState, jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import { APP_NAME } from '../config.js';
import { invoicePdfFileName, invoicePdfModel } from './invoicePdfModel.js';
import { loadImageAsPng } from './loadImage.js';

/**
 * The branded invoice PDF (P-09, F-39; F-40 shares the same Blob).
 *
 * This module pulls in jsPDF, so load it only with a dynamic import() when the user asks for a PDF:
 *   const { createInvoicePdf } = await import('../pdf/invoicePdf.js');
 *   const { blob, fileName, logoIncluded } = await createInvoicePdf(invoice);
 * `invoice` is the Invoice exactly as GET /invoices/{invoiceId} returns it (the details screen's data).
 *
 * Layout (frontend plan, P-09): A4 portrait, 15 mm margins, Helvetica. A 4 mm brand-colour band on every page; the
 * logo top-left (fit in 40 x 20 mm) and the agency details on the right; "INVOICE" in the brand colour with the bill
 * to block and the invoice number, dates and billing month; the line table (brand-colour header row) and the
 * "Other items"; right-aligned totals; notes; a "Pay to" box with the bank details; on every page the footer note and
 * "Page 1 of 2"; a diagonal DRAFT / CANCELLED watermark at 15 % opacity on drafts and cancelled invoices.
 */

const PAGE_W = 210;
const PAGE_H = 297;
const M = 15; // page margin (mm)
const CONTENT_W = PAGE_W - 2 * M;
const BAND_H = 4;
const LOGO_BOX = { w: 40, h: 20 };
const PT = 25.4 / 72; // 1 pt in mm

const INK = [15, 23, 42];
const MUTED = [100, 116, 139];
const LINE = [226, 232, 240];
const ZEBRA = [248, 250, 252];
const WHITE = [255, 255, 255];
const WATERMARK_COLOR = { DRAFT: [100, 116, 139], CANCELLED: [220, 38, 38] };

function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** White text on a dark brand colour, ink on a light one (relative luminance). */
function textOn([r, g, b]) {
    const lin = (c) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    const luminance = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    return luminance > 0.45 ? INK : WHITE;
}

/** Height of one text line in mm for a font size in pt. */
const lineH = (size) => size * PT * 1.25;

function setFont(doc, size, style = 'normal', color = INK) {
    doc.setFont('helvetica', style);
    doc.setFontSize(size);
    doc.setTextColor(...color);
}

/** Wraps each line to `width` mm with the current font. */
function wrap(doc, lines, width) {
    return lines.flatMap((l) => doc.splitTextToSize(l, width));
}

/** Logo pixels -> mm inside the 40 x 20 mm box, keeping the aspect ratio. */
function fitLogo(logo) {
    const ratio = logo.width / logo.height;
    let w = LOGO_BOX.w;
    let h = w / ratio;
    if (h > LOGO_BOX.h) {
        h = LOGO_BOX.h;
        w = h * ratio;
    }
    return { w, h };
}

function drawTop(doc, model, logo, brand) {
    const top = BAND_H + 8;
    let leftBottom = top;
    if (logo) {
        try {
            const { w, h } = fitLogo(logo);
            doc.addImage(logo.dataUrl, 'PNG', M, top, w, h, undefined, 'FAST');
            leftBottom = top + h;
        } catch {
            // A logo jsPDF cannot read: leave it out, as when it was never loaded.
        }
    }

    // Agency details on the right. Without a logo the agency name takes the brand colour.
    const right = PAGE_W - M;
    const width = logo ? CONTENT_W - LOGO_BOX.w - 10 : CONTENT_W;
    let y = top + 4;
    if (model.agency.name) {
        setFont(doc, 12, 'bold', logo ? INK : brand);
        const name = doc.splitTextToSize(model.agency.name, width);
        doc.text(name, right, y, { align: 'right' });
        y += name.length * lineH(12);
    }
    setFont(doc, 8.5, 'normal', MUTED);
    const lines = wrap(doc, model.agency.lines, width);
    if (lines.length) {
        doc.text(lines, right, y, { align: 'right' });
        y += lines.length * lineH(8.5);
    }
    return Math.max(leftBottom, y - lineH(8.5) + 2);
}

function drawHeading(doc, model, startY, brand) {
    let y = startY + 10;
    setFont(doc, 24, 'bold', brand);
    doc.text('INVOICE', M, y);

    // Invoice number, dates and billing month on the right.
    const labelX = PAGE_W - M - 80;
    const right = PAGE_W - M;
    let metaY = y - 6;
    for (const row of model.meta) {
        setFont(doc, 9, 'normal', MUTED);
        doc.text(row.label, labelX, metaY);
        setFont(doc, 9, row.label === 'Invoice number' ? 'bold' : 'normal', INK);
        doc.text(doc.splitTextToSize(row.value, 45)[0] || '', right, metaY, { align: 'right' });
        metaY += lineH(9) + 0.8;
    }

    // Bill to on the left, under the title.
    y += 9;
    setFont(doc, 8, 'bold', brand);
    doc.text('BILL TO', M, y);
    y += lineH(8) + 0.5;
    const width = labelX - M - 8;
    setFont(doc, 10, 'bold', INK);
    const name = doc.splitTextToSize(model.billTo.name, width);
    doc.text(name, M, y);
    y += name.length * lineH(10);
    setFont(doc, 9, 'normal', INK);
    const lines = wrap(doc, model.billTo.lines, width);
    if (lines.length) {
        doc.text(lines, M, y);
        y += lines.length * lineH(9);
    }
    return Math.max(y, metaY) + 4;
}

/** A right-aligned head cell for the number columns. */
const rightHead = (content) => ({ content, styles: { halign: 'right' } });

function tableOptions(brand, bottom) {
    return {
        theme: 'plain',
        margin: { left: M, right: M, top: M + BAND_H, bottom },
        styles: { font: 'helvetica', fontSize: 9, textColor: INK, cellPadding: { top: 2, right: 2.5, bottom: 2, left: 2.5 }, overflow: 'linebreak', valign: 'top' },
        headStyles: { fillColor: brand, textColor: textOn(brand), fontStyle: 'bold' },
        alternateRowStyles: { fillColor: ZEBRA },
        showHead: 'everyPage',
    };
}

function drawLines(doc, model, startY, brand, bottom) {
    let y = startY;
    if (model.lines.length) {
        autoTable(doc, {
            ...tableOptions(brand, bottom),
            startY: y,
            head: [['Employee', 'Role', rightHead('Billable days'), rightHead('Rate'), rightHead('Amount')]],
            body: model.lines.map((l) => [l.employee, l.role, l.billableDays, l.rate, l.amount]),
            columnStyles: {
                0: { cellWidth: 'auto' },
                1: { cellWidth: 'auto' },
                2: { halign: 'right', cellWidth: 22 },
                3: { halign: 'right', cellWidth: 36 },
                4: { halign: 'right', cellWidth: 32, fontStyle: 'bold' },
            },
        });
        y = doc.lastAutoTable.finalY + 6;
    }
    if (model.manualLines.length) {
        y = ensureSpace(doc, y, 20, bottom);
        setFont(doc, 10, 'bold', INK);
        doc.text('Other items', M, y + 3);
        autoTable(doc, {
            ...tableOptions(brand, bottom),
            startY: y + 5,
            head: [['Description', rightHead('Quantity'), rightHead('Unit amount'), rightHead('Amount')]],
            body: model.manualLines.map((l) => [l.description, l.quantity, l.unitAmount, l.amount]),
            columnStyles: {
                0: { cellWidth: 'auto' },
                1: { halign: 'right', cellWidth: 22 },
                2: { halign: 'right', cellWidth: 36 },
                3: { halign: 'right', cellWidth: 32, fontStyle: 'bold' },
            },
        });
        y = doc.lastAutoTable.finalY + 6;
    }
    if (!model.lines.length && !model.manualLines.length) {
        setFont(doc, 9, 'normal', MUTED);
        doc.text('No lines on this invoice.', M, y + 4);
        y += 10;
    }
    return y;
}

/** Starts a new page when `height` mm does not fit above the footer. Returns the y to draw at. */
function ensureSpace(doc, y, height, bottom) {
    if (y + height <= PAGE_H - bottom) return y;
    doc.addPage();
    return M + BAND_H + 4;
}

function drawTotals(doc, model, startY, brand, bottom) {
    const rowH = lineH(9.5) + 1;
    let y = ensureSpace(doc, startY, model.totals.length * rowH + 14, bottom) + 2;
    const left = PAGE_W - M - 85;
    const right = PAGE_W - M;
    for (const row of model.totals) {
        setFont(doc, 9.5, 'normal', MUTED);
        doc.text(row.label, left, y);
        setFont(doc, 9.5, 'normal', INK);
        doc.text(row.value, right, y, { align: 'right' });
        y += rowH;
    }
    doc.setDrawColor(...brand);
    doc.setLineWidth(0.6);
    doc.line(left, y - 2.5, right, y - 2.5);
    y += 3;
    setFont(doc, 12, 'bold', INK);
    doc.text(model.total.label, left, y);
    setFont(doc, 12, 'bold', brand);
    doc.text(model.total.value, right, y, { align: 'right' });
    return y + 8;
}

function drawNotes(doc, model, startY, bottom) {
    if (!model.notes) return startY;
    setFont(doc, 9, 'normal', INK);
    const lines = doc.splitTextToSize(model.notes, CONTENT_W);
    let y = ensureSpace(doc, startY, Math.min(lines.length, 6) * lineH(9) + 8, bottom);
    setFont(doc, 10, 'bold', INK);
    doc.text('Notes', M, y);
    y += lineH(10);
    setFont(doc, 9, 'normal', INK);
    for (const line of lines) {
        y = ensureSpace(doc, y, lineH(9), bottom);
        doc.text(line, M, y);
        y += lineH(9);
    }
    return y + 4;
}

function drawPayTo(doc, model, startY, brand, bottom) {
    if (!model.bank.length) return startY;
    const rowH = lineH(9) + 1;
    const height = 9 + model.bank.length * rowH + 2;
    const y = ensureSpace(doc, startY, height, bottom);
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.3);
    doc.roundedRect(M, y, CONTENT_W, height, 1.5, 1.5, 'S');
    doc.setFillColor(...brand);
    doc.rect(M, y, 1.5, height, 'F');
    setFont(doc, 8, 'bold', brand);
    doc.text('PAY TO', M + 6, y + 6);
    let rowY = y + 6 + rowH + 0.5;
    for (const row of model.bank) {
        setFont(doc, 9, 'normal', MUTED);
        doc.text(row.label, M + 6, rowY);
        setFont(doc, 9, 'normal', INK);
        doc.text(doc.splitTextToSize(row.value, CONTENT_W - 50)[0] || '', M + 42, rowY);
        rowY += rowH;
    }
    return y + height + 6;
}

/** The footer note lines (wrapped) and the space they need at the bottom of every page. */
function footerLayout(doc, model) {
    setFont(doc, 8, 'normal', MUTED);
    const lines = model.footerNote ? doc.splitTextToSize(model.footerNote, CONTENT_W - 30).slice(0, 6) : [];
    const height = 6 + Math.max(1, lines.length) * lineH(8);
    return { lines, bottom: M + height + 4 };
}

function drawWatermark(doc, text) {
    const angle = (Math.atan2(PAGE_H, PAGE_W) * 180) / Math.PI; // along the page diagonal (~55 degrees)
    const rad = (angle * Math.PI) / 180;
    const diagonal = Math.hypot(PAGE_W, PAGE_H);
    doc.setFont('helvetica', 'bold');
    const unit = doc.getStringUnitWidth(text) * PT; // width in mm at 1 pt
    const size = Math.min(130, (diagonal * 0.65) / unit);
    const width = unit * size;
    const capHeight = 0.72 * size * PT;
    // Centre the rotated text on the page: baseline direction d, "up" direction u (y grows downwards).
    const d = [Math.cos(rad), -Math.sin(rad)];
    const u = [-Math.sin(rad), -Math.cos(rad)];
    const x = PAGE_W / 2 - (width / 2) * d[0] - (capHeight / 2) * u[0];
    const y = PAGE_H / 2 - (width / 2) * d[1] - (capHeight / 2) * u[1];
    doc.saveGraphicsState();
    doc.setGState(new GState({ opacity: 0.15 }));
    doc.setFontSize(size);
    doc.setTextColor(...(WATERMARK_COLOR[text] || MUTED));
    doc.text(text, x, y, { angle });
    doc.restoreGraphicsState();
}

function drawPageFrame(doc, model, brand, footer) {
    const pages = doc.getNumberOfPages();
    for (let i = 1; i <= pages; i += 1) {
        doc.setPage(i);
        doc.setFillColor(...brand);
        doc.rect(0, 0, PAGE_W, BAND_H, 'F');

        const top = PAGE_H - footer.bottom + 4;
        doc.setDrawColor(...LINE);
        doc.setLineWidth(0.3);
        doc.line(M, top, PAGE_W - M, top);
        setFont(doc, 8, 'normal', MUTED);
        if (footer.lines.length) doc.text(footer.lines, M, top + 5);
        doc.text(`Page ${i} of ${pages}`, PAGE_W - M, top + 5, { align: 'right' });

        if (model.watermark) drawWatermark(doc, model.watermark);
    }
}

/**
 * Builds the PDF. `logo` is { dataUrl, width, height } from loadImageAsPng(), or null for no logo.
 * Returns { blob, fileName }. Throws only on an unexpected jsPDF failure.
 */
export function buildInvoicePdf(invoice, { logo = null } = {}) {
    const model = invoicePdfModel(invoice);
    const brand = hexToRgb(model.brandColor);
    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
    doc.setProperties({ title: model.title, subject: `Invoice ${model.title}`, creator: APP_NAME });
    doc.setLineHeightFactor(1.25);

    const footer = footerLayout(doc, model);
    let y = drawTop(doc, model, logo, brand);
    y = drawHeading(doc, model, y, brand);
    y = drawLines(doc, model, y, brand, footer.bottom);
    y = drawTotals(doc, model, y, brand, footer.bottom);
    y = drawNotes(doc, model, y, footer.bottom);
    drawPayTo(doc, model, y, brand, footer.bottom);
    drawPageFrame(doc, model, brand, footer);

    return { blob: doc.output('blob'), fileName: model.fileName };
}

/**
 * Loads the logo (from the network or the service worker's image cache; null when it cannot be loaded) and builds
 * the PDF. Returns { blob, fileName, logoIncluded }.
 */
export async function createInvoicePdf(invoice) {
    const logoUrl = invoice && invoice.agency ? invoice.agency.logoUrl : null;
    const logo = logoUrl ? await loadImageAsPng(logoUrl) : null;
    const { blob, fileName } = buildInvoicePdf(invoice, { logo });
    return { blob, fileName, logoIncluded: Boolean(logo) };
}

export { invoicePdfFileName };
