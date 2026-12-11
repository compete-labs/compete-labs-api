import { inflateSync } from 'node:zlib';

const NEWLINE_OPERATORS = new Set(['Td', 'TD', 'T*', 'ET', 'BT']);

function decodePdfLiteral(raw: string): string {
  const body = raw.slice(1, -1);
  return body.replace(
    /\\(n|r|t|b|f|\(|\)|\\|[0-7]{1,3})/g,
    (_match, seq: string) => {
      switch (seq) {
        case 'n':
          return '\n';
        case 'r':
          return '\r';
        case 't':
          return '\t';
        case 'b':
          return '\b';
        case 'f':
          return '\f';
        case '(':
          return '(';
        case ')':
          return ')';
        case '\\':
          return '\\';
        default:
          return String.fromCharCode(parseInt(seq, 8));
      }
    },
  );
}

function decodeHexString(raw: string): string {
  const hex = raw.slice(1, -1).replace(/[^0-9A-Fa-f]/g, '');
  const even = hex.length % 2 === 0 ? hex : `${hex}0`;
  let out = '';
  for (let i = 0; i < even.length; i += 2) {
    const code = parseInt(even.slice(i, i + 2), 16);
    if (code >= 32 && code <= 126) out += String.fromCharCode(code);
  }
  return out;
}

function printableRatio(text: string): number {
  if (!text) return 0;
  let printable = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code === 9 || code === 10 || code === 13 || code >= 32) printable += 1;
  }
  return printable / text.length;
}

function decodeContentStream(content: string): string {
  // Lewati stream yang bukan content stream teks (mis. font/embedded binary).
  if (!/Tj|TJ|BT/.test(content)) return '';

  let result = '';
  const tokenRe =
    /\((?:\\.|[^\\()])*\)|<[0-9A-Fa-f\s]+>|(?<![A-Za-z])(Td|TD|T\*|ET|BT|Tj|TJ|')(?![A-Za-z])/g;

  let match: RegExpExecArray | null;
  while ((match = tokenRe.exec(content)) !== null) {
    const token = match[0];
    if (token.startsWith('(')) {
      result += decodePdfLiteral(token);
    } else if (token.startsWith('<')) {
      result += decodeHexString(token);
    } else if (NEWLINE_OPERATORS.has(token)) {
      result += '\n';
    } else if (token === 'Tj' || token === 'TJ' || token === "'") {
      result += ' ';
    }
  }

  // Buang karakter kontrol/binary hasil decode stream non-teks.
  // eslint-disable-next-line no-control-regex
  const cleaned = result.replace(
    /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g,
    '',
  );

  // Stream binary/font yang kebetulan mengandung token Tj/TJ menghasilkan teks
  // sampah; abaikan jika rasio karakter tidak terbaca terlalu tinggi.
  return printableRatio(cleaned) >= 0.85 ? cleaned : '';
}

function extractStreams(pdf: Buffer): Buffer[] {
  const streams: Buffer[] = [];
  const latin = pdf.toString('latin1');

  let cursor = 0;
  while (true) {
    const streamIndex = latin.indexOf('stream', cursor);
    if (streamIndex === -1) break;

    const dataStart = streamIndex + 'stream'.length;
    const endIndex = latin.indexOf('endstream', dataStart);
    if (endIndex === -1) break;

    const dictStart = latin.lastIndexOf('obj', streamIndex);
    const dictionary = latin.slice(dictStart === -1 ? 0 : dictStart, streamIndex);

    let start = dataStart;
    if (latin[start] === '\r') start += 1;
    if (latin[start] === '\n') start += 1;

    const raw = pdf.subarray(start, endIndex);
    if (/\/FlateDecode/.test(dictionary)) {
      try {
        streams.push(inflateSync(raw));
      } catch {
        // Stream non-deflate atau rusak: lewati.
      }
    } else if (/\/Filter/.test(dictionary) === false) {
      streams.push(Buffer.from(raw));
    }

    cursor = endIndex + 'endstream'.length;
  }

  return streams;
}

/** Batas teks dokumen agar prompt tidak melebihi context length model. */
export const MAX_DOCUMENT_CHARS = 60_000;

/**
 * Ekstraksi teks PDF sederhana tanpa dependency eksternal.
 * Hanya membaca content stream (FlateDecode) dan operator teks umum
 * (Tj, TJ, Td, TD, T-star, ET). Cukup untuk kebutuhan scoring berbasis teks.
 */
export function extractPdfText(buffer: Buffer): {
  text: string;
  pages: number;
} {
  const latin = buffer.toString('latin1');
  const pageMatches = latin.match(/\/Type\s*\/Page(?![a-zA-Z])/g);
  const pages = pageMatches ? pageMatches.length : 1;

  const chunks: string[] = [];
  let collected = 0;
  for (const stream of extractStreams(buffer)) {
    if (collected >= MAX_DOCUMENT_CHARS) break;
    const chunk = decodeContentStream(stream.toString('latin1'));
    if (!chunk) continue;
    chunks.push(chunk);
    collected += chunk.length;
  }

  let text = chunks
    .join('\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();

  if (text.length > MAX_DOCUMENT_CHARS) {
    text =
      text.slice(0, MAX_DOCUMENT_CHARS) +
      '\n\n[... dokumen dipotong karena melebihi batas panjang teks ...]';
  }

  return { text, pages };
}
