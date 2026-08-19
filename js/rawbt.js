// ═══════════════════════════════════════════════════
//   QuickBite – Impresión directa vía RawBT
//   Envía el ticket directo a una impresora térmica
//   Bluetooth (clásica, ESC/POS) sin pasar por el
//   cuadro de diálogo de impresión del sistema y sin
//   generar ningún PDF.
//   Requiere tener instalada la app RawBT en el
//   dispositivo Android: https://rawbt.ru
// ═══════════════════════════════════════════════════
'use strict';

const RawBT = (() => {
  const METHOD_KEY = 'qb_print_method'; // 'rawbt' | 'browser' — preferencia POR DISPOSITIVO (no se sincroniza)
  const WIDTH = 32; // caracteres por línea en una térmica de 58mm con fuente normal (203dpi)

  const ESC = '\x1B';
  const GS = '\x1D';
  const INIT = ESC + '@';
  const ALIGN_CENTER = ESC + 'a' + '\x01';
  const ALIGN_LEFT = ESC + 'a' + '\x00';
  const BOLD_ON = ESC + 'E' + '\x01';
  const BOLD_OFF = ESC + 'E' + '\x00';

  // ── Preferencia de método de impresión (por este dispositivo/navegador) ──
  function getPrintMethod() {
    try { return localStorage.getItem(METHOD_KEY) || 'browser'; } catch { return 'browser'; }
  }
  function setPrintMethod(method) {
    try { localStorage.setItem(METHOD_KEY, method); } catch {}
  }
  function isRawBTEnabled() {
    return getPrintMethod() === 'rawbt';
  }

  // ── Codifica un string (con acentos/emojis) a base64 preservando UTF-8 ──
  function b64EncodeUtf8(str) {
    const bytes = new TextEncoder().encode(str);
    let binary = '';
    bytes.forEach(b => { binary += String.fromCharCode(b); });
    return btoa(binary);
  }

  // ── Envía texto (con o sin comandos ESC/POS) directo a RawBT ──
  function printText(text) {
    const payload = INIT + text + '\n\n\n'; // avance extra de papel para poder cortarlo/rasgarlo a mano
    const b64 = b64EncodeUtf8(payload);
    // Redirigir a este esquema abre RawBT directamente y envía la data a la impresora ya emparejada.
    window.location.href = 'rawbt:base64,' + b64;
  }

  // ── Helpers de formato tipo ticket (32 columnas) ──
  function center(text) { return ALIGN_CENTER + text + '\n' + ALIGN_LEFT; }
  function bold(text) { return BOLD_ON + text + BOLD_OFF; }
  function line(char = '-') { return char.repeat(WIDTH) + '\n'; }

  // Fila de dos columnas (ej: "2x Hamburguesa" ......... "$10.00")
  function row(left, right) {
    left = String(left);
    right = String(right);
    if (left.length + right.length + 1 >= WIDTH) {
      // Si no cabe en una línea, el texto de la izquierda pasa a su propia línea
      return left + '\n' + ' '.repeat(Math.max(0, WIDTH - right.length)) + right + '\n';
    }
    const spaces = WIDTH - left.length - right.length;
    return left + ' '.repeat(spaces) + right + '\n';
  }

  function wrapText(text, indent = 0) {
    // Envuelve texto largo (ej. notas) a WIDTH caracteres, con sangría opcional
    const usable = WIDTH - indent;
    const words = String(text).split(' ');
    const lines = [];
    let cur = '';
    words.forEach(w => {
      if ((cur + ' ' + w).trim().length > usable) {
        lines.push(cur.trim());
        cur = w;
      } else {
        cur = (cur + ' ' + w).trim();
      }
    });
    if (cur) lines.push(cur.trim());
    return lines.map(l => ' '.repeat(indent) + l).join('\n') + '\n';
  }

  return {
    getPrintMethod, setPrintMethod, isRawBTEnabled,
    printText, center, bold, line, row, wrapText,
    WIDTH,
  };
})();

window.RawBT = RawBT;
