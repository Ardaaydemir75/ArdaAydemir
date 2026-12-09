// Testdata. Gooit alle bestaande data weg en vult de database opnieuw.
// Starten met: npm run seed
// De server doet dit ook vanzelf als de database nog leeg is.
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { db, transaction } from './db.js';
import { hashPassword } from './auth.js';
import { hashKey } from './routes/scan.js';

// Datum relatief aan vandaag, als JJJJ-MM-DD. Zo blijft de testdata kloppen, wanneer je ze ook laadt.
function day(offset) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

export const DEMO_ACCOUNTS = [
  { email: 'superadmin@badgeapp.be', password: 'Superadmin123!', name: 'Sam Superadmin', role: 'superadmin' },
  { email: 'noc@badgeapp.be', password: 'Noc12345!', name: 'Nina NOC', role: 'noc' },
  { email: 'security@badgeapp.be', password: 'Security123!', name: 'Sven Security', role: 'security' },
  { email: 'client@acme.be', password: 'Client123!', name: 'Carla Client', role: 'client', company: 'Acme Hosting' },
  { email: 'client@globex.be', password: 'Client123!', name: 'Gert Globex', role: 'client', company: 'Globex Cloud' },
];

// Vaste demo-keys voor de scanners, zodat je ze in requests.http kan gebruiken.
export const DEMO_SCANNERS = [
  { name: 'Scanner Antwerpen A - Acme', room: 'Acme Rack A', key: 'scn_demo_acme_antwerpen_a' },
  { name: 'Scanner Brussel 1 - Acme', room: 'Acme Kooi 1', key: 'scn_demo_acme_brussel_1' },
  { name: 'Scanner Antwerpen A - Globex', room: 'Globex Suite', key: 'scn_demo_globex_antwerpen_a' },
];

