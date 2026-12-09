# BadgeControl: toegangsbadges voor een datacenter

Fullstackapplicatie om toegangsbadges van een datacenter te beheren.

| Deel | Map | Technologie | Poort |
|---|---|---|---|
| REST API | `badge-api/` | Node.js, Express 5, SQLite (ingebouwd in Node), JWT in een httpOnly cookie | 3000 |
| Frontend | `badge-app/` | Angular 22: standalone componenten, signals, services met `@Service()`, Signal Forms, geen RxJS | 4200 |

De API voorziet ook de **entry point scanners** van gegevens: een scanner stuurt een badgenummer en krijgt "ja" of "nee" terug (`POST /scan`).

## Opstarten

**Nodig:** Node.js **22.13 of hoger** (bv. de huidige LTS-versie, Node 24). Verder niets: de database is SQLite en wordt automatisch aangemaakt als bestand. Je hebt dus geen MySQL of XAMPP nodig.

**Terminal 1: de API**

```bash
cd badge-api
npm install
cp .env.example .env        # Windows: copy .env.example .env
npm run dev
```

Je ziet `Badge-API draait op http://localhost:3000`. Bij de eerste start is de database leeg en wordt de testdata automatisch geladen. Wil je later opnieuw met verse testdata beginnen: `npm run seed`.

> Vergeet je `.env`, dan start de API toch, met een tijdelijke JWT-sleutel. Na een herstart ben je dan wel uitgelogd.

**Terminal 2: de Angular-app**

```bash
cd badge-app
npm install
npm start
```

Surf naar **http://localhost:4200**. De proxy van `ng serve` (`src/proxy.conf.json`) stuurt alles wat met `/api` begint door naar `localhost:3000`. Daardoor is er geen CORS-probleem en gaat de cookie gewoon mee.

**De API testen zonder frontend:** open `badge-api/requests.http` in VS Code met de extensie REST Client. Daar staat elk endpoint met de verwachte statuscode, ook de tests per rol en de scanner.

## Logins

| Rol | E-mail | Wachtwoord |
|---|---|---|
| **Superadmin** | `superadmin@badgeapp.be` | `Superadmin123!` |
| **Client** (Acme Hosting) | `client@acme.be` | `Client123!` |
| NOC admin | `noc@badgeapp.be` | `Noc12345!` |
| Security | `security@badgeapp.be` | `Security123!` |
| Client (Globex Cloud) | `client@globex.be` | `Client123!` |
| Badgeowner (Acme Hosting) | `jan.peeters@acme.be` | `Badge123!` |

Scanners voor `POST /scan` (header `X-Scanner-Key`): `scn_demo_acme_antwerpen_a`, `scn_demo_acme_brussel_1`, `scn_demo_globex_antwerpen_a`.

## Rollen

| Rol | Mag | Waar zie je dat? |
|---|---|---|
| Superadmin | alles: infrastructuur, alle accounts, alle badges, scanners | `allow('superadmin', ...)` op elke route |
| NOC admin | clients beheren, badgeowners van **alle** companies beheren | `/users` geeft de NOC enkel clients |
| Security | gegevens en status van alle badgeowners **lezen**, plus het toegangslog | geen schrijfroutes: `403` |
| Client | badgeowners (langdurig en tijdelijk) aanmaken en beheren, **enkel voor zijn eigen company** en enkel met ruimtes van die company | elke query filtert op `req.user.companyId` |
| Badgeowner | eigen badge bekijken, eigen voornaam, achternaam en telefoon aanpassen | `GET` en `PATCH /me/badge` |

De guard en het menu in Angular verbergen pagina's, maar dat is enkel gemak. **De echte controle zit in de API**: elke route controleert de rol, en een client die een badge van een andere company opvraagt, krijgt `404`.

## Datamodel

```
datacenters 1─n halls 1─n server_rooms n─1 companies 1─n users (clients)
                              │                    └──n badge_owners ──0..1 users (login van de badgeowner)
                              │                              │
                              └────── n badge_access n ──────┘   (welke ruimtes per badge)
server_rooms 1─n scanners 1─n access_logs
```

