import { fileTypeFromBuffer } from 'file-type';
import { unsupported } from './errors.js';

export const IMAGE_MIME = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/bmp']);
export const VIDEO_MIME = new Set(['video/mp4', 'video/webm', 'video/quicktime']);

function decodeUtf8Strict(buffer) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return null;
  }
}

/**
 * Server-side MIME validation from magic bytes (never trusts the client's
 * Content-Type). Plain text has no magic bytes, so it is only accepted when
 * explicitly allowed and the bytes are valid UTF-8.
 */
export async function sniff(buffer, { allowText = false } = {}) {
  const ft = await fileTypeFromBuffer(buffer);
  if (ft) {
    if (IMAGE_MIME.has(ft.mime)) return { modality: 'image', mime: ft.mime, ext: ft.ext };
    if (VIDEO_MIME.has(ft.mime)) return { modality: 'video', mime: ft.mime, ext: ft.ext };
    throw unsupported(`Unsupported file type: ${ft.mime}`);
  }
  if (allowText) {
    const text = decodeUtf8Strict(buffer);
    // reject binary-looking content (NUL bytes) even if it decodes
    if (text !== null && !text.includes('\u0000')) return { modality: 'text', mime: 'text/plain', text };
  }
  throw unsupported('Unsupported or unrecognised file type. Allowed: PNG, JPEG, WebP, GIF, BMP images and .txt files.');
}

export const isTextFilename = (name = '') => /\.(txt|md)$/i.test(name);
