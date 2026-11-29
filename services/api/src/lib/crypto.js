import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import jwt from 'jsonwebtoken';
import { unauthorized } from './errors.js';

export const sha256 = (data) => crypto.createHash('sha256').update(data).digest('hex');

export function newApiKey() {
  const key = `adk_${crypto.randomBytes(24).toString('base64url')}`;
  return { key, prefix: key.slice(0, 10), hash: sha256(key) };
}

/** RS256 key pair from env, or generated once and persisted to keyDir (dev). */
export function loadJwtKeys(cfg, log) {
  if (cfg.privateKey && cfg.publicKey) return { privateKey: cfg.privateKey, publicKey: cfg.publicKey };
  const privPath = path.join(cfg.keyDir, 'jwt_private.pem');
  const pubPath = path.join(cfg.keyDir, 'jwt_public.pem');
  if (fs.existsSync(privPath) && fs.existsSync(pubPath)) {
    return { privateKey: fs.readFileSync(privPath, 'utf8'), publicKey: fs.readFileSync(pubPath, 'utf8') };
  }
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  fs.mkdirSync(cfg.keyDir, { recursive: true });
  fs.writeFileSync(privPath, privateKey, { mode: 0o600 });
  fs.writeFileSync(pubPath, publicKey);
  log?.warn({ keyDir: cfg.keyDir }, 'generated a new RS256 key pair for JWTs');
  return { privateKey, publicKey };
}

export function createTokenService(keys, cfg) {
  return {
    sign(user, type = 'access') {
      return jwt.sign({ sub: String(user.id), role: user.role, tier: user.tier, typ: type }, keys.privateKey, {
        algorithm: 'RS256',
        expiresIn: type === 'access' ? cfg.accessTtl : cfg.refreshTtl,
        issuer: cfg.issuer,
      });
    },
    verify(token, type = 'access') {
      let payload;
      try {
        payload = jwt.verify(token, keys.publicKey, { algorithms: ['RS256'], issuer: cfg.issuer });
      } catch (err) {
        if (err.name === 'TokenExpiredError') throw unauthorized('Token expired', 'token_expired');
        throw unauthorized('Invalid token');
      }
      if (payload.typ !== type) throw unauthorized('Wrong token type');
      return payload;
    },
  };
}

/** Short-lived HMAC-signed URLs for stored media (usable from <img src>). */
export function createSigner(secret, ttlSec = 3600) {
  const mac = (key, exp) => crypto.createHmac('sha256', secret).update(`${key}:${exp}`).digest('base64url');
  return {
    url(key) {
      const exp = Math.floor(Date.now() / 1000) + ttlSec;
      return `/v1/files/${key}?exp=${exp}&sig=${mac(key, exp)}`;
    },
    verify(key, exp, sig) {
      const e = Number(exp);
      if (!Number.isFinite(e) || e < Date.now() / 1000 || typeof sig !== 'string') return false;
      const expected = Buffer.from(mac(key, e));
      const given = Buffer.from(sig);
      return expected.length === given.length && crypto.timingSafeEqual(expected, given);
    },
  };
}