- **Elke client hoort bij een company, een company kan meerdere clients hebben:** `users.company_id`, met een `CHECK` dat enkel clients en badgeowners een company hebben.
- **Een company heeft serverruimtes in meerdere zalen, verspreid over meerdere datacenters:** `server_rooms` koppelt een zaal aan een company.
- **Niet elke badgeowner heeft toegang tot alle lokalen van zijn werkgever:** de koppeltabel `badge_access`. De API controleert dat een ruimte van dezelfde company is als de badge.
- **Langdurig of tijdelijk:** `type` + `valid_from` / `valid_until`. Een `CHECK` in de database dwingt af dat een tijdelijke badge een einddatum heeft.
- **Status** (actief, geblokkeerd, verlopen, nog niet geldig) wordt berekend in SQL tegenover de datum van vandaag in België. Er staat dus geen status in de database die kan "vergeten" worden bij te werken.

Het volledige schema staat in `badge-api/src/schema.sql`.

## Endpoints

Alle antwoorden zijn JSON. Een fout ziet er altijd zo uit: `{ "error": "..." }`.
Algemene statuscodes: `400` ongeldige invoer, `401` niet ingelogd, `403` ingelogd maar je rol mag dit niet, `404` bestaat niet (of hoort niet bij jouw company), `409` conflict (dubbel of nog in gebruik), `500` serverfout.

### Authenticatie

| Methode | URL | Body | Statuscodes | Wie |
|---|---|---|---|---|
| POST | `/login` | `{ email, password }` | 200 (cookie gezet), 400, 401, 429 | iedereen |
| POST | `/logout` | – | 204 | iedereen |
| GET | `/me` | – | 200, 401 | ingelogd |
| PATCH | `/me/password` | `{ currentPassword, newPassword }` | 204, 400, 401 | ingelogd |

### Badgeowners

| Methode | URL | Body | Statuscodes | Wie |
|---|---|---|---|---|
| GET | `/badge-owners?search=&status=&type=&companyId=&limit=&offset=` | – | 200 `{ items, total, limit, offset }`, 401, 403 | superadmin, NOC, security, client (eigen company) |
| GET | `/badge-owners/:id` | – | 200 (met `rooms`), 401, 403, 404 | idem |
| POST | `/badge-owners` | `{ companyId*, firstName, lastName, email, phone?, type, validFrom, validUntil?, roomIds?, password? }` | 201, 400, 401, 403, 409 | superadmin, NOC, client |
| PUT | `/badge-owners/:id` | `{ firstName, lastName, email, phone?, type, validFrom, validUntil? }` | 200, 400, 401, 403, 404 | superadmin, NOC, client |
| PATCH | `/badge-owners/:id/status` | `{ blocked: true \| false }` | 200, 400, 401, 403, 404 | superadmin, NOC, client |
| PUT | `/badge-owners/:id/rooms` | `{ roomIds: [1, 2] }` | 200, 400, 401, 403, 404 | superadmin, NOC, client |
| DELETE | `/badge-owners/:id` | – | 204, 401, 403, 404 | superadmin, NOC, client |
| GET | `/me/badge` | – | 200, 401, 403, 404 | badgeowner |
| PATCH | `/me/badge` | `{ firstName?, lastName?, phone? }` | 200, 400, 401, 403 | badgeowner |

\* `companyId` is enkel nodig voor superadmin en NOC. Bij een client kiest de server altijd zijn eigen company. Met `password` krijgt de badgeowner meteen een login.

### Accounts

| Methode | URL | Body | Statuscodes | Wie |
|---|---|---|---|---|
| GET | `/users?role=` | – | 200, 401, 403 | superadmin (alle accounts), NOC (enkel clients) |
| POST | `/users` | `{ email, name, password, role, companyId? }` | 201, 400, 401, 403, 409 | superadmin, NOC (enkel `role: client`) |
| PUT | `/users/:id` | `{ email, name, role, companyId?, password? }` | 200, 400, 401, 403, 404, 409 | superadmin, NOC (enkel clients) |
| DELETE | `/users/:id` | – | 204, 401, 403, 404 | superadmin, NOC (enkel clients) |

