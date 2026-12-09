// Companies, datacenters, zalen en serverruimtes.
// Lezen: superadmin, NOC en security (een client ziet enkel zijn eigen company en ruimtes).
// Aanmaken, wijzigen en verwijderen: enkel de superadmin.
import { Router } from 'express';
import { db } from '../db.js';
import { authenticate, allow } from '../auth.js';
import { HttpError, id, notFound, text } from '../http.js';

export const infraRouter = Router();
const staff = ['superadmin', 'noc', 'security'];

// ---------- Companies ----------

const companyList = db.prepare(`
  SELECT c.id, c.name, c.vat_number AS vatNumber,
         (SELECT COUNT(*) FROM users u WHERE u.company_id = c.id AND u.role = 'client') AS clientCount,
         (SELECT COUNT(*) FROM badge_owners bo WHERE bo.company_id = c.id) AS badgeOwnerCount,
         (SELECT COUNT(*) FROM server_rooms r WHERE r.company_id = c.id) AS roomCount
  FROM companies c
  WHERE (:companyId IS NULL OR c.id = :companyId)
  ORDER BY c.name`);
const companyById = db.prepare('SELECT id, name, vat_number AS vatNumber FROM companies WHERE id = ?');

infraRouter.get('/companies', authenticate, allow(...staff, 'client'), (req, res) => {
  // Een client ziet enkel zijn eigen company
  const companyId = req.user.role === 'client' ? req.user.companyId : null;
  res.json(companyList.all({ companyId }));
});

infraRouter.post('/companies', authenticate, allow('superadmin'), (req, res) => {
  const name = text(req.body, 'name', { max: 100 });
  const vatNumber = text(req.body, 'vatNumber', { required: false, max: 30 });
  const result = db.prepare('INSERT INTO companies (name, vat_number) VALUES (?, ?)').run(name, vatNumber);
  res.status(201).json(companyById.get(result.lastInsertRowid));
});

infraRouter.put('/companies/:id', authenticate, allow('superadmin'), (req, res) => {
  const companyId = id(req.params.id);
  const name = text(req.body, 'name', { max: 100 });
  const vatNumber = text(req.body, 'vatNumber', { required: false, max: 30 });
  const result = db.prepare('UPDATE companies SET name = ?, vat_number = ? WHERE id = ?').run(name, vatNumber, companyId);
  if (result.changes === 0) throw notFound('Company niet gevonden');
  res.json(companyById.get(companyId));
});

infraRouter.delete('/companies/:id', authenticate, allow('superadmin'), (req, res) => {
  // Heeft de company nog clients, badges of ruimtes? Dan weigert de foreign key (409).
  const result = db.prepare('DELETE FROM companies WHERE id = ?').run(id(req.params.id));
  if (result.changes === 0) throw notFound('Company niet gevonden');
  res.status(204).end();
});

// ---------- Datacenters en zalen ----------

infraRouter.get('/datacenters', authenticate, allow(...staff), (req, res) => {
  const datacenters = db.prepare('SELECT id, name, city FROM datacenters ORDER BY name').all();
  const halls = db.prepare('SELECT id, datacenter_id AS datacenterId, name FROM halls ORDER BY name').all();
  // Twee queries in plaats van één query per datacenter (geen N+1)
  res.json(datacenters.map((dc) => ({ ...dc, halls: halls.filter((h) => h.datacenterId === dc.id) })));
});

infraRouter.post('/datacenters', authenticate, allow('superadmin'), (req, res) => {
  const name = text(req.body, 'name', { max: 100 });
  const city = text(req.body, 'city', { max: 100 });
  const result = db.prepare('INSERT INTO datacenters (name, city) VALUES (?, ?)').run(name, city);
  res.status(201).json({ id: Number(result.lastInsertRowid), name, city, halls: [] });
});

infraRouter.put('/datacenters/:id', authenticate, allow('superadmin'), (req, res) => {
  const datacenterId = id(req.params.id);
  const name = text(req.body, 'name', { max: 100 });
  const city = text(req.body, 'city', { max: 100 });
  const result = db.prepare('UPDATE datacenters SET name = ?, city = ? WHERE id = ?').run(name, city, datacenterId);
  if (result.changes === 0) throw notFound('Datacenter niet gevonden');
  res.json({ id: datacenterId, name, city });
});

