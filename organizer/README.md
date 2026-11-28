# Organizer PRO

Evidencia hodín, Stundenzettel a faktúry pre živnostníkov na turnusoch v zahraničí.
Beží pod značkou prehladsk.sk na `organizer.prehladsk.sk`.

## Lokálny vývoj

Potrebuješ Node.js 22+ a Docker.

```bash
cd organizer
cp .env.example .env      # doplň AUTH_SECRET: npx auth secret
npm install
npm run db:up             # PostgreSQL 16 na localhost:5433
npm run db:migrate        # vytvorí tabuľky
npm run dev               # http://localhost:3000
```

- Health-check: http://localhost:3000/api/health → `{"status":"ok","db":"ok",...}` (bez DB vráti 503).
- Prihlásenie heslom funguje hneď. Odkaz e-mailom: bez `EMAIL_SERVER` sa odkaz vypíše do konzoly servera (`[mail] Magic link for …`).
- Google login: vyplň `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` (redirect URI `http://localhost:3000/api/auth/callback/google`). Bez nich sa tlačidlo Google nezobrazí.
- Jazyky: `/` = slovenčina, `/de/…`, `/en/…`.

Pred commitom: `npm run check` (lint + typy + unit testy).
E2E testy: `npm run build && npm run test:e2e` (potrebujú bežiacu DB s migráciami).

## Ako funguje evidencia hodín

- **Firma** = klient, pre ktorého pracuješ (sadzba, mena, príplatky, logo). **Stavby** patria pod firmu.
- **Časovač:** ŠTART/STOP; prestávka sa pridáva tlačidlami ±15 min pred zastavením. Naraz beží max. jeden.
- **Ručný záznam:** začiatok, koniec (môže byť na druhý deň – nočná zmena), prestávka, poznámka.
- **Priradenie k dňu:** záznam patrí ku dňu, kedy **začal**, v časovom pásme z nastavení (predvolené Europe/Berlin).
- **Nadčasy:** v pracovný deň sa hodiny nad denný limit firmy (súčet všetkých záznamov dňa) počítajú s príplatkom „Nadčas %“.
  Sobota/nedeľa majú vlastný príplatok a nepočítajú sa zároveň ako nadčas.
- **Pohľady:** deň / týždeň (Po–Ne) / turnus (vlastné od–do, predvolene 4 týždne) / mesiac, so súčtami a zárobkom podľa firmy.

## Kontrola servera (len čítanie)

`scripts/server-check.sh` vypíše porty, Docker kontajnery/siete, voľné miesto a stav Cloudflare/Tailscale. Nič nemení.

```bash
ssh <user>@100.102.144.92 'bash -s' < scripts/server-check.sh > server-check.txt 2>&1
```

## Roadmap

| Fáza | Obsah | Stav |
|---|---|---|
| 0 | Príprava: skelet, CLAUDE.md, Docker Compose (dev), health-check, kontrola servera | ✅ |
| 1 | Auth + firmy + stavby + evidencia hodín + i18n SK/DE/EN + svetlý/tmavý režim | ✅ |
| 2 | PDF Stundenzettel | |
| 3 | Faktúry + QR platba + režimy DPH | |
| 4 | Prehľady a kalkulačky | |
| 5 | Paddle (sandbox) + freemium + právne stránky | |
| 6 | Referral + landing page + SEO | |
| 7 | Deploy na mnxserver (deploy.sh, Cloudflare Tunnel, zálohy) | |

Neskôr: PWA offline, iPhone appka (Capacitor) + Apple login, preklady CS/PL/ES, ďalšie moduly.
