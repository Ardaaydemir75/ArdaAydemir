import express from 'express';
import cookieParser from 'cookie-parser';
import { HttpError } from './src/http.js';
import { authRouter } from './src/auth.js';
import { infraRouter } from './src/routes/infra.js';
import { usersRouter } from './src/routes/users.js';
import { badgeOwnersRouter } from './src/routes/badge-owners.js';
import { scanRouter } from './src/routes/scan.js';
import { logsRouter } from './src/routes/logs.js';
import { db } from './src/db.js';
import { seed } from './src/seed.js';

// Nog geen enkele gebruiker? Dan laden we de testdata, zodat je meteen kan inloggen.
if (db.prepare('SELECT COUNT(*) AS n FROM users').get().n === 0) {
  seed();
  console.log('Lege database: testdata geladen.');
}

const app = express();

app.disable('x-powered-by');                // verklap niet welke server we gebruiken
app.use(express.json({ limit: '20kb' }));   // geen enorme bodies
app.use(cookieParser());

// Geen CORS nodig: Angular praat via de proxy van ng serve (zelfde origin).

app.get('/health', (req, res) => res.json({ status: 'ok' }));

app.use(authRouter);
app.use(scanRouter);
app.use(infraRouter);
app.use(usersRouter);
app.use(badgeOwnersRouter);
app.use(logsRouter);

// Onbekende route
app.use((req, res) => {
  res.status(404).json({ error: `${req.method} ${req.path} bestaat niet` });
});

// Eén plek voor alle fouten. Express 5 vangt ook fouten uit async routes op.
app.use((err, req, res, next) => {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message });
  }
  // Ongeldige JSON in de body
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'De body is geen geldige JSON' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'De body is te groot' });
  }
  // Fouten van de database die de client zelf veroorzaakt
  if (err.code === 'ERR_SQLITE_ERROR') {
    if (err.message.includes('UNIQUE')) {
      return res.status(409).json({ error: 'Dit bestaat al (dubbele waarde)' });
    }
    if (err.message.includes('FOREIGN KEY')) {
      return res.status(409).json({ error: 'Dit kan niet: het verwijst naar iets dat niet bestaat, of het wordt nog gebruikt' });
    }
    if (err.message.includes('CHECK')) {
      return res.status(400).json({ error: 'Deze combinatie van gegevens is niet toegelaten' });
    }
  }

  // Al de rest: details enkel in de terminal, nooit naar de client.
  console.error(err);
  res.status(500).json({ error: 'Er liep iets mis op de server' });
});

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`Badge-API draait op http://localhost:${port}`);
});
