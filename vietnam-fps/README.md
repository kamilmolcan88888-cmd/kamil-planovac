# Vietnam Strike

Multiplayer FPS pre mobil (prehliadač), štýl Battlefield Vietnam: **USA vs. NVA**, režim Conquest
(3 kontrolné body, tikety), džungľa s riekou, chatrče, boti dopĺňajú tímy, autoritatívny server.

## Spustenie
```bash
npm install
npm start            # http://localhost:3000   (PORT=8080 npm start pre iný port)
# kamaráti na rovnakej sieti: http://<IP-servera>:3000 → Multiplayer → Pripojiť sa kódom
```
Na telefóne otvor `http://<IP-servera>:3000` (rovnaká Wi-Fi). Pre hru cez internet daj server za
reverse proxy / Cloudflare Tunnel (HTTPS → WebSocket funguje automaticky, klient použije `wss://`).

### Hranie cez domácu WiFi
1. Na PC/serveri doma: `npm install && npm start` (Windows: dvojklik na `start-wifi.bat`). Server vypíše adresy, napr. `http://192.168.1.20:3000`.
2. Mobily/PC na rovnakej WiFi otvoria túto adresu v prehliadači → Multiplayer. Jeden vytvorí hru, ostatní zadajú kód. Menu aj pauza zobrazujú adresu pre kamarátov.
3. Ak nefunguje, povoľ port 3000 vo firewalle (Windows: *Povoliť aplikáciu → Node.js* v privátnej sieti).
4. Voliteľne HTTPS (niektoré prehliadače vyžadujú zabezpečené spojenie pre ovládač/schránku): `sh scripts/make-cert.sh && npm start` a otvor `https://<IP>:3000` (potvrď upozornenie o certifikáte).

### Hranie cez GitHub (bez vlastného servera)
GitHub Pages hosťuje len statické stránky, multiplayer potrebuje bežiaci Node server. Dve možnosti:
1. **GitHub Codespaces** (najrýchlejšie): *Code → Codespaces → Create codespace on `claude/focused-fermi-3b5hut`*. Server sa spustí sám. V paneli **Ports** klikni pravým na port 3000 → *Port Visibility → Public* a pošli kamarátom adresu portu. Hra beží, kým je codespace zapnutý.
2. **Render.com** (stále online, zadarmo): *New → Blueprint* a vyber tento repozitár (`render.yaml`). Dostaneš trvalú adresu `https://…onrender.com`; free plán po nečinnosti zaspí a prvé načítanie trvá ~1 min.

### Docker (domáci server)
```bash
docker build -t vietnam-strike .
docker run -d --restart unless-stopped -p 3000:3000 -e MAX_ROOMS=30 vietnam-strike
```
Počet botov sa volí pri vytváraní hry (0–8 na tím; ľudia ich postupne nahrádzajú).

## Menu, miestnosti a nastavenia
- **Multiplayer:** *Vytvoriť hru* (mapa, počet botov na tím, trieda) → dostaneš 4-znakový kód. Kamaráti dajú *Pripojiť sa kódom*. Kód je v hre pod tabuľkou tiketov aj v pauze (kopírovanie). Miestnosť zanikne 30 s po odchode posledného hráča (max. 16 ľudí, `MAX_ROOMS` obmedzuje počet hier).
- **Nastavenia:** Zvuk a titulky (hlasitosti, titulky so smerom a vzdialenosťou zvukov), Video (kvalita, FOV, kroviny, FPS, celá obrazovka), Ovládanie (citlivosť, invert Y, veľkosť dotykových tlačidiel, ovládač: citlivosť, mŕtva zóna, vibrácie).
- **Ovládač PS4 / Xbox (Bluetooth alebo USB):** Gamepad API (štandardné mapovanie) – pohyb, mierenie, paľba, vozidlá, menu aj pauza. Spáruj ho v systéme a stlač ľubovoľné tlačidlo. Zoznam tlačidiel je v Nastaveniach → Ovládanie.
- **Pauza** (☰ / Esc / P / Options): pokračovať, nastavenia, kód hry, opustiť hru. **Exit** – prehliadač nedovolí zavrieť kartu, preto sa zobrazí rozlúčková obrazovka.

## Balistika a ničenie budov
- Každý náboj je **skutočný projektil**: úsťová rýchlosť, čas letu, pokles dráhy (gravitácia), odpor vzduchu, zameranie na „zero“ vzdialenosť. Zbrane sa líšia nábojom, doletom, poklesom škody, rozptylom (v pohybe a pri dávke sa zhoršuje), škodou na hlavu a **prienikom stenami** (odstrelovač a guľomet prestrelia drevené steny, betón nie).
- Zásahy do stien nechávajú **diery**. Každá strana budovy má „životy“ – po ~1,5–3 zásobníkoch (podľa materiálu a zbrane) sa **celá stena zrúti na tehly**, ktoré zostanú ležať. Po zrútení 2 stien spadne aj strecha. Bomby, kanón a granáty búrajú steny rýchlejšie. Nové kolo obnoví budovy.

