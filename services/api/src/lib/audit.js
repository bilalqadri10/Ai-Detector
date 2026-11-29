import { Audit } from '../models/index.js';

/** Fire-and-forget audit trail entry. */
export function audit(req, action, target, meta) {
  Audit.create({ userId: req.user?.id, action, target: target ? String(target) : undefined, ip: req.ip, meta }).catch((err) =>
    req.log?.warn({ err }, 'audit write failed'),
  );
}
