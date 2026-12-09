# BadgeControl: toegangsbadges voor een datacenter

Fullstackapplicatie om toegangsbadges van een datacenter te beheren.

| Deel | Map | Technologie | Poort |
|---|---|---|---|
| REST API | `badge-api/` | Node.js, Express 5, SQLite (ingebouwd in Node), JWT in een httpOnly cookie | 3000 |
| Frontend | `badge-app/` | Angular 22: standalone componenten, signals, services met `@Service()`, Signal Forms, geen RxJS | 4200 |

De API voorziet ook de **entry point scanners** van gegevens: een scanner stuurt een badgenummer en krijgt "ja" of "nee" terug (`POST /scan`).

## Opstarten

**Nodig:** Node.js **22.22.3 of hoger**, of **24.15.0 of hoger** (de huidige LTS-versie). Dat is wat Angular 22 vraagt; de API zelf werkt vanaf Node 22.13. Verder niets: de database is SQLite en wordt automatisch aangemaakt als bestand. Je hebt dus geen MySQL of XAMPP nodig.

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
| GET | `/health` | – | 200 `{ status: "ok" }` | iedereen (controle of de API draait) |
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
| PUT | `/badge-owners/:id` | `{ firstName, lastName, email, phone?, type, validFrom, validUntil? }` | 200, 400, 401, 403, 404, 409 (e-mailadres al in gebruik als login) | superadmin, NOC, client |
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
| PUT | `/rooms/:id` | `{ name, hallId, companyId }` | 200, 400, 401, 403, 404, 409 (andere company terwijl er nog badges toegang hebben) | superadmin |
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

## AI-logboek

### Gebruikte AI-tools

| Tool | Waarvoor |
|---|---|
| **Claude** (Anthropic), in de Claude-app met toegang tot mijn projectmap | Het datamodel uitwerken, de Express-API en de Angular-app opzetten, testen in de browser, de README schrijven en bronnen zoeken voor de open vragen |

### Mijn werkwijze

1. Ik gaf Claude eerst **het lesmateriaal** mee: de Angular 22-cursus (deel 1 en 2), de todo-API uit de les (`server.js`, `database.sql`, `requests.http`), de Supabase-les en de examenopdracht. Zo volgt de code de stijl uit de les: services met `@Service()`, signals, Signal Forms, een proxy en geen RxJS.
2. Ik liet Claude eerst **vragen stellen** over de opdracht, voor er code geschreven werd.
3. Daarna werd alles stap voor stap gebouwd, met **één kleine commit per stap**.
4. Ik startte de API en de app zelf op en testte ze met de verschillende rollen. Ik paste zelf 2 dingen aan, en bij extra reviews van de code kwamen nog 4 fouten boven, die daarna verbeterd werden (zie onderaan).

### Mijn 3 belangrijkste prompts

**1. De startprompt**

> Lees de examenopdracht in bijlage heel goed door. Ik heb ook het lesmateriaal toegevoegd (de Angular 22-cursus deel 1 en 2, de todo-API en de Supabase-les). We moeten een REST API en een Angular-app bouwen met de nieuwste versie van Angular, met services en zonder RxJS, zoals in de les. Stel mij eerst al je vragen voor je begint.

Waarom belangrijk: door het lesmateriaal mee te geven, gebruikt Claude dezelfde patronen als in de cursus (`api()` en `sendJson()`, de cookie-login met `GET /me`, de guard met `await auth.loadMe()`) in plaats van oudere Angular-code met NgModules of RxJS.

**2. De keuze van de database**

> We kunnen XAMPP gebruiken, maar gaat de lesgever dat hebben? Is het niet beter om iets makkelijkers te doen?

Waarom belangrijk: daardoor werd het SQLite, dat in Node 22 ingebouwd zit. De database is een bestand dat bij de eerste start vanzelf aangemaakt en gevuld wordt. De lesgever hoeft dus geen MySQL te installeren of een SQL-script uit te voeren: `npm install` en `npm run dev` is genoeg.

**3. Het volledige examen uitwerken**

> Lees het document zelf grondig en werk het hele examen uit: de rollen, de bedrijfsregels en de README. Werk met kleine commits.

Waarom belangrijk: Claude haalde de rollen en bedrijfsregels zelf uit de opdracht en zette ze om in een datamodel (companies, datacenters, zalen, serverruimtes en een koppeltabel `badge_access` voor "niet elke badgeowner heeft toegang tot alle lokalen"), plus een apart scanner-endpoint met een eigen API-key.

### Waar ik de code van de AI zelf heb aangepast