## Vozidlá: redukcia a lietadlá
- **Redukcia (R, tlačidlo RED, X/□ na ovládači):** nižšia rýchlosť, ale veľký ťah – vozidlo prejde blatom bez zaborenia a pomôže aj von z blata.
- **Stíhačky** (F-4 pre USA, MiG-21 pre NVA, na dráhe pri základni; v Paríži, džungli a púšti):
  - **Riadenie:** plyn W/S (ľavá páčka hore/dole), myš / pravá páčka = výškovka a krídelká, A/D smerovka, šípky ako náhrada za myš.
  - **Zbrane:** LMB / RT = delo 20 mm, **R / LB = raketa** (12 ks, dopady ničia steny a vozidlá), **G / RB / BOMBA = bomba** (4 ks).
  - **Boost** (Shift / LT / tlačidlo BOOST): 6 s po-spaľovania, potom 8 s zotavenie. **Brzda** (Medzerník): vzduchová brzda a kolesá.
  - **Asistent letu** (T alebo v Nastaveniach): drží sklon, stabilizuje náklon, pomáha pri rotácii pri štarte. Bez neho je let „surový“.
  - **HUD:** umelý horizont so sklonovým rebríčkom, rýchlosť, výška, G, plyn, zameriavač dela a **bod dopadu bomby**, varovanie pred stall-om.
  - **Pristátie a dopĺňanie:** rozbeh ~40 m/s, pod ~30 m/s prepadne. Tvrdé pristátie ho zničí. Po státí 3 s na zemi pri základni sa doplní munícia a trochu opraví trup.
- **Vrtuľník:** rotor sa rozbieha ~4 s, Medzerník/C alebo ▲▼ = stúpanie/klesanie (bez vstupu visí na mieste), W/S a A/D = náklon (pohyb), myš / pravá páčka / Q-E = otáčanie.

## Kompatibilita prehliadačov a mobilov
- **Dotyk:** Pointer Events (viac prstov naraz, zachytenie ukazovateľa, `pointercancel`), bez závislosti na jednom prehliadači. Prerušené dotyky, strata fokusu a prepnutie aplikácie uvoľnia všetky vstupy; na mobile sa hra pri odchode z karty pozastaví.
- **Úprava ovládania:** Nastavenia → Ovládanie → *Upraviť rozloženie tlačidiel* – ťahaním presun, tlačidlami +/− alebo dvoma prstami zmena veľkosti, uloží sa.
- **iPhone:** bezpečné zóny (`env(safe-area-inset-*)`, Dynamic Island, home indikátor), `100dvh`, zákaz gumovania/zoomu stránky, odomknutie zvuku prvým dotykom. iPhone Safari nepodporuje celú obrazovku pre web – použi *Zdieľať → Pridať na plochu* (spustí sa bez líšt).
- **Výkon:** limit FPS (30/45/60), automatické znižovanie rozlíšenia pri poklese FPS, v menu 30 FPS, minimapa 20 Hz.
- **Odolnosť:** kontrola WebGL 2 s hlásením, obnova po strate grafického kontextu, úložisko so zálohou v pamäti (súkromný režim Safari), kopírovanie kódu aj bez Clipboard API, celá obrazovka s `webkit` predponou.
- Hra je navrhnutá **na šírku**; na výšku zobrazí výzvu na otočenie.
- `?safe=hore,vpravo,dole,vľavo` (px) simuluje bezpečné zóny, `?touch=1` vynúti dotykové ovládanie (ladenie na PC).

## Postavy (NPC), veľká mapa a navigácia
- **Mapa Topoľčany** (malé mesto, vymyslené rozloženie s miestnymi názvami): námestie, kostol s vežou, radnica, pivovar s komínom, železničná stanica, sídlisko, krčma, rieka Nitra s mostom.
- **7 postáv**, s ktorými sa dá rozprávať (E / tlačidlo HOVOR / D-pad ▲): Starosta a Výpravca nastavia navigačný bod na neobsadený cieľ, Lekárka doplní život, Zbrojár náboje a granáty (raz za 8 s), ostatní rozprávajú.
- **Veľká mapa** (M / tlačidlo MAPA / D-pad ▼) na všetkých mapách: ťuknutím nastavíš waypoint, opätovným ťuknutím ho zrušíš. **Navigačná šípka** hore ukazuje smer a vzdialenosť, v teréne svieti žltý stĺp, na minimape kosoštvorec.

