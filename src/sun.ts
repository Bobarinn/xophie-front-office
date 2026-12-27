// All angles in degrees at the public boundary. The sky uses the NOAA solar
// equations (https://gml.noaa.gov/grad/solcalc/solareqns.PDF).
export const hours = ['06:30', '09:00', '12:30', '17:30', '19:30', '23:00'] as const;
export const comparison = { date: '2026-03-20', latitude: 32, longitude: -78.5, utcOffset: -5 };
export interface SolarDay {
  date: string;
  latitude: number;
  longitude: number;
  utcOffset: number;
}
const rad = Math.PI / 180;
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
export const smooth = (x: number, lo: number, hi: number) => {
  const t = clamp((x - lo) / (hi - lo), 0, 1);
  return t * t * (3 - 2 * t);
};
export function parseTime(input: string | null) {
  if (!input || !/^([01]\d|2[0-3]):[0-5]\d$/.test(input)) return null;
  return Number(input.slice(0, 2)) * 60 + Number(input.slice(3));
}
const pad = (n: number) => String(n).padStart(2, '0');
export function clock(minutes: number) {
  return pad(Math.floor(minutes / 60)) + ':' + pad(Math.floor(minutes % 60));
}
export function localMinutes(now: Date) {
  return now.getHours() * 60 + now.getMinutes() + (now.getSeconds() + now.getMilliseconds() / 1000) / 60;
}
export function solarDay(args: URLSearchParams, now: Date, minutes: number): SolarDay {
  const fixed = args.has('review');
  const raw = args.get('date');
  const valid =
    raw &&
    /^\d{4}-\d\d-\d\d$/.test(raw) &&
    Number.isFinite(Date.parse(raw)) &&
    new Date(raw).toISOString().slice(0, 10) === raw;
  const date = valid
    ? raw
    : fixed
      ? comparison.date
      : now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
  const [year, month, day] = date.split('-').map(Number);
  const read = (param: string, fallback: number, lo: number, hi: number) => {
    const value = args.get(param)?.trim();
    return value && Number.isFinite(Number(value)) && +value >= lo && +value <= hi ? +value : fallback;
  };
  const offset = -new Date(year, month - 1, day, 0, Math.floor(minutes)).getTimezoneOffset() / 60;
  const utcOffset = read('tz', fixed ? comparison.utcOffset : offset, -12, 14);
  // The clock supplies a zone, never precise location. Use the standard
  // meridian, keeping a summer clock advance distinct from a location change.
  const standard =
    -Math.max(new Date(year, 0, 15).getTimezoneOffset(), new Date(year, 6, 15).getTimezoneOffset()) / 60;
  const meridian = fixed
    ? comparison.longitude
    : (((args.has('tz') ? utcOffset : standard) * 15 + 540) % 360) - 180;
  return {
    date,
    latitude: read('lat', 32, -90, 90),
    longitude: read('lon', meridian, -180, 180),
    utcOffset,
  };
}

export function solarPosition(day: SolarDay, minutes: number) {
  const { latitude, longitude, utcOffset, date } = day;
  const year = Number(date.slice(0, 4));
  const jan1 = Date.UTC(year, 0, 1);
  const yearDays = (Date.UTC(year + 1, 0, 1) - jan1) / 86400000;
  const fraction = (Date.parse(date) - jan1) / 86400000 + (minutes - 720) / 1440;
  const g = (2 * Math.PI * fraction) / yearDays;
  const { cos, sin, asin, atan2 } = Math;
  const eq =
    229.18 *
    (0.000075 + 0.001868 * cos(g) - 0.032077 * sin(g) - 0.014615 * cos(2 * g) - 0.040849 * sin(2 * g));
  const dec =
    0.006918 -
    0.399912 * cos(g) +
    0.070257 * sin(g) -
    0.006758 * cos(2 * g) +
    0.000907 * sin(2 * g) -
    0.002697 * cos(3 * g) +
    0.00148 * sin(3 * g);
  const noon = 720 - eq - 4 * longitude + 60 * utcOffset;
  const ha = ((minutes - noon) * rad) / 4;
  const phi = latitude * rad;
  const south = sin(phi) * cos(dec) * cos(ha) - cos(phi) * sin(dec);
  const up = sin(phi) * sin(dec) + cos(phi) * cos(dec) * cos(ha);
  const west = cos(dec) * sin(ha);
  const elevation = asin(clamp(up, -1, 1)) / rad;
  const azimuth = (atan2(-west, -south) / rad + 360) % 360;
  return { south, up, west, elevation, azimuth, noon };
}
export type Sun = ReturnType<typeof solarPosition>;

// A 4 m room receives very little direct light at steep or grazing angles.
// Preserve east/west, noon and sunset, but pull the beam toward the window
// normal for the hero. The astronomical vector still drives sky and exposure.
export function incidentDirection(s: Sun, exact: boolean): [number, number, number] {
  if (exact) return [s.south, s.up, s.west];
  const slope = Math.max(0, s.up);
  const crossing = smooth(s.west, -0.55, 0.55);
  const grazing = 1 - smooth(slope, 0, 0.58);
  return [
    1,
    0.69 * slope +
      0.046 * smooth(slope, 0, 0.12) +
      0.066 * Math.max(s.south, 0) +
      (0.116 - 0.054 * crossing) * grazing,
    s.west * (0.373 + 0.08 * crossing + 0.036 * grazing),
  ];
}
