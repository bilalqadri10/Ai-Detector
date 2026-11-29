import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { User } from '../models/index.js';
import { audit } from '../lib/audit.js';
import { ah, conflict, unauthorized } from '../lib/errors.js';

const registerBody = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(8, 'Password must be at least 8 characters').max(200),
  name: z.string().trim().max(80).optional(),
});
const loginBody = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(200) });
const refreshBody = z.object({ refreshToken: z.string().min(10) });

// Used to keep login timing similar for unknown emails.
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser', 12);

export function authRoutes({ config, tokens, auth }) {
  const r = Router();
  const issue = (user) => ({
    user: user.toPublic(),
    accessToken: tokens.sign(user, 'access'),
    refreshToken: tokens.sign(user, 'refresh'),
  });

  r.post(
    '/register',
    ah(async (req, res) => {
      const body = registerBody.parse(req.body);
      if (await User.exists({ email: body.email })) throw conflict('This email is already registered');
      const isFirst = (await User.estimatedDocumentCount()) === 0;
      const role = config.adminEmails.includes(body.email) || (config.firstUserAdmin && isFirst) ? 'admin' : 'user';
      const user = await User.create({ email: body.email, name: body.name, role, passwordHash: await bcrypt.hash(body.password, 12) });
      req.user = { id: user.id };
      audit(req, 'user.register', user.id, { role });
      res.status(201).json(issue(user));
    }),
  );

  r.post(
    '/login',
    ah(async (req, res) => {
      const body = loginBody.parse(req.body);
      const user = await User.findOne({ email: body.email });
      const ok = await bcrypt.compare(body.password, user?.passwordHash || DUMMY_HASH);
      if (!user || !ok) throw unauthorized('Invalid email or password', 'invalid_credentials');
      req.user = { id: user.id };
      audit(req, 'user.login', user.id);
      res.json(issue(user));
    }),
  );

  r.post(
    '/refresh',
    ah(async (req, res) => {
      const { refreshToken } = refreshBody.parse(req.body);
      const payload = tokens.verify(refreshToken, 'refresh');
      const user = await User.findById(payload.sub);
      if (!user) throw unauthorized('User no longer exists');
      res.json(issue(user));
    }),
  );

  r.get(
    '/me',
    auth,
    ah(async (req, res) => {
      const user = await User.findById(req.user.id);
      if (!user) throw unauthorized('User no longer exists');
      res.json({ user: user.toPublic() });
    }),
  );

  return r;
}