## Mapy
- **Normandia (vylodenie):** more, pláž s protitankovými ježkami, betónový múr, útesy so zárezmi, bunkre, kamenná dedina, kostol a živé ploty. Tímy: Spojenci proti Nemecku. Bez lietadiel.
- **Paríž – obliehanie (vymyslená):** Eiffelova veža v strede obrany, Seina s mostami, mesto s poschodovými budovami, ruiny, barikády. Tímy: Obrancovia proti Obliehateľom.
- **Džungľa:** 3 rieky, kopce, 15 budov (domy, betónové objekty – s dverami a oknami, dá sa ísť dnu), husté stromy a kroviny.
- **Púšť:** duny, planiny (mesas), oáza s jazerom, vádí, adobe dedina, pevnosť a ruiny, palmy, kaktusy, skaly, uschnuté stromy.

## Novinky: zbrane, triedy, vozidlá
- **4 triedy** (výber v menu aj po smrti): Útočník (M16 / AK-47), Odstrelovač (zoom), Ženista (brokovnica), Podpora (samopal) + pištoľ a 2 granáty.
- **Reálne 3D modely zbraní** (Quaternius, CC0) a tank (CC0) – pozri `CREDITS.md`.
- **Vozidlá s viacerými sedadlami**: Jeep M151 (4 miesta + guľomet), vrtuľník UH-1 (6 miest, 3 guľomety), tank (kanón + guľomet + 2 jazdci na korbe). Prvý nastúpený je vodič, ďalší sadajú ako posádka (SEDADLO prepína miesto).
- Vozidlá sa dajú ničiť (guľomety, granáty, kanón), po 30 s sa obnovia na základni; prázdne sa po minúte vrátia.

## Fyzika vozidiel
- Motor → otáčky kolies → trakcia podľa povrchu (pevná zem, tráva, piesok, blato, voda) → rýchlosť. Kolesá sa točia podľa motora, takže na mieste v blate prešmykujú a lietajú hrudy.
- Drift (bočný šmyk), ručná brzda (Medzerník / BRZDA), náklon karosérie pri brzdení a zákrutách, odpruženie, preskoky na hrboloch, zosuvy na svahoch.
- **Blato** (brehy riek, mokrade, ryžoviská – na mape tmavohnedé škvrny): vozidlo sa pri pomalej jazde a prešmykovaní zaborí; zaboriť sa vie aj tank (pomalšie). Von pomôže rozbeh, alebo striedavo cúvať a pridať plyn (hojdanie).
- Pásy tanku sa pohybujú, na HUD je rýchlosť a stav zaborenia.

## Ovládanie
- Mobil: ľavý palec = pohyb (plná výchylka = šprint), pravý = obzeranie, červená PAĽBA (prst môžeš ťahať a mieriť), SKOK, NABIŤ, GRANÁT, ZBRAŇ (puška/pištoľ), ZOOM, NASTÚP/VYSTÚP, SEDADLO, ▲▼ (vrtuľník), SKÓRE.
- PC: WASD, myš (klik do hry), ĽTM paľba, PTM zoom, Medzerník skok/stúpanie, Shift, R, G granát, 1/2 zbraň, F nastúpiť/vystúpiť, V sedadlo, C klesať, Tab.
- Vo vozidle: WASD / ľavý palec riadi, myš/pravý palec otáča kameru (veža tanku a vrtuľník sledujú smer pohľadu).

## Architektúra
- `server.mjs` – HTTP + WebSocket, **miestnosti s kódom**, 20 Hz tick, hitscan zásahy na serveri (hlava ×1.8), boti, capture bodov, tikety, kolá.
- `shared/map.js` – generátor máp (džungľa, púšť): terén, rieky, jazerá, kopce, budovy, vegetácia, kolízie, lúč – rovnaký kód na serveri aj klientovi.
- `public/` – klient (Three.js), dotykové ovládanie, HUD, minimapa, zvuky (WebAudio).
- `shared/defs.js` – zbrane, triedy, vozidlá a sedadlá (server aj klient).
- `public/ui.js`, `settings.js`, `pad.js` – menu, nastavenia (localStorage), ovládač.
- `public/models.js` – načítanie modelov zbraní/tanku a procedurálny jeep + vrtuľník.
- `test/` – sieťové testy (`bot-client.mjs`, `vehicle-test.mjs`).

## Nápady na rozšírenie
boti vo vozidlách, lag compensation, nasadzovanie opravárskych/zdravotných nástrojov, ďalšie mapy, účty a rebríček, lobby/izby, vlastné GLB modely jeepu a vrtuľníka.