**1. Het telefoonnummer werd niet gecontroleerd**

- **Bestand:** `badge-api/src/routes/badge-owners.js`, de functie `readOwner()`
- **Probleem:** de AI-code controleerde bij het telefoonnummer enkel de lengte. Je kon er dus van alles in zetten, bv. `abc` of HTML-code zoals `<b>`.
- **Mijn aanpassing:** de server laat nu enkel cijfers, spaties en `+` toe (`/^[+0-9 ]+$/`). Anders antwoordt hij `400` met een duidelijke melding. Leeg blijft toegelaten, want het veld is optioneel. Ik zette de controle op de server en niet enkel in Angular, omdat iemand de API ook rechtstreeks kan aanspreken.

**2. Te weinig badgeowners per pagina**

- **Bestand:** `badge-app/src/app/services/badge-owner-store.ts`, `pageSize`
- **Probleem:** de lijst toonde maar 10 badgeowners per pagina. Security en de NOC bekijken badges van alle companies, en moesten daardoor veel doorklikken.
- **Mijn aanpassing:** `pageSize` van 10 naar 20. De API laat tot 100 rijen per request toe, dus dat kan zonder aanpassing aan de server.

### Fouten in de AI-code, gevonden bij de review en verbeterd

**1. Een gewijzigd e-mailadres werd niet doorgegeven aan de login**

- **Bestand:** `badge-api/src/routes/badge-owners.js`, de route `PUT /badge-owners/:id`
- **Probleem:** een badgeowner kan een login hebben (een rij in `users`). Als een client het e-mailadres van die badgeowner wijzigde, paste de AI-code enkel `badge_owners.email` aan, niet `users.email`. De badgeowner kon daarna niet inloggen met zijn nieuwe adres, terwijl dat wel op zijn badge stond.
- **Aanpassing:** als de badgeowner een `user_id` heeft, wordt in dezelfde transactie ook `users.email` aangepast. Bestaat dat adres al als login, dan geeft de API `409`.

**2. De standaarddatum in het formulier was soms gisteren**

- **Bestand:** `badge-app/src/app/pages/badge-owner-form/badge-owner-form.ts`, de functie `today()`
- **Probleem:** de AI gebruikte `new Date().toISOString()`. Dat geeft de datum in UTC. Tussen middernacht en 1 uur 's nachts (2 uur in de zomer) is het in België al de volgende dag, maar in UTC nog niet. Wie dan een badge aanmaakte, kreeg "geldig vanaf gisteren" als standaardwaarde. De API rekent wel met de Belgische datum (`todayInBelgium()` in `db.js`), dus frontend en backend waren het niet eens.
- **Aanpassing:** `today()` gebruikt nu dezelfde aanpak als de API: `Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels' })`.

**3. Oude badges hielden toegang als een ruimte van company veranderde**

- **Bestand:** `badge-api/src/routes/infra.js`, de route `PUT /rooms/:id`
- **Probleem:** als de superadmin een serverruimte van Acme aan Globex gaf, bleven de rijen in `badge_access` van de Acme-badges gewoon staan. De scanner kijkt naar die koppeling, dus Acme-medewerkers konden daarna binnen in de ruimte van Globex.
- **Aanpassing:** de API weigert nu een wissel van company zolang er nog badges toegang hebben tot die ruimte (`409`, met uitleg). Eerst de toegang weghalen, dan pas de ruimte overzetten. Hernoemen of een ruimte zonder badges verplaatsen blijft gewoon werken.

**4. Mijn controle op het telefoonnummer zat maar op één plaats**

- **Bestand:** `badge-api/src/routes/badge-owners.js`, de route `PATCH /me/badge`
- **Probleem:** mijn eigen aanpassing (enkel cijfers, spaties en `+`) zat in `readOwner()`. Die wordt gebruikt als een beheerder of client een badgeowner aanmaakt of wijzigt. Maar als de badgeowner zelf zijn telefoonnummer aanpaste via `PATCH /me/badge`, werd enkel de lengte gecontroleerd.
- **Aanpassing:** dezelfde controle staat nu ook in `PATCH /me/badge`, zodat de regel overal geldt.

### Wat ik leerde

- AI-code die werkt, is nog geen correcte code. Geen van die fouten gaf een foutmelding, en je ziet ze enkel als je nadenkt over randgevallen (een e-mailadres wijzigen, tijdzones, een ruimte die van company verandert).
- Het loont om de AI eerst lesmateriaal te geven en vragen te laten stellen. Anders krijg je code in een andere stijl dan in de les.
