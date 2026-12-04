/**
 * Stand-in for jsPDF's optional dependencies (html2canvas, dompurify, canvg), aliased in vite.config.js.
 * jsPDF imports them lazily only for doc.html() and SVG images, which the invoice PDF never uses. Without the alias
 * Vite would emit ~380 kB of chunks that the service worker precaches for nothing.
 */
export default {};
