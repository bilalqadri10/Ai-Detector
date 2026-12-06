/**
 * Text extraction from uploaded documents (PDF, DOCX, ODT, RTF).
 *
 * A document is not a fourth modality: once the prose is out it is scored by
 * the ordinary text pipeline. This module's only job is to turn bytes into a
 * string, and to refuse clearly when it cannot — a scanned PDF holds no text
 * layer, and silently sending an empty string to the detector would produce a
 * confident verdict about nothing.
 */
import JSZip from 'jszip';
import mammoth from 'mammoth';
import { badRequest, unsupported } from './errors.js';

export const PDF_MIME = 'application/pdf';
export const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const ODT_MIME = 'application/vnd.oasis.opendocument.text';
export const DOC_MIME = 'application/msword';
export const RTF_MIME = 'application/rtf';
/** What magic-byte sniffing calls a pre-2007 Office file: it cannot tell .doc from .xls. */
export const CFB_MIME = 'application/x-cfb';

export const DOCUMENT_MIME = new Set([PDF_MIME, DOCX_MIME, ODT_MIME, RTF_MIME]);

/** Documents we recognise but cannot read, each with the reason and the fix. */
const LEGACY_OFFICE =
  'Pre-2007 Office files (.doc) are not supported. Open the file and save it as .docx or PDF, then upload it again.';
export const UNREADABLE_MIME = new Map([
  [DOC_MIME, LEGACY_OFFICE],
  [CFB_MIME, LEGACY_OFFICE],
]);

/** Enough prose to be worth scoring at all. */
export const MIN_CHARS = 40;

/**
 * Collapse the ragged whitespace that PDF and DOCX extraction leaves behind.
 *
 * PDFs hard-wrap every line at the column where it was typeset, so a sentence
 * arrives broken across several lines. Left in, those breaks split one sentence
 * into several for the sentence-level detector and change its verdict, so the
 * wraps are undone: a line is joined to the next when it does not end a
 * sentence and the next does not begin one. Blank lines are kept, because they
 * are the only real paragraph signal the format gives us.
 */
export function tidy(raw) {
  const text = String(raw ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/­/g, '')          // soft hyphens, invisible but tokenised
    .replace(/[ \t ]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return text
    .split('\n\n')
    .map((para) => unwrap(para))
    .join('\n\n')
    .trim();
}

/** Undo typesetting line breaks inside one paragraph. */
function unwrap(para) {
  const lines = para.split('\n');
  const out = [];
  for (const line of lines) {
    const prev = out[out.length - 1];
    if (prev === undefined) { out.push(line); continue; }
    // a hyphen at a line end is a split word: rejoin it without the hyphen
    if (/[a-zÀ-ɏ]-$/.test(prev) && /^[a-zÀ-ɏ]/.test(line)) {
      out[out.length - 1] = prev.slice(0, -1) + line;
      continue;
    }
    const prevEndsSentence = /[.!?:;"')\]]$/.test(prev);
    const nextStartsSentence = /^["'(\[•–—-]|^\d+[.)]\s|^[A-ZÀ-Þ]/.test(line);
    if (!prevEndsSentence && !nextStartsSentence && prev !== '') {
      out[out.length - 1] = `${prev} ${line}`;
    } else {
      out.push(line);
    }
  }
  return out.join('\n');
}

/**
 * PDF text, page by page, via pdfjs. Loaded lazily: it is a heavy dependency
 * and most submissions are not PDFs.
 */
async function fromPdf(buffer, { maxPages }) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = pdfjs.getDocument({
    data: new Uint8Array(buffer),
    // an uploaded PDF is untrusted input: do not let it fetch fonts or run script
    isEvalSupported: false,
    disableFontFace: true,
    useSystemFonts: false,
  });
  const doc = await task.promise;

  try {
    const pages = Math.min(doc.numPages, maxPages);
    const out = [];
    for (let i = 1; i <= pages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      // pdfjs gives positioned runs, not lines; `hasEOL` is the only line hint
      let line = '';
      const lines = [];
      for (const item of content.items) {
        if (typeof item.str !== 'string') continue;
        line += item.str;
        if (item.hasEOL) { lines.push(line); line = ''; }
      }
      if (line) lines.push(line);
      out.push(lines.join('\n'));
      page.cleanup();
    }
    return { text: out.join('\n\n'), pages, totalPages: doc.numPages };
  } finally {
    await task.destroy();
  }
}

/** DOCX via mammoth, which walks the document body in reading order. */
async function fromDocx(buffer) {
  const { value } = await mammoth.extractRawText({ buffer });
  return { text: value };
}

/** ODT: content.xml with the tags stripped. No extra dependency needed. */
async function fromOdt(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const entry = zip.file('content.xml');
  if (!entry) throw badRequest('This ODT file has no content.xml and cannot be read.');
  const xml = await entry.async('string');
  const text = xml
    .replace(/<text:(p|h)\b[^>]*>/g, '\n')
    .replace(/<text:tab\/>/g, '\t')
    .replace(/<text:line-break\/>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
  return { text };
}

/** RTF: strip control words and groups. Crude, but RTF is rare and plain. */
async function fromRtf(buffer) {
  const src = buffer.toString('latin1');
  const text = src
    .replace(/\\'([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\par[d]?\b/g, '\n')
    .replace(/\\tab\b/g, '\t')
    .replace(/\{\\\*[^{}]*\}/g, '')
    .replace(/\\[a-z]+-?\d*\s?/gi, '')
    .replace(/[{}]/g, '');
  return { text };
}

const READERS = new Map([
  [PDF_MIME, fromPdf],
  [DOCX_MIME, fromDocx],
  [ODT_MIME, fromOdt],
  [RTF_MIME, fromRtf],
]);

export const isDocumentMime = (mime) => DOCUMENT_MIME.has(mime);

/**
 * Extract prose from a document buffer.
 *
 * Returns `{ text, pages?, totalPages?, truncated }`. Throws a 400 when the
 * file holds no extractable text, rather than passing an empty string on to
 * the detector.
 */
export async function extractText(buffer, mime, { maxPages = 50, maxChars = 200_000 } = {}) {
  const reader = READERS.get(mime);
  if (!reader) throw unsupported(`Cannot extract text from ${mime}`);

  let result;
  try {
    result = await reader(buffer, { maxPages });
  } catch (err) {
    if (err?.status) throw err;
    if (/password|encrypt/i.test(err?.message || '')) {
      throw badRequest('This document is password-protected. Remove the password and upload it again.');
    }
    throw badRequest(`Could not read this document: ${err?.message || 'unknown error'}`);
  }

  const text = tidy(result.text);
  if (text.length < MIN_CHARS) {
    throw badRequest(
      mime === PDF_MIME
        ? 'No text could be extracted. This PDF is probably a scan or images of pages; ' +
          'the detector needs a text layer, so run OCR on it first.'
        : 'No readable text could be extracted from this document.');
  }

  const truncated = text.length > maxChars;
  return {
    text: truncated ? text.slice(0, maxChars) : text,
    pages: result.pages,
    totalPages: result.totalPages,
    truncated: truncated || (result.totalPages != null && result.pages < result.totalPages),
  };
}
