# badge-app

De Angular 22-frontend van BadgeControl. Zie de [README in de hoofdmap](../README.md) om alles op te starten.

```bash
npm install
npm start     # http://localhost:4200, met een proxy van /api naar http://localhost:3000
npm run build
```

## Structuur

```
src/app/
  services/     api.ts (de enige plek met fetch), auth.ts en de stores per onderwerp (signals, geen RxJS)
  models/       interfaces voor de data van de API
  guards/       auth-guard.ts: ingelogd? en heeft de gebruiker de juiste rol?
  pages/        één map per pagina (login, dashboard, badge-owners, ...)
  components/   herbruikbare componenten (status-badge)
```
