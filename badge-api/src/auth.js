import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { rateLimit } from 'express-rate-limit';
import { randomBytes } from 'node:crypto';
import { db } from './db.js';
import { HttpError, forbidden, text } from './http.js';

// Zonder JWT_SECRET in .env maken we bij elke start een tijdelijke sleutel.
// Gevolg: na een herstart is iedereen uitgelogd. Prima tijdens ontwikkelen, niet in productie.
const secret = process.env.JWT_SECRET || randomBytes(32).toString('hex');
if (!process.env.JWT_SECRET) {
  console.warn('Let op: JWT_SECRET ontbreekt in .env, er wordt een tijdelijke sleutel gebruikt.');
}

const COOKIE = 'token';
const ONE_HOUR = 60 * 60 * 1000;

// De velden van een gebruiker die we naar de frontend sturen (nooit de wachtwoordhash).
const publicUser = db.prepare(`
  SELECT u.id, u.email, u.name, u.role, u.company_id AS companyId, c.name AS companyName,
         bo.id AS badgeOwnerId
  FROM users u
  LEFT JOIN companies c ON c.id = u.company_id
  LEFT JOIN badge_owners bo ON bo.user_id = u.id
  WHERE u.id = ?`);

const userByEmail = db.prepare('SELECT id, password_hash FROM users WHERE email = ?');

// Een hash om mee te vergelijken als het e-mailadres niet bestaat.
// Zo duurt een fout e-mailadres even lang als een fout wachtwoord, en kan niemand raden welke adressen bestaan.
const dummyHash = bcrypt.hashSync('dummy-password', 10);

function getToken(req) {
  // Eerst de cookie (Angular), daarna de header Authorization: Bearer ... (REST Client, Insomnia)
  if (typeof req.cookies?.[COOKIE] === 'string') return req.cookies[COOKIE];
  const [type, token] = (req.headers.authorization || '').split(' ');
  return type === 'Bearer' && token ? token : null;
}

// Middleware: laat enkel ingelogde gebruikers door en zet ze in req.user.
// We halen de gebruiker telkens uit de database. Zo telt een nieuwe rol of een verwijderd account meteen,
// ook al is het token nog geldig.
export function authenticate(req, res, next) {
  const token = getToken(req);
  if (!token) throw new HttpError(401, 'Je bent niet ingelogd');

  let payload;
  try {
    payload = jwt.verify(token, secret);
  } catch {
    throw new HttpError(401, 'Ongeldig of verlopen token, log opnieuw in');
  }

  const user = publicUser.get(payload.id);
  if (!user) throw new HttpError(401, 'Dit account bestaat niet meer');

  req.user = user;
  next();
}

// Middleware: enkel deze rollen mogen verder. Ingelogd maar een andere rol? Dan 403.
export function allow(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) throw forbidden();
    next();
  };
}

// Maximaal 10 mislukte loginpogingen per 15 minuten per IP-adres: tegen het raden van wachtwoorden.
// Geslaagde logins tellen niet mee, zo kan je gerust wisselen tussen accounts.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Te veel loginpogingen. Probeer het over 15 minuten opnieuw.' },
});

export const authRouter = Router();

// POST /login: het token komt in een httpOnly cookie, JavaScript in de browser kan het niet lezen.
authRouter.post('/login', loginLimiter, async (req, res) => {
  const email = text(req.body, 'email', { max: 254 }).toLowerCase();
  const password = text(req.body, 'password', { max: 72 });

  const row = userByEmail.get(email);
  const passwordIsCorrect = await bcrypt.compare(password, row ? row.password_hash : dummyHash);
  if (!row || !passwordIsCorrect) {
    throw new HttpError(401, 'E-mail of wachtwoord is fout');
  }

  const token = jwt.sign({ id: row.id }, secret, { expiresIn: '1h' });
  res.cookie(COOKIE, token, {
    httpOnly: true,                                  // niet leesbaar voor JavaScript (tegen XSS)
    sameSite: 'strict',                              // niet meegestuurd vanaf andere sites (tegen CSRF)
    secure: process.env.NODE_ENV === 'production',   // in productie enkel via HTTPS
    maxAge: ONE_HOUR,
  });
  res.json(publicUser.get(row.id));
});

// POST /logout: de cookie wissen. 204: gelukt, er valt niets terug te sturen.
authRouter.post('/logout', (req, res) => {
  res.clearCookie(COOKIE, { httpOnly: true, sameSite: 'strict' });
  res.status(204).end();
});

// GET /me: wie ben ik? Angular kent het token niet en vraagt het dus hier.
authRouter.get('/me', authenticate, (req, res) => {
  res.json(req.user);
});

export function hashPassword(plain) {
  return bcrypt.hashSync(plain, 10);
}
