# Pruefservice Mittelrhein TB - Website + Terminpflege

Moderne Website mit:
- Leistungsdarstellung fuer Arbeitsmittelpruefungen
- Linker Navigationsstruktur auf der Startseite (Desktop) mit responsiver Umstellung auf mobile Link-Leiste
- Waermerem, serviceorientiertem UI-Design fuer die Startseite
- Terminanfrage fuer Kunden
- Geschuetztem Admin-Bereich zur Terminpflege
- Docker-Betrieb mit Caddy (Frontend) + Node API + SQLite

## Projektstruktur

- `frontend/` statische Website inkl. Admin-UI
- `api/` Express-API mit SQLite
- `caddy/Caddyfile` Routing und Auslieferung
- `docker-compose.yml` Container-Orchestrierung

## Frontend Ueberblick

- Startseite (`frontend/index.html`):
  - Linke Seiten-Navigation mit Sprungmarken (`#start`, `#leistungen`, `#ablauf`, `#qualifikation`, `#terminanfrage`)
  - Hero-Bereich mit Prozess- und CTA-Fokus
  - Leistungsraster aus `/api/services`
  - Prozesssektion mit 4 Schritten
  - Terminanfrageformular
- Admin (`frontend/admin.html`):
  - Login und Terminpflege-Workflow fuer interne Nutzung
- Styles (`frontend/styles.css`):
  - Globale Basisstyles fuer alle Seiten
  - Home-spezifische Theme-Overrides unter `body[data-page="home"]`

## Schnellstart

1. `.env` erstellen:

```bash
cp .env.example .env
```

2. Zugangsdaten in `.env` anpassen:
- `SESSION_SECRET`
- `ADMIN_EMAIL`
- `ADMIN_PASSWORD`
- `CADDY_HTTP_PORT` (z. B. `8088`, damit keine Portueberlappung mit anderen Caddy-Instanzen entsteht)
- `SESSION_COOKIE_SECURE` (`false` fuer lokales HTTP, `true` fuer HTTPS-Deployments)

3. Container starten:

```bash
docker compose up --build
```

4. Aufrufen:
- Website: `http://localhost:<CADDY_HTTP_PORT>`
- Admin: `http://localhost:<CADDY_HTTP_PORT>/admin.html`

## API Endpunkte

- `GET /api/health`
- `GET /api/services`
- `POST /api/appointments/request`
- `POST /api/auth/login`
- `GET /api/auth/me`
- `POST /api/auth/logout`
- `GET /api/admin/appointments`
- `PATCH /api/admin/appointments/:id`

## Hinweise

- Die Leistungsliste ist bewusst rechtlich vorsichtig formuliert.
- Konkrete Pruefleistungen duerfen nur angeboten/ausgefuehrt werden, wenn die
  jeweilige Befaehigung/Sachkunde und Rechtsgrundlage nachweisbar ist.
- Impressum und Datenschutz sind als technische Vorlage enthalten und muessen vor
  Live-Betrieb final rechtlich geprueft werden.

## Manuelle Smoke-Checks (UI)

- Startseite laedt mit linker Navigation auf Desktop.
- Sprungmarken aus der linken Navigation scrollen auf die richtigen Abschnitte.
- Auf kleineren Viewports wechselt die Navigation in eine horizontale Link-Leiste.
- Terminanfrage laesst sich absenden (inkl. Pflichtfeld-Validierung).
