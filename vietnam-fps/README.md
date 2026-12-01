# Vietnam Strike

Multiplayer FPS pre mobil (prehliadač), štýl Battlefield Vietnam: **USA vs. NVA**, režim Conquest
(3 kontrolné body, tikety), džungľa s riekou, chatrče, boti dopĺňajú tímy, autoritatívny server.

## Spustenie
```bash
npm install
npm start            # http://localhost:3000   (PORT=8080 npm start pre iný port)
```
Na telefóne otvor `http://<IP-servera>:3000` (rovnaká Wi-Fi). Pre hru cez internet daj server za
reverse proxy / Cloudflare Tunnel (HTTPS → WebSocket funguje automaticky, klient použije `wss://`).

### Docker (domáci server)
```bash
docker build -t vietnam-strike .
docker run -d --restart unless-stopped -p 3000:3000 -e BOTS_PER_TEAM=5 vietnam-strike
```
`BOTS_PER_TEAM` = počet botov na tím (human hráči ich postupne nahrádzajú; 0 = bez botov).

## Ovládanie
- Mobil: ľavý palec = pohyb (plná výchylka = šprint), pravý = obzeranie, červená PAĽBA (prst môžeš ťahať a mieriť), SKOK, NABIŤ, SKÓRE.
- PC: WASD, myš (klik do hry), ĽTM paľba, Medzerník, Shift, R, Tab.

## Architektúra
- `server.mjs` – HTTP + WebSocket, 20 Hz tick, hitscan zásahy na serveri (hlava ×1.8), boti, capture bodov, tikety, kolá.
- `shared/map.js` – deterministická mapa (terén, stromy, budovy, kolízie, lúč) – rovnaký kód na serveri aj klientovi.
- `public/` – klient (Three.js), dotykové ovládanie, HUD, minimapa, zvuky (WebAudio).
- `test/bot-client.mjs` – sieťový test (`PORT=3000 npm test`).

## Nápady na rozšírenie
vozidlá (vrtuľník/džíp), granáty, lag compensation, viac zbraní/tried, ďalšie mapy, účty a rebríček, lobby/izby.
