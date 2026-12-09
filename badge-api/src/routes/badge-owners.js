// Badgeowners: de mensen met een toegangsbadge.
//
// | Rol        | Mag                                                         |
// |------------|-------------------------------------------------------------|
// | superadmin | alles                                                       |
// | noc        | alles, voor elke company                                    |
// | security   | enkel lezen (gegevens en status)                            |
// | client     | alles, maar enkel voor badgeowners van zijn eigen company   |
// | badgeowner | enkel zijn eigen gegevens lezen en aanpassen (/me/badge)    |
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { randomInt } from 'node:crypto';
import { db, transaction, todayInBelgium, STATUS_SQL } from '../db.js';
import { authenticate, allow, hashPassword } from '../auth.js';
import { HttpError, badRequest, date, emailAddress, id, notFound, oneOf, paging, password, text } from '../http.js';

export const badgeOwnersRouter = Router();

const READERS = ['superadmin', 'noc', 'security', 'client'];
const MANAGERS = ['superadmin', 'noc', 'client'];
const STATUSES = ['active', 'blocked', 'expired', 'not_yet_valid'];

const ownerSelect = `
  SELECT bo.id, bo.badge_number AS badgeNumber, bo.first_name AS firstName, bo.last_name AS lastName,
         bo.email, bo.phone, bo.type, bo.valid_from AS validFrom, bo.valid_until AS validUntil,
         bo.blocked, ${STATUS_SQL} AS status,
         bo.company_id AS companyId, c.name AS companyName, bo.user_id AS userId,
         bo.created_at AS createdAt, bo.updated_at AS updatedAt
  FROM badge_owners bo
  JOIN companies c ON c.id = bo.company_id`;

const roomsOfOwner = db.prepare(`
  SELECT r.id, r.name, h.name AS hallName, d.name AS datacenterName
  FROM badge_access a
  JOIN server_rooms r ON r.id = a.server_room_id
  JOIN halls h ON h.id = r.hall_id
  JOIN datacenters d ON d.id = h.datacenter_id
  WHERE a.badge_owner_id = ?
  ORDER BY d.name, h.name, r.name`);

// Een badgeowner met zijn ruimtes, of undefined.
function getOwner(ownerId) {
  const owner = db.prepare(ownerSelect + ' WHERE bo.id = :id').get({ id: ownerId, today: todayInBelgium() });
  if (!owner) return undefined;
  return { ...owner, blocked: owner.blocked === 1, rooms: roomsOfOwner.all(ownerId) };
}

// Zoek een badgeowner die de ingelogde gebruiker mag zien.
// Een client die een badgeowner van een andere company opvraagt, krijgt 404:
// zo verklappen we niet dat die badgeowner bestaat.
function findVisibleOwner(req) {
  const owner = getOwner(id(req.params.id));
  if (!owner) throw notFound('Badgeowner niet gevonden');
  if (req.user.role === 'client' && owner.companyId !== req.user.companyId) throw notFound('Badgeowner niet gevonden');
  return owner;
}

// Een uniek badgenummer, bv. BDG-482913
function newBadgeNumber() {
  const exists = db.prepare('SELECT 1 FROM badge_owners WHERE badge_number = ?');
  for (let attempt = 0; attempt < 20; attempt++) {
    const number = 'BDG-' + String(randomInt(0, 1_000_000)).padStart(6, '0');
    if (!exists.get(number)) return number;
  }
  throw new Error('Geen vrij badgenummer gevonden');
}

// De velden die bij aanmaken en wijzigen hetzelfde zijn
function readOwner(body) {
  const type = oneOf(body, 'type', ['permanent', 'temporary']);
  const validFrom = date(body, 'validFrom');
  // Een vaste badge heeft geen einddatum, een tijdelijke altijd
  const validUntil = type === 'temporary' ? date(body, 'validUntil') : null;
  if (validUntil && validUntil < validFrom) throw badRequest('validUntil mag niet voor validFrom liggen');

  const phone = text(body, 'phone', { required: false, max: 30 });
  if (phone && !/^[+0-9 ]+$/.test(phone)) throw badRequest('phone mag enkel cijfers, spaties en + bevatten');
  return {
  
    firstName: text(body, 'firstName', { max: 100 }),
    lastName: text(body, 'lastName', { max: 100 }),
    email: emailAddress(body),
       phone: phone,
    type,
    validFrom,
    validUntil,
  };
}

// Controleer dat alle ruimtes bestaan en van dezelfde company zijn als de badgeowner.
function readRoomIds(body, companyId) {
  const roomIds = body?.roomIds ?? [];
  if (!Array.isArray(roomIds) || roomIds.length > 200) throw badRequest('roomIds moet een lijst met ids zijn');
  const unique = [...new Set(roomIds.map((roomId) => id(roomId, 'roomIds')))];
  const ofCompany = db.prepare('SELECT 1 FROM server_rooms WHERE id = ? AND company_id = ?');
  for (const roomId of unique) {
    if (!ofCompany.get(roomId, companyId)) {
      throw badRequest(`Serverruimte ${roomId} bestaat niet of hoort niet bij de company van deze badgeowner`);
    }
  }
  return unique;
}

