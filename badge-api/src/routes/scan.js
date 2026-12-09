// De entry point scanners. Een scanner kan niet inloggen met een cookie,
// dus hij bewijst wie hij is met een eigen API-key in de header X-Scanner-Key.
import { Router } from 'express';
import { createHash, randomBytes } from 'node:crypto';
import { rateLimit } from 'express-rate-limit';
import { db, todayInBelgium, STATUS_SQL } from '../db.js';
import { authenticate, allow } from '../auth.js';
import { HttpError, id, notFound, text } from '../http.js';

export const scanRouter = Router();

// We bewaren enkel de hash van een key. Lekt de database uit, dan zijn de keys zelf niet bruikbaar.
const hashKey = (key) => createHash('sha256').update(key).digest('hex');

const REASONS = {
  granted: 'Toegang verleend',
  unknown_badge: 'Onbekende badge',
  blocked: 'Badge is geblokkeerd',
  not_yet_valid: 'Badge is nog niet geldig',
  expired: 'Badge is verlopen',
  no_access: 'Geen toegang tot deze ruimte',
};

const scanLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Te veel scans, even geduld' },
});

// POST /scan   header X-Scanner-Key: ...   body { "badgeNumber": "BDG-000001" }
// Antwoord 200 met { access: true/false }: de scan zelf is gelukt, ook als de deur dicht blijft.
scanRouter.post('/scan', scanLimiter, (req, res) => {
  const key = req.get('X-Scanner-Key');
  const scanner = key
    ? db.prepare('SELECT id, server_room_id AS roomId FROM scanners WHERE api_key_hash = ?').get(hashKey(key))
    : undefined;
  if (!scanner) throw new HttpError(401, 'Onbekende scanner');

  const badgeNumber = text(req.body, 'badgeNumber', { max: 30 });
  const owner = db.prepare(`
    SELECT bo.id, bo.first_name AS firstName, bo.last_name AS lastName, ${STATUS_SQL} AS status,
           EXISTS (SELECT 1 FROM badge_access a WHERE a.badge_owner_id = bo.id AND a.server_room_id = :roomId) AS hasAccess
    FROM badge_owners bo WHERE bo.badge_number = :badgeNumber`)
    .get({ today: todayInBelgium(), roomId: scanner.roomId, badgeNumber });

  let reason;
  if (!owner) reason = 'unknown_badge';
  else if (owner.status !== 'active') reason = owner.status;
  else if (!owner.hasAccess) reason = 'no_access';
  else reason = 'granted';
  const granted = reason === 'granted';

  db.prepare(`INSERT INTO access_logs (scanner_id, server_room_id, badge_owner_id, badge_number, granted, reason)
              VALUES (?, ?, ?, ?, ?, ?)`)
    .run(scanner.id, scanner.roomId, owner?.id ?? null, badgeNumber, granted ? 1 : 0, reason);

  res.json({
    access: granted,
    reason,
    message: REASONS[reason],
    // Enkel bij toegang tonen we de naam op het schermpje van de scanner
    name: granted ? `${owner.firstName} ${owner.lastName}` : null,
  });
});

// ---------- Scanners beheren (superadmin) ----------

scanRouter.get('/scanners', authenticate, allow('superadmin'), (req, res) => {
  res.json(db.prepare(`
    SELECT s.id, s.name, s.server_room_id AS roomId, r.name AS roomName, c.name AS companyName
    FROM scanners s JOIN server_rooms r ON r.id = s.server_room_id JOIN companies c ON c.id = r.company_id
    ORDER BY s.name`).all());
});

// De key zie je één keer, in dit antwoord. Daarna bestaat enkel nog de hash.
scanRouter.post('/rooms/:id/scanners', authenticate, allow('superadmin'), (req, res) => {
  const roomId = id(req.params.id);
  const name = text(req.body, 'name', { max: 100 });
  if (!db.prepare('SELECT 1 FROM server_rooms WHERE id = ?').get(roomId)) throw notFound('Serverruimte niet gevonden');
  const apiKey = 'scn_' + randomBytes(24).toString('hex');
  const result = db.prepare('INSERT INTO scanners (server_room_id, name, api_key_hash) VALUES (?, ?, ?)')
    .run(roomId, name, hashKey(apiKey));
  res.status(201).json({ id: Number(result.lastInsertRowid), name, roomId, apiKey });
});

scanRouter.delete('/scanners/:id', authenticate, allow('superadmin'), (req, res) => {
  const result = db.prepare('DELETE FROM scanners WHERE id = ?').run(id(req.params.id));
  if (result.changes === 0) throw notFound('Scanner niet gevonden');
  res.status(204).end();
});

export { hashKey };
