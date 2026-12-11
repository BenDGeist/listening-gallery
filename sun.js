// Where the sun is over Buffalo, NY right now (or at an hour you pass in for testing).
// Solar position follows the standard low-precision astronomical formulas (accurate to a fraction of a degree).
export const BUFFALO = { lat: 42.8864, lon: -78.8784, tz: "America/New_York" };
const rad = Math.PI / 180;

export function sunPosition(date, lat = BUFFALO.lat, lon = BUFFALO.lon) {
  const d = date.valueOf() / 864e5 - 0.5 + 2440588 - 2451545;
  const M = rad * (357.5291 + 0.98560028 * d);
  const C = rad * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
  const L = M + C + rad * 102.9372 + Math.PI;
  const e = rad * 23.4397;
  const dec = Math.asin(Math.sin(L) * Math.sin(e));
  const ra = Math.atan2(Math.sin(L) * Math.cos(e), Math.cos(L));
  const phi = rad * lat;
  const H = rad * (280.16 + 360.9856235 * d) + rad * lon - ra;
  return {
    altitude: Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H)),
    azimuth: Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi)), // from south, west positive
  };
}

function offsetMinutes(date, tz) {
  const name = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "shortOffset" }).formatToParts(date).find((p) => p.type === "timeZoneName").value;
  const m = name.match(/GMT([+-])(\d+)(?::(\d+))?/);
  return m ? (m[1] === "-" ? -1 : 1) * (+m[2] * 60 + +(m[3] || 0)) : 0;
}

// `hour` (e.g. 7.5 for 7:30 am Buffalo time today) is for previewing other times of day.
export function buffaloDate(hour = null) {
  const now = new Date();
  if (hour == null || Number.isNaN(hour)) return now;
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: BUFFALO.tz, year: "numeric", month: "2-digit", day: "2-digit" })
    .formatToParts(now).map((x) => [x.type, x.value]));
  const h = Math.floor(hour), mi = Math.round((hour - h) * 60);
  return new Date(Date.UTC(+p.year, +p.month - 1, +p.day, h, mi) - offsetMinutes(now, BUFFALO.tz) * 60000);
}
export const buffaloClock = (date) => new Intl.DateTimeFormat("en-US", { timeZone: BUFFALO.tz, hour: "numeric", minute: "2-digit" }).format(date).toLowerCase();

// Today's sunrise and sunset in Buffalo (when the sun's top edge crosses the horizon, -0.833°), found by stepping through the day.
export function sunTimes(date) {
  const midnight = buffaloDate(0).valueOf(), alt = (t) => sunPosition(new Date(t)).altitude * 180 / Math.PI + 0.833;
  let rise = null, set = null, prev = alt(midnight);
  for (let t = midnight + 120000; t <= midnight + 864e5; t += 120000) {
    const a = alt(t);
    if (prev < 0 && a >= 0 && rise == null) rise = t;
    if (prev >= 0 && a < 0) set = t;
    prev = a;
  }
  return { sunrise: rise, sunset: set };
}
