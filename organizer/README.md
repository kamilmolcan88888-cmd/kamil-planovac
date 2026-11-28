# Organizer PRO

Evidencia hodín, Stundenzettel a faktúry pre živnostníkov na turnusoch v zahraničí.
Beží pod značkou prehladsk.sk na `organizer.prehladsk.sk`.

## Lokálny vývoj

Potrebuješ Node.js 22+ a Docker.

```bash
cd organizer
cp .env.example .env      # uprav ak treba
npm install
npm run db:up             # PostgreSQL 16 na localhost:5433
npm run dev               # http://localhost:3000
```

Kontrola: http://localhost:3000/api/health → `{"status":"ok","db":"ok",...}`
(keď DB nebeží, vráti 503 `db: unreachable`).

Pred commitom: `npm run check` (lint + typy + testy).

## Kontrola servera (len čítanie)

`scripts/server-check.sh` vypíše porty, Docker kontajnery/siete, voľné miesto a stav Cloudflare/Tailscale.
Nič nemení.

```bash
ssh <user>@100.102.144.92 'bash -s' < scripts/server-check.sh > server-check.txt 2>&1
```

## Roadmap

| Fáza | Obsah | Stav |
|---|---|---|
| 0 | Príprava: skelet, CLAUDE.md, Docker Compose (dev), health-check, kontrola servera | ✅ |
| 1 | Auth + firmy + stavby + evidencia hodín + i18n SK/DE/EN + svetlý/tmavý režim | ⏳ |
| 2 | PDF Stundenzettel | |
| 3 | Faktúry + QR platba + režimy DPH | |
| 4 | Prehľady a kalkulačky | |
| 5 | Paddle (sandbox) + freemium + právne stránky | |
| 6 | Referral + landing page + SEO | |
| 7 | Deploy na mnxserver (deploy.sh, Cloudflare Tunnel, zálohy) | |

Neskôr: PWA offline, iPhone appka (Capacitor) + Apple login, preklady CS/PL/ES, ďalšie moduly.
