// De toegangslogs: elke scan, gelukt of niet.
// Superadmin, NOC en security zien alles. Een client ziet de scans in zijn eigen ruimtes.
import { Router } from 'express';
import { db } from '../db.js';
import { authenticate, allow } from '../auth.js';
import { id, paging } from '../http.js';

export const logsRouter = Router();

// GET /access-logs?badgeOwnerId=3&granted=0&limit=50&offset=0
logsRouter.get('/access-logs', authenticate, allow('superadmin', 'noc', 'security', 'client'), (req, res) => {
  const { limit, offset } = paging(req.query);
  const filters = {
    companyId: req.user.role === 'client' ? req.user.companyId : null,
    badgeOwnerId: req.query.badgeOwnerId ? id(req.query.badgeOwnerId, 'badgeOwnerId') : null,
    granted: req.query.granted === '1' ? 1 : req.query.granted === '0' ? 0 : null,
  };
  const where = `
    WHERE (:companyId IS NULL OR r.company_id = :companyId)
      AND (:badgeOwnerId IS NULL OR l.badge_owner_id = :badgeOwnerId)
      AND (:granted IS NULL OR l.granted = :granted)`;

  const from = `
    FROM access_logs l
    LEFT JOIN server_rooms r ON r.id = l.server_room_id
    LEFT JOIN halls h ON h.id = r.hall_id
    LEFT JOIN datacenters d ON d.id = h.datacenter_id
    LEFT JOIN badge_owners bo ON bo.id = l.badge_owner_id`;

  const total = db.prepare('SELECT COUNT(*) AS total ' + from + where).get(filters).total;
  const items = db.prepare(`
    SELECT l.id, l.badge_number AS badgeNumber, l.granted, l.reason, l.scanned_at AS scannedAt,
           r.name AS roomName, h.name AS hallName, d.name AS datacenterName,
           bo.id AS badgeOwnerId, bo.first_name || ' ' || bo.last_name AS badgeOwnerName
    ${from} ${where}
    ORDER BY l.scanned_at DESC, l.id DESC
    LIMIT :limit OFFSET :offset`)
    .all({ ...filters, limit, offset })
    .map((log) => ({ ...log, granted: log.granted === 1 }));

  res.json({ items, total, limit, offset });
});