function replaceRooms(ownerId, roomIds) {
  db.prepare('DELETE FROM badge_access WHERE badge_owner_id = ?').run(ownerId);
  const insert = db.prepare('INSERT INTO badge_access (badge_owner_id, server_room_id) VALUES (?, ?)');
  for (const roomId of roomIds) insert.run(ownerId, roomId);
}

// ---------- Lijst en detail ----------

// GET /badge-owners?search=jan&status=active&type=temporary&companyId=2&limit=25&offset=0
badgeOwnersRouter.get('/badge-owners', authenticate, allow(...READERS), (req, res) => {
  const { limit, offset } = paging(req.query);
  const search = typeof req.query.search === 'string' && req.query.search.trim() !== ''
    ? '%' + req.query.search.trim().slice(0, 100) + '%'
    : null;
  const filters = {
    today: todayInBelgium(),
    search,
    status: STATUSES.includes(req.query.status) ? req.query.status : null,
    type: ['permanent', 'temporary'].includes(req.query.type) ? req.query.type : null,
    // Een client ziet altijd enkel zijn eigen company, wat hij ook in de URL zet
    companyId: req.user.role === 'client'
      ? req.user.companyId
      : (req.query.companyId ? id(req.query.companyId, 'companyId') : null),
  };

  // Alle waarden gaan als parameter mee, nooit in de SQL-tekst zelf (tegen SQL injection)
  const where = `
    WHERE (:companyId IS NULL OR bo.company_id = :companyId)
      AND (:type IS NULL OR bo.type = :type)
      AND (:status IS NULL OR (${STATUS_SQL}) = :status)
      AND (:search IS NULL OR bo.first_name LIKE :search OR bo.last_name LIKE :search
           OR bo.email LIKE :search OR bo.badge_number LIKE :search)`;

  const total = db.prepare('SELECT COUNT(*) AS total FROM badge_owners bo ' + where).get(filters).total;
  const items = db.prepare(`
    SELECT * FROM (${ownerSelect} ${where}) ORDER BY lastName, firstName LIMIT :limit OFFSET :offset`)
    .all({ ...filters, limit, offset })
    .map((owner) => ({ ...owner, blocked: owner.blocked === 1 }));

  res.json({ items, total, limit, offset });
});

badgeOwnersRouter.get('/badge-owners/:id', authenticate, allow(...READERS), (req, res) => {
  res.json(findVisibleOwner(req));
});

// ---------- Aanmaken, wijzigen, verwijderen ----------

