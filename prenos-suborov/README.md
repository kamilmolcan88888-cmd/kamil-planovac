# Prenos súborov iPhone ↔ Windows PC

Posielanie fotiek a súborov medzi iPhonom a PC priamo cez domácu Wi-Fi.
Bez cloudu, bez appky v mobile, bez kábla.

## Spustenie

1. Na PC maj nainštalovaný Python 3 (Microsoft Store → „Python 3“).
2. Dvojklik na `SPUSTIT.bat`. Otvorí sa stránka s QR kódom.
3. Pri prvom spustení Windows zobrazí okno brány firewall – povoľ prístup pre **súkromné siete**.
4. Na iPhone naskenuj QR kód fotoaparátom (rovnaká Wi-Fi ako PC).
5. V Safari daj Zdieľať → **Pridať na plochu** – nabudúce stačí ťuknúť na ikonu.

## Používanie

- **iPhone → PC:** „Poslať fotky / súbory“ → vyber z Knižnice fotiek alebo zo Súborov.
  Uložia sa do priečinka `Prenos` vedľa programu.
- **PC → iPhone:** súbor skopíruj do priečinka `Prenos` (alebo ho pretiahni na stránku).
  Na iPhone sa objaví v zozname → „Stiahnuť“ (ide do Súbory/Stiahnuté), alebo
  „Otvoriť“ a pri fotke podržať prst → „Uložiť do Fotiek“.

## Poznámky

- Program musí na PC bežať (okno konzoly nechaj otvorené).
- Odkaz obsahuje tajný kľúč – bez neho sa nikto iný v sieti k súborom nedostane.
  Nový kľúč: zmaž `prenos_config.json` a znova naskenuj QR.
- Ak sa PC zmení IP adresa (router), ikona na iPhone prestane fungovať – naskenuj QR znova,
  alebo nastav PC v routri pevnú IP.
- Používaj len na domácej/dôveryhodnej sieti; prenos nie je šifrovaný (HTTP).
