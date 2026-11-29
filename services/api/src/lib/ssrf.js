import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import ipaddr from 'ipaddr.js';
import { AppError, badRequest, tooLarge } from './errors.js';

/** True only for globally routable unicast addresses. */
export function isPublicAddress(ip) {
  try {
    let addr = ipaddr.parse(ip);
    if (addr.kind() === 'ipv6' && addr.isIPv4MappedAddress()) addr = addr.toIPv4Address();
    return addr.range() === 'unicast';
  } catch {
    return false;
  }
}

/**
 * DNS lookup that refuses private / loopback / link-local targets. Used as the
 * socket's `lookup`, so the address that is checked is the address that is
 * connected to (no DNS-rebinding window).
 */
function guardedLookup(hostname, options, callback) {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err);
    const blocked = addresses.find((a) => !isPublicAddress(a.address));
    if (blocked) {
      const e = new Error(`Blocked non-public address ${blocked.address}`);
      e.code = 'EBLOCKED';
      return callback(e);
    }
    if (options.all) return callback(null, addresses);
    return callback(null, addresses[0].address, addresses[0].family);
  });
}

function parseHttpUrl(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw badRequest('Invalid URL');
  }
  if (!['http:', 'https:'].includes(url.protocol)) throw badRequest('Only http(s) URLs are allowed');
  if (url.username || url.password) throw badRequest('URLs with credentials are not allowed');
  // Node does not call `lookup` for IP-literal hosts, so check those here.
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (ipaddr.isValid(host) && !isPublicAddress(host)) throw badRequest('URL resolves to a private or reserved address');
  return url;
}

function requestOnce(url, timeoutMs) {
  return new Promise((resolve, reject) => {
    const mod = url.protocol === 'https:' ? https : http;
    const req = mod.get(
      url,
      {
        lookup: guardedLookup,
        timeout: timeoutMs,
        headers: { 'user-agent': 'AIContentDetector/0.1 (+media verification)', accept: 'image/*,text/plain;q=0.9,*/*;q=0.1' },
      },
      resolve,
    );
    req.on('timeout', () => req.destroy(new Error('timed out')));
    req.on('error', (e) =>
      reject(e.code === 'EBLOCKED' ? badRequest('URL resolves to a private or reserved address') : badRequest(`Could not fetch URL: ${e.message}`)),
    );
  });
}

/** Fetches a public URL with redirect re-validation, size cap and timeout. */
export async function safeFetch(rawUrl, { maxBytes, timeoutMs = 15000, maxRedirects = 3 } = {}) {
  let url = parseHttpUrl(rawUrl);
  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const res = await requestOnce(url, timeoutMs);
    if ([301, 302, 303, 307, 308].includes(res.statusCode)) {
      res.resume();
      if (!res.headers.location) throw badRequest('Redirect without location');
      url = parseHttpUrl(new URL(res.headers.location, url).toString());
      continue;
    }
    if (res.statusCode !== 200) {
      res.resume();
      throw new AppError(422, 'fetch_failed', `Remote server responded with HTTP ${res.statusCode}`);
    }
    if (Number(res.headers['content-length'] || 0) > maxBytes) {
      res.destroy();
      throw tooLarge('Remote file is too large');
    }
    const chunks = [];
    let total = 0;
    for await (const chunk of res) {
      total += chunk.length;
      if (total > maxBytes) {
        res.destroy();
        throw tooLarge('Remote file is too large');
      }
      chunks.push(chunk);
    }
    return { buffer: Buffer.concat(chunks), contentType: String(res.headers['content-type'] || ''), finalUrl: url.toString() };
  }
  throw badRequest('Too many redirects');
}
