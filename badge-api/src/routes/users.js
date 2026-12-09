// Accounts beheren.
// De superadmin beheert alle accounts. De NOC beheert enkel clients.
// Accounts van badgeowners maak je aan via /badge-owners, niet hier.
import { Router } from 'express';
import { db } from '../db.js';
import { authenticate, allow, hashPassword } from '../auth.js';
import { badRequest, emailAddress, forbidden, id, notFound, oneOf, password, text } from '../http.js';

export const usersRouter = Router();

const STAFF_ROLES = ['superadmin', 'noc', 'security', 'client'];

const userSelect = `
  SELECT u.id, u.email, u.name, u.role, u.company_id AS companyId, c.name AS companyName, u.created_at AS createdAt
  FROM users u LEFT JOIN companies c ON c.id = u.company_id`;
const userById = db.prepare(userSelect + ' WHERE u.id = ?');

// Welke rollen mag deze gebruiker beheren?
function manageableRoles(user) {
  return user.role === 'superadmin' ? STAFF_ROLES : ['client'];
}

// Zoek een account dat de gebruiker mag beheren, anders 404.
// 404 en geen 403: zo verklappen we niet dat een account bestaat.
function findManageable(req) {
  const target = userById.get(id(req.params.id));
  if (!target || !manageableRoles(req.user).includes(target.role)) throw notFound('Gebruiker niet gevonden');
  return target;
}

function readCompany(body, role) {
  if (role !== 'client') return null;   // enkel een client hoort bij een company
  const companyId = id(body?.companyId, 'companyId');
  if (!db.prepare('SELECT 1 FROM companies WHERE id = ?').get(companyId)) throw badRequest('Deze company bestaat niet');
  return companyId;
}

usersRouter.get('/users', authenticate, allow('superadmin', 'noc'), (req, res) => {
  const roles = manageableRoles(req.user);
  const role = req.query.role && roles.includes(req.query.role) ? req.query.role : null;
  const rows = db.prepare(userSelect + `
    WHERE u.role IN (${roles.map(() => '?').join(', ')})
      AND (? IS NULL OR u.role = ?)
    ORDER BY u.role, u.name`).all(...roles, role, role);
  res.json(rows);
});

usersRouter.post('/users', authenticate, allow('superadmin', 'noc'), (req, res) => {
  const role = oneOf(req.body, 'role', manageableRoles(req.user));
  const email = emailAddress(req.body);
  const name = text(req.body, 'name', { max: 100 });
  const plainPassword = password(req.body);
  const companyId = readCompany(req.body, role);

  const result = db.prepare('INSERT INTO users (email, password_hash, name, role, company_id) VALUES (?, ?, ?, ?, ?)')
    .run(email, hashPassword(plainPassword), name, role, companyId);
  res.status(201).json(userById.get(result.lastInsertRowid));
});

// PUT: het hele account vervangen. Het wachtwoord is optioneel: leeg = niet wijzigen.
usersRouter.put('/users/:id', authenticate, allow('superadmin', 'noc'), (req, res) => {
  const target = findManageable(req);
  const role = oneOf(req.body, 'role', manageableRoles(req.user));
  const email = emailAddress(req.body);
  const name = text(req.body, 'name', { max: 100 });
  const companyId = readCompany(req.body, role);

  if (target.id === req.user.id && role !== req.user.role) {
    throw badRequest('Je kan je eigen rol niet wijzigen');
  }

  db.prepare('UPDATE users SET email = ?, name = ?, role = ?, company_id = ? WHERE id = ?')
    .run(email, name, role, companyId, target.id);
  if (req.body?.password) {
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(password(req.body)), target.id);
  }
  res.json(userById.get(target.id));
});

usersRouter.delete('/users/:id', authenticate, allow('superadmin', 'noc'), (req, res) => {
  const target = findManageable(req);
  if (target.id === req.user.id) throw forbidden('Je kan je eigen account niet verwijderen');
  db.prepare('DELETE FROM users WHERE id = ?').run(target.id);
  res.status(204).end();
});