// POST /badge-owners
// Met "password" erbij krijgt de badgeowner meteen een account om zelf in te loggen.
badgeOwnersRouter.post('/badge-owners', authenticate, allow(...MANAGERS), (req, res) => {
  const owner = readOwner(req.body);
  const companyId = req.user.role === 'client' ? req.user.companyId : id(req.body?.companyId, 'companyId');
  if (!db.prepare('SELECT 1 FROM companies WHERE id = ?').get(companyId)) throw badRequest('Deze company bestaat niet');
  const roomIds = readRoomIds(req.body, companyId);
  const loginPassword = req.body?.password ? password(req.body) : null;
  const hash = loginPassword ? hashPassword(loginPassword) : null;

  // Badgeowner, account en ruimtes in één transactie: lukt één stap niet, dan wordt niets bewaard.
  const ownerId = transaction(() => {
    let userId = null;
    if (hash) {
      const user = db.prepare(`INSERT INTO users (email, password_hash, name, role, company_id)
                               VALUES (?, ?, ?, 'badgeowner', ?)`)
        .run(owner.email, hash, `${owner.firstName} ${owner.lastName}`, companyId);
      userId = Number(user.lastInsertRowid);
    }
    const result = db.prepare(`
      INSERT INTO badge_owners (company_id, user_id, badge_number, first_name, last_name, email, phone,
                                type, valid_from, valid_until, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(companyId, userId, newBadgeNumber(), owner.firstName, owner.lastName, owner.email, owner.phone,
        owner.type, owner.validFrom, owner.validUntil, req.user.id);
    const newId = Number(result.lastInsertRowid);
    replaceRooms(newId, roomIds);
    return newId;
  });

  res.status(201).location(`/badge-owners/${ownerId}`).json(getOwner(ownerId));
});

// PUT /badge-owners/:id: alle gegevens vervangen (de company en de ruimtes blijven)
badgeOwnersRouter.put('/badge-owners/:id', authenticate, allow(...MANAGERS), (req, res) => {
  const existing = findVisibleOwner(req);
  const owner = readOwner(req.body);
  transaction(() => {
    db.prepare(`
      UPDATE badge_owners
      SET first_name = ?, last_name = ?, email = ?, phone = ?, type = ?, valid_from = ?, valid_until = ?,
          updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
      WHERE id = ?`)
      .run(owner.firstName, owner.lastName, owner.email, owner.phone, owner.type, owner.validFrom, owner.validUntil, existing.id);
    // Kan deze badgeowner inloggen? Dan is zijn e-mailadres ook zijn login: mee aanpassen.
    // Bestaat dat adres al als login, dan weigert de UNIQUE en geeft server.js een 409.
    if (existing.userId) {
      db.prepare('UPDATE users SET email = ? WHERE id = ?').run(owner.email, existing.userId);
    }
  });
  res.json(getOwner(existing.id));
});

// PATCH /badge-owners/:id/status: een badge blokkeren of deblokkeren, bv. bij verlies
badgeOwnersRouter.patch('/badge-owners/:id/status', authenticate, allow(...MANAGERS), (req, res) => {
  const existing = findVisibleOwner(req);
  if (typeof req.body?.blocked !== 'boolean') throw badRequest('blocked moet true of false zijn');
  db.prepare(`UPDATE badge_owners SET blocked = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?`)
    .run(req.body.blocked ? 1 : 0, existing.id);
  res.json(getOwner(existing.id));
});

// PUT /badge-owners/:id/rooms: de volledige lijst met ruimtes vervangen.
// Idempotent: twee keer dezelfde request geeft hetzelfde resultaat.
badgeOwnersRouter.put('/badge-owners/:id/rooms', authenticate, allow(...MANAGERS), (req, res) => {
  const existing = findVisibleOwner(req);
  const roomIds = readRoomIds(req.body, existing.companyId);
  transaction(() => replaceRooms(existing.id, roomIds));
  res.json(getOwner(existing.id));
});

badgeOwnersRouter.delete('/badge-owners/:id', authenticate, allow(...MANAGERS), (req, res) => {
  const existing = findVisibleOwner(req);
  transaction(() => {
    db.prepare('DELETE FROM badge_owners WHERE id = ?').run(existing.id);   // badge_access volgt via CASCADE
    if (existing.userId) db.prepare('DELETE FROM users WHERE id = ?').run(existing.userId);
  });
  res.status(204).end();
});

// ---------- De badgeowner zelf ----------

function ownBadge(req) {
  const row = db.prepare('SELECT id FROM badge_owners WHERE user_id = ?').get(req.user.id);
  if (!row) throw notFound('Er hoort geen badge bij dit account');
  return getOwner(row.id);
}

badgeOwnersRouter.get('/me/badge', authenticate, allow('badgeowner'), (req, res) => {
  res.json(ownBadge(req));
});

// PATCH /me/badge: enkel de persoonlijke gegevens. Geldigheid, status en ruimtes kan je niet zelf wijzigen.
// PATCH en geen PUT: je stuurt enkel de velden die veranderen.
badgeOwnersRouter.patch('/me/badge', authenticate, allow('badgeowner'), (req, res) => {
  const badge = ownBadge(req);
  const allowed = ['firstName', 'lastName', 'phone'];
  const unknown = Object.keys(req.body ?? {}).filter((key) => !allowed.includes(key));
  if (unknown.length > 0) throw badRequest(`Deze velden kan je niet zelf aanpassen: ${unknown.join(', ')}`);

  const firstName = 'firstName' in req.body ? text(req.body, 'firstName', { max: 100 }) : badge.firstName;
  const lastName = 'lastName' in req.body ? text(req.body, 'lastName', { max: 100 }) : badge.lastName;
  const phone = 'phone' in req.body ? text(req.body, 'phone', { required: false, max: 30 }) : badge.phone;
  if (phone && !/^[+0-9 ]+$/.test(phone)) throw badRequest('phone mag enkel cijfers, spaties en + bevatten');

  transaction(() => {
    db.prepare(`UPDATE badge_owners SET first_name = ?, last_name = ?, phone = ?,
                updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?`)
      .run(firstName, lastName, phone, badge.id);
    db.prepare('UPDATE users SET name = ? WHERE id = ?').run(`${firstName} ${lastName}`, req.user.id);
  });
  res.json(getOwner(badge.id));
});

// PATCH /me/password: eigen wachtwoord wijzigen (voor elke rol)
badgeOwnersRouter.patch('/me/password', authenticate, async (req, res) => {
  const current = text(req.body, 'currentPassword', { max: 72 });
  const next = password(req.body, 'newPassword');
  const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user.id);
  if (!(await bcrypt.compare(current, row.password_hash))) throw new HttpError(400, 'Je huidige wachtwoord is fout');
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(next), req.user.id);
  res.status(204).end();
});
