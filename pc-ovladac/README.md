# PC Ovládač (Metro / Windows Phone 8 štýl)

Ovládanie PC z mobilu cez prehliadač – vypnutie, reštart, spánok, zamknutie, hlasitosť, médiá.

## Spustenie (Windows)
1. Nainštaluj Python 3 (pri inštalácii zaškrtni „Add to PATH“).
2. Dvojklik na `spustit.bat`.
3. Na mobile (rovnaká Wi-Fi) otvor adresu, ktorú vypíše okno, napr. `http://192.168.1.20:8765`, a zadaj PIN.
4. V Chrome/Safari: „Pridať na plochu“ → beží ako appka na celú obrazovku.

Pri prvom spustení Windows Firewall vypýta povolenie – povoľ pre **súkromné siete**.

**Presná hlasitosť (číslo % + posuvník):** `pip install pycaw comtypes`. Bez toho fungujú tlačidlá +/− a stlmenie.

**Automatický štart s PC:** Win+R → `shell:startup` → vlož tam odkaz na `spustit-skryto.vbs`.

## Nastavenia
- PIN: súbor `pin.txt` (vytvorí sa sám) alebo premenná `OVLADAC_PIN`.
- Port: premenná `OVLADAC_PORT` (predvolene 8765).
- Vypnutie/reštart má 15 s oneskorenie – zelená dlaždica ✕ ho zruší.

Funguje aj na Linuxe (pactl, systemctl, playerctl).
Nevystavuj port do internetu – len v domácej sieti (alebo cez VPN/Tailscale).
