/**
 * Text for the PDF's built-in Helvetica font.
 *
 * Helvetica in jsPDF covers Latin-1 only (U+0020-U+007E and U+00A0-U+00FF). Any other character would print as
 * garbage, so every free-text value goes through pdfText() first:
 *   1. Common symbols get a readable Latin-1 form: "₹" -> "INR ", "﷼" -> "SAR ", "€" -> "EUR ", curly quotes ->
 *      straight quotes, dashes -> "-", "…" -> "...", unusual spaces -> a normal space.
 *   2. Accented letters outside Latin-1 keep their base letter ("ő" -> "o", "ş" -> "s", "ź" -> "z").
 *   3. Anything still outside Latin-1 (Arabic, Devanagari, Chinese, emoji, "Ł", ...) becomes "?", one per character.
 * Amounts never need this: formatMoney prints ISO codes ("INR 6,500.00"), which are plain ASCII.
 */

const SYMBOLS = [
    [/₹/g, 'INR '],
    [/﷼/g, 'SAR '],
    [/€/g, 'EUR '],
    [/[‘’‚‛′]/g, "'"],
    [/[“”„‟″]/g, '"'],
    [/[‐‑‒–—―−]/g, '-'],
    [/…/g, '...'],
    [/[•∙]/g, '·'],
    [/™/g, 'TM'],
    [/[ -   　]/g, ' '],
    [/[​-‍⁠﻿]/g, ''], // zero-width characters
];

const COMBINING_MARKS = /[̀-ͯ]/g;
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g;

const printable = (code) => code === 0x0a || (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff);

function latin1Char(ch) {
    if (printable(ch.codePointAt(0))) return ch;
    const base = ch.normalize('NFKD').replace(COMBINING_MARKS, '');
    if (base && [...base].every((c) => printable(c.codePointAt(0)))) return base;
    return '?';
}

/** Any value -> a string Helvetica can print. null / undefined -> "". Keeps line breaks ("\n"). */
export function pdfText(value) {
    if (value === null || value === undefined) return '';
    let s = String(value).replace(/\r\n?/g, '\n').replace(/\t/g, ' ');
    for (const [re, to] of SYMBOLS) s = s.replace(re, to);
    // NFC first, so "e" + a combining accent becomes the single Latin-1 "é" where one exists.
    s = s.replace(CONTROL, '').normalize('NFC');
    let out = '';
    for (const ch of s) out += latin1Char(ch);
    return out;
}
