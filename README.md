# Elpris på Shelly Wall Display

Ett Shelly-skript som visar aktuellt elpris (spotpris per kvart) på en Shelly Wall Display.
Skriptet körs direkt på displayen, hämtar dagens priser från [se.elpris.eu](https://se.elpris.eu)
en gång per dygn och skriver priset för aktuell kvart till en virtuell Number-komponent.
Värdet uppdateras på varje jämn kvart + 1 sekund (xx:00:01, xx:15:01, xx:30:01, xx:45:01).

## Krav

- En Shelly Wall Display med firmware som har stöd för skript
- Internetåtkomst från displayen (för den dagliga hämtningen)

## 1. Skapa den virtuella komponenten (måste göras först)

Skriptet skapar **inte** komponenten själv. Den måste finnas innan skriptet startas,
annars misslyckas `Number.Set` och inget visas.

1. Öppna displayens webbgränssnitt (`http://<displayens-ip>`).
2. Gå till **Components** och skapa en ny virtuell komponent.
3. Välj typen **Number**.
4. Ge den ett namn, t.ex. `Elpris`.
5. Sätt enhet till `öre/kWh` (eller `kr/kWh` om du sätter `SHOW_ORE = false`).
6. Sätt min och max så att priset ryms, t.ex. `-1000` och `10000` för öre/kWh.
   Välj gärna visningen **label** så att värdet bara visas och inte kan ändras.
7. Spara och notera komponentens id. Den första virtuella Number får normalt id `200`
   (nyckeln `number:200`).

Komponenten kan också skapas via RPC:

```
http://<displayens-ip>/rpc/Virtual.Add?type="number"&config={"name":"Elpris","min":-1000,"max":10000,"meta":{"ui":{"view":"label","unit":"öre/kWh"}}}
```

Svaret innehåller id:t för den nya komponenten.

## 2. Installera skriptet

1. Gå till **Scripts** i webbgränssnittet och skapa ett nytt skript.
2. Klistra in innehållet i [`elpris-wall-display.js`](elpris-wall-display.js).
3. Ändra konfigurationen överst i skriptet:
   - `PRICE_ZONE`: `SE1`, `SE2`, `SE3` eller `SE4`
   - `NUMBER_ID`: id:t från steg 1 (standard `200`)
   - `SHOW_ORE`: `true` för öre/kWh, `false` för kr/kWh
   - påslag och moms (se nedan)
4. Spara, starta skriptet och slå på **Run on startup**.
5. Kontrollera i skriptloggen att en rad som `Spot 1.18139 kr -> visar 147.7` dyker upp.

## 3. Lägg komponenten på hemskärmen

Håll inne en ruta på displayens hemskärm och lägg till den virtuella komponenten `Elpris` som ruta.

## Påslag och moms

Priserna från API:et är rena spotpriser **utan** moms, påslag, elcertifikat, elskatt och nätavgifter.
Vill du visa vad du faktiskt betalar fyller du i dina egna värden (SEK/kWh **exkl. moms**) i skriptet:

| Variabel | Vad |
| --- | --- |
| `ELLEVERANTOR_PASLAG` | Elhandlarens påslag |
| `ELCERTIFIKAT` | Avgift för elcertifikat |
| `OVERFORINGSAVGIFT` | Nätbolagets rörliga överföringsavgift |
| `ELSKATT` | Energiskatt |
| `ELBEREDSKAPSAVGIFT`, `ELSAKERHETSAVGIFT`, `NATOVERVAKNINGSAVGIFT` | Statliga avgifter |
| `VAT_RATE` | Moms, `0.25` = 25 %. Sätt `0` för att visa utan moms |

Exempel: ett påslag på 8,5 öre/kWh skrivs som `0.085`.

Slutpriset räknas som `(spotpris + summan av påslag) × (1 + VAT_RATE)`.

## Kända begränsningar

- **Sommartid/vintertid:** priset för aktuell kvart räknas fram från displayens lokala klocka
  (sekunder sedan midnatt / 900). De dygn då klockan ställs om har API:et 92 eller 100 poster,
  och priset blir då en timme fel efter kl. 03.
- Displayen måste ha rätt tidszon inställd.

## Datakälla

Priserna hämtas från [se.elpris.eu](https://se.elpris.eu). Data kommer ursprungligen från ENTSO-E
och kan avvika något från officiella priser.

## Licens

[MIT](LICENSE)
