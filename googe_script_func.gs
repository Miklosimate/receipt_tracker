// IDE ÍRD BE A SAJÁT TÁBLÁZATOD ID-JÁT
// pl. https://docs.google.com/spreadsheets/d/THIS_IS_THE_ID/edit
const SHEET_ID = 'THIS_IS_THE_ID';

function getSheet_() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const sheet = ss.getSheetByName('Receipts') || ss.getSheets()[0];
  return sheet;
}

// GET – csak teszt, hogy működik-e az URL
function doGet(e) {
  const sheet = getSheet_();
  sheet.appendRow([new Date(), 'GET hívás érkezett']);
  return ContentService.createTextOutput('HELLO GET');
}

// POST – ezt hívja majd az iPhone Shortcut

function doPost(e) {
  const sheet = getSheet_();

  // 1) JSON: {"raw":"..."}
  const bodyText = e.postData ? e.postData.contents : '';
  let payload;
  try {
    payload = JSON.parse(bodyText);
  } catch (err) {
    payload = { raw: bodyText };
  }
  const raw = payload.raw || '';

  if (!raw) {
    sheet.appendRow(['NO RAW TEXT']);
    return ContentService.createTextOutput('NO RAW');
  }

  // 2) Sorokra bontás
  const lines = raw
    .replace(/\r/g, '')
    .split('\n')
    .map(l => l.trim())
    .filter(l => l.length > 0);

  const nyugtaRe = /(NYUGTA|NUGTA|NYGTA)/i;
  const osszesenRe = /(ÖSSZESEN|OSSZESEN|ÖSSZES|OSSZES)/i;
  const reszosszesenRe = /(RÉSZÖSSZESEN|RESZÖSSZESEN|RESZOSSZESEN)/i;

  // 3) Bolt azonosítása
  const storeLine = lines.find(l => /(spar|aldi)/i.test(l)) || '';
  let store = '';
  if (/spar/i.test(storeLine)) store = 'spar';
  else if (/aldi/i.test(storeLine)) store = 'aldi';
  else store = storeLine || 'other';

  // 4) Vétel dátuma (yyyy.MM.dd)
  // pl. "2025.11.27:", "2025. 10.28.", "2025.11.30 18:24"
  const dateMatch = raw.match(/(\d{4}\.\s?\d{2}\.\d{2})[.:]?\s*(\d{2}:\d{2})?/);
  let purchaseDate = '';
  if (dateMatch) {
    purchaseDate = dateMatch[1].replace(/\s/g, ''); // 2025. 10.28. -> 2025.10.28
  }

  let rows = [];

  // ------------------------------------------------------
  // 5) ALDI – külön névblokk és árblokk (ez már most is működött)
  // ------------------------------------------------------
  if (store === 'aldi') {
    const nyIndex = lines.findIndex(l => nyugtaRe.test(l));
    const reszIndex = lines.findIndex(l => reszosszesenRe.test(l));
    const nameLines =
      nyIndex !== -1 && reszIndex !== -1 && reszIndex > nyIndex
        ? lines.slice(nyIndex + 1, reszIndex)
        : [];

    const names = [];
    let current = '';

    nameLines.forEach(line => {
      if (reszosszesenRe.test(line)) return;

      const startMatch = line.match(/^([A-Z0-9]{3})\s+(.+)$/);
      if (startMatch) {
        if (current) names.push(current.trim());
        current = startMatch[2];          // kód nélkül
      } else if (/^[A-Z0-9]{3}$/.test(line)) {
        // önálló kód – kihagyjuk
      } else if (!/[:]/.test(line)) {
        if (current) current += ' ' + line;
        else current = line;
      }
    });
    if (current) names.push(current.trim());

    // Árak blokk – "ÖSSZEG/AMOUNT" vagy "BANKKÁRTYA" után
    let priceStart = lines.findIndex(l => /^ÖSSZEG(?:\/AMOUNT)?[: ]?/i.test(l));
    if (priceStart === -1) {
      priceStart = lines.findIndex(l => /BANKKÁRTYA[:]?/i.test(l));
    }

    const prices = [];
    if (priceStart !== -1) {
      for (let i = priceStart + 1; i < lines.length; i++) {
        const ln = lines[i];
        const numMatch = ln.match(/^(\d[\d ]*)\s*(Ft)?$/i);
        if (!numMatch) break;
        const val = parseInt(numMatch[1].replace(/\s/g, ''), 10);
        prices.push(val);
        if (prices.length >= names.length) break;
      }
    }

    const count = Math.min(names.length, prices.length);
    for (let i = 0; i < count; i++) {
      const name = names[i];
      const priceNumber = prices[i];
      rows.push([
        purchaseDate,
        name,
        1,
        store,
        priceNumber,
        priceNumber
      ]);
    }
  }

  // ------------------------------------------------------
  // 6) MINDEN MÁS BOLT (SPAR, RESERVED, stb.)
  //    Névblokk: NYUGTA..ÖSSZESEN
  //    Árblokk: ÖSSZESEN utáni numerikus sorok
  // ------------------------------------------------------
  if (store !== 'aldi') {
    const nyIndex = lines.findIndex(l => nyugtaRe.test(l));
    const osszIndex = lines.findIndex(l => osszesenRe.test(l));

    const nameLines =
      nyIndex !== -1 && osszIndex !== -1 && osszIndex > nyIndex
        ? lines.slice(nyIndex + 1, osszIndex)
        : [];

    const names = [];
    let current = '';

    nameLines.forEach(line => {
      // olyan sor, ami "kód + név": C00 / E00 / B00 / stb.
      const startMatch = line.match(/^([A-Z0-9]{3})\s+(.+)$/);
      if (startMatch) {
        if (current) names.push(current.trim());
        current = startMatch[2];
      } else if (/^[A-Z0-9]{3}$/.test(line)) {
        // csak kód – kihagyjuk
      } else if (!/[:]/.test(line)) {
        // folytató sor, ha lenne több soros név
        if (current) current += ' ' + line;
        else current = line;
      }
    });
    if (current) names.push(current.trim());

    // Árak: ÖSSZESEN után jövő tiszta szám sorok
    const prices = [];
    if (osszIndex !== -1) {
      for (let i = osszIndex + 1; i < lines.length; i++) {
        const ln = lines[i];
        const numMatch = ln.match(/^(\d[\d ]*)\s*(Ft)?$/i);
        if (!numMatch) break;            // amint nem szám, megállunk
        const val = parseInt(numMatch[1].replace(/\s/g, ''), 10);
        prices.push(val);
        // ha túl sok ár lenne, úgyis csak min(name, price)-ig párosítunk
      }
    }

    const count = Math.min(names.length, prices.length);
    for (let i = 0; i < count; i++) {
      const name = names[i];
      const priceNumber = prices[i];
      rows.push([
        purchaseDate,
        name,
        1,
        store,
        priceNumber,
        priceNumber
      ]);
    }
  }

  // ------------------------------------------------------
  // 7) Ha semmi nem jött össze → debug sor
  // ------------------------------------------------------
  if (rows.length === 0) {
    sheet.appendRow([purchaseDate || 'NO DATE', store || 'NO STORE', 'NO ITEMS', raw]);
  } else {
    const startRow = sheet.getLastRow() + 1;
    sheet.getRange(startRow, 1, rows.length, rows[0].length).setValues(rows);
  }

  return ContentService.createTextOutput('OK');
}