### Infrastructuur

| Methode | URL | Body | Statuscodes | Wie |
|---|---|---|---|---|
| GET | `/companies` | – | 200, 401, 403 | superadmin, NOC, security, client (eigen) |
| POST | `/companies` | `{ name, vatNumber? }` | 201, 400, 401, 403, 409 | superadmin |
| PUT | `/companies/:id` | `{ name, vatNumber? }` | 200, 400, 401, 403, 404, 409 | superadmin |
| DELETE | `/companies/:id` | – | 204, 401, 403, 404, 409 (nog in gebruik) | superadmin |
| GET | `/datacenters` | – | 200 (met `halls`), 401, 403 | superadmin, NOC, security |
| POST | `/datacenters` | `{ name, city }` | 201, 400, 401, 403, 409 | superadmin |
| PUT | `/datacenters/:id` | `{ name, city }` | 200, 400, 401, 403, 404 | superadmin |
| DELETE | `/datacenters/:id` | – | 204, 401, 403, 404, 409 | superadmin |
| POST | `/datacenters/:id/halls` | `{ name }` | 201, 400, 401, 403, 404, 409 | superadmin |
| DELETE | `/halls/:id` | – | 204, 401, 403, 404, 409 | superadmin |
| GET | `/rooms?companyId=` | – | 200, 401, 403 | superadmin, NOC, security, client (eigen) |
| POST | `/rooms` | `{ name, hallId, companyId }` | 201, 400, 401, 403, 409 | superadmin |
| PUT | `/rooms/:id` | `{ name, hallId, companyId }` | 200, 400, 401, 403, 404, 409 | superadmin |
| DELETE | `/rooms/:id` | – | 204, 401, 403, 404 | superadmin |

### Scanners en toegangslog

| Methode | URL | Body | Statuscodes | Wie |
|---|---|---|---|---|
| POST | `/scan` | header `X-Scanner-Key`, body `{ badgeNumber }` | 200 `{ access, reason, message, name }`, 400, 401, 429 | scanner (API-key) |
| GET | `/scanners` | – | 200, 401, 403 | superadmin |
| POST | `/rooms/:id/scanners` | `{ name }` | 201 (met `apiKey`, één keer zichtbaar), 400, 401, 403, 404 | superadmin |
| DELETE | `/scanners/:id` | – | 204, 401, 403, 404 | superadmin |
| GET | `/access-logs?badgeOwnerId=&granted=&limit=&offset=` | – | 200 `{ items, total, limit, offset }`, 401, 403 | superadmin, NOC, security, client (eigen ruimtes) |

`POST /scan` antwoordt ook `200` als de deur dicht blijft: de request is gelukt, het antwoord is `access: false` met een reden (`unknown_badge`, `blocked`, `expired`, `not_yet_valid`, `no_access`). Elke scan komt in het toegangslog.

## Beveiliging en keuzes

- **Wachtwoorden** worden gehasht met bcrypt, nooit als tekst bewaard.
- **JWT in een httpOnly cookie** (`sameSite: strict`, `secure` in productie): JavaScript kan het token niet lezen, dus een XSS-aanval kan het niet stelen. `sameSite` beschermt tegen CSRF.
- **De rol komt bij elke request uit de database**, niet uit het token. Een gewijzigde rol of een verwijderd account telt dus meteen.
- **SQL injection:** alle waarden gaan als parameter mee (`?` of `:naam`), nooit in de SQL-tekst zelf.
- **Rate limiting:** maximaal 10 mislukte loginpogingen per 15 minuten per IP-adres, en een limiet op `/scan`.
- **Transacties** waar meerdere schrijfacties samen horen (badgeowner + login + ruimtes).
- **Paginatie** op lijsten (maximaal 100 rijen per keer), en indexen op de kolommen waarop we zoeken.
- **Scanner-keys** worden enkel als SHA-256-hash bewaard.
- **Foutmeldingen** van de database of de server gaan naar de terminal, de client krijgt een algemene melding.
- **SQLite** met `foreign_keys = ON`, WAL-modus en één verbinding voor de hele app.