infraRouter.delete('/datacenters/:id', authenticate, allow('superadmin'), (req, res) => {
  const result = db.prepare('DELETE FROM datacenters WHERE id = ?').run(id(req.params.id));
  if (result.changes === 0) throw notFound('Datacenter niet gevonden');
  res.status(204).end();
});

infraRouter.post('/datacenters/:id/halls', authenticate, allow('superadmin'), (req, res) => {
  const datacenterId = id(req.params.id);
  const name = text(req.body, 'name', { max: 100 });
  if (!db.prepare('SELECT 1 FROM datacenters WHERE id = ?').get(datacenterId)) throw notFound('Datacenter niet gevonden');
  const result = db.prepare('INSERT INTO halls (datacenter_id, name) VALUES (?, ?)').run(datacenterId, name);
  res.status(201).json({ id: Number(result.lastInsertRowid), datacenterId, name });
});

infraRouter.delete('/halls/:id', authenticate, allow('superadmin'), (req, res) => {
  const result = db.prepare('DELETE FROM halls WHERE id = ?').run(id(req.params.id));
  if (result.changes === 0) throw notFound('Zaal niet gevonden');
  res.status(204).end();
});

// ---------- Serverruimtes ----------

const roomSelect = `
  SELECT r.id, r.name, r.company_id AS companyId, c.name AS companyName,
         h.id AS hallId, h.name AS hallName, d.id AS datacenterId, d.name AS datacenterName
  FROM server_rooms r
  JOIN companies c ON c.id = r.company_id
  JOIN halls h ON h.id = r.hall_id
  JOIN datacenters d ON d.id = h.datacenter_id`;
const roomById = db.prepare(roomSelect + ' WHERE r.id = ?');

infraRouter.get('/rooms', authenticate, allow(...staff, 'client'), (req, res) => {
  // Een client ziet enkel de ruimtes van zijn eigen company, de anderen kunnen filteren met ?companyId=
  const companyId = req.user.role === 'client'
    ? req.user.companyId
    : (req.query.companyId ? id(req.query.companyId, 'companyId') : null);
  const rooms = db.prepare(roomSelect + `
    WHERE (:companyId IS NULL OR r.company_id = :companyId)
    ORDER BY d.name, h.name, r.name`).all({ companyId });
  res.json(rooms);
});

function readRoom(body) {
  return {
    name: text(body, 'name', { max: 100 }),
    hallId: id(body?.hallId, 'hallId'),
    companyId: id(body?.companyId, 'companyId'),
  };
}

infraRouter.post('/rooms', authenticate, allow('superadmin'), (req, res) => {
  const room = readRoom(req.body);
  const result = db.prepare('INSERT INTO server_rooms (name, hall_id, company_id) VALUES (?, ?, ?)')
    .run(room.name, room.hallId, room.companyId);
  res.status(201).json(roomById.get(result.lastInsertRowid));
});

infraRouter.put('/rooms/:id', authenticate, allow('superadmin'), (req, res) => {
  const roomId = id(req.params.id);
  const room = readRoom(req.body);
  // Een ruimte naar een andere company verhuizen terwijl er nog badges toegang toe hebben, zou die badges
  // (van de oude company) toegang geven tot de ruimte van de nieuwe company. Daarom weigeren we dat.
  const current = db.prepare('SELECT company_id AS companyId FROM server_rooms WHERE id = ?').get(roomId);
  if (!current) throw notFound('Serverruimte niet gevonden');
  const hasAccess = db.prepare('SELECT 1 FROM badge_access WHERE server_room_id = ? LIMIT 1').get(roomId);
  if (current.companyId !== room.companyId && hasAccess) {
    throw new HttpError(409, 'Er hebben nog badges toegang tot deze ruimte. Haal die toegang eerst weg voor je de ruimte aan een andere company geeft.');
  }
  const result = db.prepare('UPDATE server_rooms SET name = ?, hall_id = ?, company_id = ? WHERE id = ?')
    .run(room.name, room.hallId, room.companyId, roomId);
  if (result.changes === 0) throw notFound('Serverruimte niet gevonden');
  res.json(roomById.get(roomId));
});

infraRouter.delete('/rooms/:id', authenticate, allow('superadmin'), (req, res) => {
  const result = db.prepare('DELETE FROM server_rooms WHERE id = ?').run(id(req.params.id));
  if (result.changes === 0) throw notFound('Serverruimte niet gevonden');
  res.status(204).end();
});
