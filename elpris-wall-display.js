// =====================================================================
// Shelly Wall Display: visar aktuellt elpris (SE1) i en virtuell Number
// på displayen själv. Hämtar dagens kvartspriser från se.elpris.eu en
// gång per dygn och uppdaterar värdet på varje jämn kvart + 1 s
// (xx:00:01, xx:15:01, xx:30:01, xx:45:01).
//
// Förberedelse: skapa en virtuell Number på displayen (t.ex. id 200),
// sätt enhet till "öre/kWh" eller "kr/kWh", och lägg den som ruta.
// Se README.md.
//
// API-svaret är kompakt (~1 KB):
// { src, via, t0: "YYYY-MM-DDT00:00:00+01:00", s: 900, u: "SEK", raw: 96, p: [pris0, pris1, ...] }
// =====================================================================

// --- Konfiguration ---
let PRICE_API_BASE = "https://se.elpris.eu/api/v1/prices";
let PRICE_ZONE     = "SE1";   // SE1, SE2, SE3 eller SE4
let NUMBER_ID      = 200;     // id på den virtuella Number på displayen
let SHOW_ORE       = true;    // true = öre/kWh (1 decimal), false = kr/kWh (3 decimaler)
let HTTP_TIMEOUT_S = 20;

// --- Påslag och moms (SEK/kWh exkl. moms, sätt 0 om något inte gäller) ---
let ELLEVERANTOR_PASLAG   = 0.0;
let ELCERTIFIKAT          = 0.0;
let OVERFORINGSAVGIFT     = 0.0;
let ELSKATT               = 0.0;
let ELBEREDSKAPSAVGIFT    = 0.0;
let ELSAKERHETSAVGIFT     = 0.0;
let NATOVERVAKNINGSAVGIFT = 0.0;
let VAT_RATE              = 0.25; // 0 = visa utan moms

let VARIABLE_ADDITIONS_EXVAT =
  ELLEVERANTOR_PASLAG + ELCERTIFIKAT + OVERFORINGSAVGIFT + ELSKATT +
  ELBEREDSKAPSAVGIFT + ELSAKERHETSAVGIFT + NATOVERVAKNINGSAVGIFT;

// --- Cache ---
let cachedPrices  = null;
let cachedDateStr = null;
let isFetching    = false;

function pad2(n) { return (n < 10 ? "0" : "") + n; }

function todayStr() {
  let d = new Date();
  return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
}

function buildPriceUrl() {
  let d = new Date();
  return PRICE_API_BASE + "/" + d.getFullYear() + "/" + pad2(d.getMonth() + 1) +
         "-" + pad2(d.getDate()) + "_" + PRICE_ZONE + ".json";
}

// --- Hämta dagens priser ---
function fetchPrices(callback) {
  if (isFetching) { if (callback) callback(false); return; }
  isFetching = true;
  let url = buildPriceUrl();
  print("Hämtar priser från " + url);

  Shelly.call("HTTP.GET", { url: url, timeout: HTTP_TIMEOUT_S }, function (res, err, msg) {
    isFetching = false;
    if (err !== 0 || !res || res.code !== 200) {
      print("Hämtningsfel:", err, msg, res ? res.code : "n/a");
      if (callback) callback(false);
      return;
    }
    let parsed = null;
    try { parsed = JSON.parse(res.body); } catch (e) {
      print("JSON-parsefel:", e);
      if (callback) callback(false);
      return;
    }
    if (!parsed || !parsed.p || !parsed.p.length) {
      print("Oväntat svarsformat.");
      if (callback) callback(false);
      return;
    }
    cachedPrices  = parsed;
    cachedDateStr = todayStr();
    print("Cachade " + parsed.p.length + " priser för " + cachedDateStr);
    if (callback) callback(true);
  });
}

// --- Pris för aktuell kvart ---
function findCurrentPrice() {
  if (!cachedPrices) return null;
  let now  = new Date();
  let sec  = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  let idx  = Math.floor(sec / (cachedPrices.s || 900));
  if (idx < 0 || idx >= cachedPrices.p.length) return null;
  return cachedPrices.p[idx];
}

// --- Skriv till den virtuella Number på displayen ---
function showPrice(spot) {
  let kr = (spot + VARIABLE_ADDITIONS_EXVAT) * (1 + VAT_RATE);
  let value = SHOW_ORE ? Math.round(kr * 1000) / 10 : Math.round(kr * 1000) / 1000;
  Shelly.call("Number.Set", { id: NUMBER_ID, value: value }, function (r, err, msg) {
    if (err !== 0) print("Number.Set misslyckades:", err, msg);
    else print("Spot " + spot + " kr -> visar " + value);
  });
}

function tick() {
  if (cachedDateStr !== todayStr() || !cachedPrices) {
    fetchPrices(function (ok) { if (ok) tick(); });
    return;
  }
  let spot = findCurrentPrice();
  if (typeof spot !== "number") { print("Inget pris för aktuell kvart."); return; }
  showPrice(spot);
}

// --- Schemaläggning på jämna kvartar + 1 s ---
function msUntilNextQuarterPlusOne() {
  let now = new Date();
  let inQuarter = (now.getMinutes() % 15) * 60000 + now.getSeconds() * 1000 + now.getMilliseconds();
  let wait = 15 * 60000 + 1000 - inQuarter;
  return wait > 15 * 60000 + 1000 ? wait - 15 * 60000 : wait;
}

function scheduleNextTick() {
  Timer.set(msUntilNextQuarterPlusOne(), false, function () {
    scheduleNextTick();
    tick();
  });
}

// --- Uppstart: visa priset direkt (till skillnad från moln-skriptet) ---
Timer.set(10 * 1000, false, function () {
  tick();
  scheduleNextTick();
});