export function seed() {
  transaction(() => {
    for (const table of ['access_logs', 'scanners', 'badge_access', 'badge_owners', 'users', 'server_rooms', 'halls', 'datacenters', 'companies']) {
      db.exec(`DELETE FROM ${table}`);
    }

    const company = db.prepare('INSERT INTO companies (name, vat_number) VALUES (?, ?)');
    const acme = Number(company.run('Acme Hosting', 'BE0123456789').lastInsertRowid);
    const globex = Number(company.run('Globex Cloud', 'BE0987654321').lastInsertRowid);
    const companies = { 'Acme Hosting': acme, 'Globex Cloud': globex };

    const datacenter = db.prepare('INSERT INTO datacenters (name, city) VALUES (?, ?)');
    const antwerpen = Number(datacenter.run('DC Antwerpen', 'Antwerpen').lastInsertRowid);
    const brussel = Number(datacenter.run('DC Brussel', 'Brussel').lastInsertRowid);

    const hall = db.prepare('INSERT INTO halls (datacenter_id, name) VALUES (?, ?)');
    const zaalA = Number(hall.run(antwerpen, 'Zaal A').lastInsertRowid);
    const zaalB = Number(hall.run(antwerpen, 'Zaal B').lastInsertRowid);
    const zaal1 = Number(hall.run(brussel, 'Zaal 1').lastInsertRowid);

    const room = db.prepare('INSERT INTO server_rooms (hall_id, company_id, name) VALUES (?, ?, ?)');
    const rooms = {
      'Acme Rack A': Number(room.run(zaalA, acme, 'Acme Rack A').lastInsertRowid),
      'Acme Rack B': Number(room.run(zaalB, acme, 'Acme Rack B').lastInsertRowid),
      'Acme Kooi 1': Number(room.run(zaal1, acme, 'Acme Kooi 1').lastInsertRowid),
      'Globex Suite': Number(room.run(zaalA, globex, 'Globex Suite').lastInsertRowid),
      'Globex Kooi 1': Number(room.run(zaal1, globex, 'Globex Kooi 1').lastInsertRowid),
    };

    const user = db.prepare('INSERT INTO users (email, password_hash, name, role, company_id) VALUES (?, ?, ?, ?, ?)');
    for (const account of DEMO_ACCOUNTS) {
      user.run(account.email, hashPassword(account.password), account.name, account.role, companies[account.company] ?? null);
    }
    const carla = db.prepare("SELECT id FROM users WHERE email = 'client@acme.be'").get().id;

    // Jan kan zelf inloggen als badgeowner
    const jan = Number(user.run('jan.peeters@acme.be', hashPassword('Badge123!'), 'Jan Peeters', 'badgeowner', acme).lastInsertRowid);

    const owner = db.prepare(`
      INSERT INTO badge_owners (company_id, user_id, badge_number, first_name, last_name, email, phone,
                                type, valid_from, valid_until, blocked, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const access = db.prepare('INSERT INTO badge_access (badge_owner_id, server_room_id) VALUES (?, ?)');
    const owners = [
      [acme, jan, 'BDG-000001', 'Jan', 'Peeters', 'jan.peeters@acme.be', '+32 470 11 22 33', 'permanent', day(-400), null, 0, ['Acme Rack A', 'Acme Kooi 1']],
      [acme, null, 'BDG-000002', 'Lies', 'Janssens', 'lies.janssens@acme.be', '+32 471 22 33 44', 'permanent', day(-200), null, 0, ['Acme Rack A', 'Acme Rack B', 'Acme Kooi 1']],
      [acme, null, 'BDG-000003', 'Tom', 'Maes', 'tom@techfix.be', null, 'temporary', day(-2), day(5), 0, ['Acme Rack B']],
      [acme, null, 'BDG-000004', 'Eva', 'Claes', 'eva@kabelwerk.be', null, 'temporary', day(-30), day(-10), 0, ['Acme Rack A']],
      [acme, null, 'BDG-000005', 'Pieter', 'Wouters', 'pieter.wouters@acme.be', null, 'permanent', day(-100), null, 1, ['Acme Rack A']],
      [globex, null, 'BDG-000006', 'Sara', 'Dubois', 'sara.dubois@globex.be', '+32 472 33 44 55', 'permanent', day(-300), null, 0, ['Globex Suite', 'Globex Kooi 1']],
      [globex, null, 'BDG-000007', 'Ahmed', 'El Amrani', 'ahmed@coolingpro.be', null, 'temporary', day(3), day(10), 0, ['Globex Suite']],
    ];
    const ownerIds = {};
    for (const [companyId, userId, badge, first, last, email, phone, type, from, until, blocked, roomNames] of owners) {
      const ownerId = Number(owner.run(companyId, userId, badge, first, last, email, phone, type, from, until, blocked, carla).lastInsertRowid);
      ownerIds[badge] = ownerId;
      for (const name of roomNames) access.run(ownerId, rooms[name]);
    }

    const scanner = db.prepare('INSERT INTO scanners (server_room_id, name, api_key_hash) VALUES (?, ?, ?)');
    const scannerIds = {};
    for (const s of DEMO_SCANNERS) {
      scannerIds[s.room] = Number(scanner.run(rooms[s.room], s.name, hashKey(s.key)).lastInsertRowid);
    }

    // Een paar scans van de voorbije dagen
    const log = db.prepare(`INSERT INTO access_logs (scanner_id, server_room_id, badge_owner_id, badge_number, granted, reason, scanned_at)
                            VALUES (?, ?, ?, ?, ?, ?, ?)`);
    const at = (offset, time) => `${day(offset)}T${time}Z`;
    log.run(scannerIds['Acme Rack A'], rooms['Acme Rack A'], ownerIds['BDG-000001'], 'BDG-000001', 1, 'granted', at(-1, '07:58:12'));
    log.run(scannerIds['Acme Rack A'], rooms['Acme Rack A'], ownerIds['BDG-000004'], 'BDG-000004', 0, 'expired', at(-1, '09:14:40'));
    log.run(scannerIds['Acme Rack A'], rooms['Acme Rack A'], ownerIds['BDG-000005'], 'BDG-000005', 0, 'blocked', at(-1, '11:02:05'));
    log.run(scannerIds['Acme Kooi 1'], rooms['Acme Kooi 1'], ownerIds['BDG-000002'], 'BDG-000002', 1, 'granted', at(0, '06:45:30'));
    log.run(scannerIds['Globex Suite'], rooms['Globex Suite'], ownerIds['BDG-000001'], 'BDG-000001', 0, 'no_access', at(0, '07:12:55'));
    log.run(scannerIds['Globex Suite'], rooms['Globex Suite'], null, 'BDG-999999', 0, 'unknown_badge', at(0, '08:30:00'));
  });
}

// Rechtstreeks gestart met `npm run seed`?
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  seed();
  console.log('Testdata geladen. Log in met superadmin@badgeapp.be / Superadmin123!');
}
