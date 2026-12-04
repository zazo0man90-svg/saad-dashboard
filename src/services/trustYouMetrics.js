export const HEADERS = ['Hotel', 'RPS', 'Reviews', 'Response Rate', 'Booking.com /10', 'Tripadvisor /5'];
export const TEMPLATE = HEADERS.join(',');

function readRows(raw) {
  const input = raw.replace(/^\uFEFF/, '');
  if (!input.trim() || input.length > 20000) throw new Error('Paste a KPI table of up to 20,000 characters.');
  const separator = input.split(/\r?\n/, 1)[0].includes('\t') ? '\t' : ',';
  const rows = []; let row = [], field = '', quoted = false, closed = false;
  const next = () => { row.push(field.trim()); field = ''; closed = false; };
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (quoted) {
      if (char === '"' && input[i + 1] === '"') { field += '"'; i++; }
      else if (char === '"') { quoted = false; closed = true; }
      else field += char;
    } else if (char === separator) next();
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && input[i + 1] === '\n') i++;
      next(); if (row.some(Boolean)) rows.push(row); row = [];
    } else if (char === '"' && !field && !closed) quoted = true;
    else if (closed || char === '"') throw new Error('The table has a malformed quoted field.');
    else field += char;
  }
  if (quoted) throw new Error('The table has an unclosed quoted field.');
  next(); if (row.some(Boolean)) rows.push(row);
  return rows;
}

export function parseTrustYouSnapshot(raw, through, today) {
  const date = new Date(through + 'T00:00:00Z');
  if (!/^20\d\d-\d\d-\d\d$/.test(through) || !Number.isFinite(date.valueOf()) ||
      date.toISOString().slice(0, 10) !== through || through > today) {
    throw new Error('Enter a valid report end date that is not in the future.');
  }
  const [header, ...lines] = readRows(raw);
  if (header?.length !== HEADERS.length ||
      !HEADERS.every((name, i) => name.toLowerCase() === header[i].toLowerCase())) {
    throw new Error('Use the six column headers shown above, in that order.');
  }
  if (!lines.length || lines.length > 100) throw new Error('Include between 1 and 100 hotel rows.');
  const names = new Set();
  function value(raw, label, row, max, { optional = false, count = false, percent = false } = {}) {
    if (!raw && optional) return null;
    const s = percent ? raw.replace(/\s*%$/, '') : raw;
    const pattern = count ? /^(?:\d+|\d{1,3}(?:,\d{3})+)$/ : /^\d+(?:\.\d+)?$/;
    const n = Number(s.replace(/,/g, ''));
    if (!pattern.test(s) || !Number.isFinite(n) || n > max) {
      throw new Error(`Hotel row ${row}: ${label} must be a number from 0 to ${max}.`);
    }
    return n;
  }
  const hotels = lines.map(([hotel, rps, reviews, responseRate, booking, tripadvisor, ...extra], i) => {
    const nth = i + 1;
    if (!hotel || hotel.length > 120 || /[\r\n]/.test(hotel) || tripadvisor === undefined || extra.length) {
      throw new Error(`Hotel row ${nth}: provide a hotel name and exactly six columns.`);
    }
    const name = hotel.toLowerCase().replace(/\s+/g, ' ');
    if (names.has(name)) throw new Error(`Hotel row ${nth}: duplicate hotel.`);
    names.add(name);
    return {
      hotel, rps: value(rps, 'RPS', nth, 100),
      reviews: value(reviews, 'Reviews', nth, Number.MAX_SAFE_INTEGER, {count: true}),
      responseRate: value(responseRate, 'Response Rate', nth, 100, {optional: true, percent: true}),
      booking: value(booking, 'Booking.com', nth, 10, {optional: true}),
      tripadvisor: value(tripadvisor, 'Tripadvisor', nth, 5, {optional: true})
    };
  });
  return {schemaVersion: 1, source: 'TrustYou CXP Analytics', from: through.slice(0, 4) + '-01-01', through, hotels};
}
