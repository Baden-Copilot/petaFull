import { findRegencyById, getProvinceById } from '../data/indonesiaRegion';
import { strictDaerahId, strictWilayahId } from '../data/regionMaster';
import { findPolda, findPolres } from '../sotk/masterFilter';
import type { PoldaItem, PolresItem } from '../types';

/** Batas kasar wilayah Indonesia. Utara paling jauh sekitar 6° (Sabang). */
const LAT_MIN = -11.2;
const LAT_MAX = 6.2;
const LNG_MIN = 94.5;
const LNG_MAX = 141.5;

/** Koordinat pengisi yang dipakai form/mapper saat GPS belum diisi. */
const FILLERS: Array<[number, number]> = [
  [-6.2, 106.8],
  [-6.2088, 106.8456],
  [-6.2185, 106.8174],
  [-6.2238, 106.8315],
];

export type GpsPoint = { lat: number; lng: number };

function num(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value.trim());
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function inside(lat: number, lng: number): boolean {
  return lat >= LAT_MIN && lat <= LAT_MAX && lng >= LNG_MIN && lng <= LNG_MAX;
}

export function isFillerGps(lat: number, lng: number): boolean {
  return FILLERS.some(([a, b]) => Math.abs(lat - a) < 0.0002 && Math.abs(lng - b) < 0.0002);
}

/** Titik yang benar-benar disimpan form. Koordinat pengisi tidak dipakai sebagai lokasi hasil. */
export function formGps(item: { lat?: unknown; lng?: unknown }): GpsPoint | null {
  const own = normalizeGps(item.lat, item.lng);
  if (!own || isFillerGps(own.lat, own.lng)) return null;
  return own;
}

/** Kode atau nama menjadi pasangan lat/lng di Indonesia. Menukar sumbu bila terbalik, dan membalik tanda lintang yang tersimpan positif untuk pulau di selatan. */
export function normalizeGps(latRaw: unknown, lngRaw: unknown): GpsPoint | null {
  let lat = num(latRaw);
  let lng = num(lngRaw);
  if (lat == null || lng == null) return null;
  if (lat === 0 && lng === 0) return null;
  if (!inside(lat, lng) && inside(lng, lat)) {
    const swapped = lat;
    lat = lng;
    lng = swapped;
  }
  if (!inside(lat, lng) && lat > LAT_MAX && lat <= 11 && inside(-lat, lng)) {
    lat = -lat;
  }
  if (!inside(lat, lng)) return null;
  return { lat, lng };
}

/** Ambil pasangan lat/lng dari teks koordinat, termasuk "lat lng" tanpa koma. */
export function parseCoordinateText(raw: unknown): GpsPoint | null {
  if (typeof raw !== 'string') return null;
  const text = raw.trim();
  if (!text) return null;
  const parts = text.split(/[,;/]/).map((part) => part.trim()).filter(Boolean);
  if (parts.length >= 2) {
    const pair = normalizeGps(parts[0], parts[1]);
    if (pair) return pair;
  }
  const nums = text.match(/-?\d+(?:\.\d+)?/g);
  if (!nums || nums.length < 2) return null;
  return normalizeGps(nums[0], nums[1]);
}

export function distanceKm(a: GpsPoint, b: GpsPoint): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/** GPS master kab/kota, lalu provinsi, lalu pusat BPS bila baris master belum punya koordinat. */
export function territoryGps(
  idWilayah: unknown,
  idDaerah: unknown,
  polresList: PolresItem[],
  poldaList: PoldaItem[],
): GpsPoint | null {
  const wilayah = String(idWilayah || '');
  const daerah = String(idDaerah || '');
  const polres = findPolres(polresList, wilayah);
  const fromPolres = polres ? normalizeGps(polres.lat, polres.lng) : null;
  if (fromPolres) return fromPolres;

  const regencyId = strictWilayahId(wilayah) || strictWilayahId(polres?.kode_polres) || strictWilayahId(polres?.kabupaten_kota);
  const regency = regencyId ? findRegencyById(regencyId) : undefined;
  if (regency) {
    const fromRegency = normalizeGps(regency.latitude, regency.longitude);
    if (fromRegency) return fromRegency;
  }

  const polda = findPolda(poldaList, daerah) || findPolda(poldaList, polres?.id_polda);
  const fromPolda = polda ? normalizeGps(polda.lat, polda.lng) : null;
  if (fromPolda) return fromPolda;

  const provinceId = strictDaerahId(daerah) || strictDaerahId(polda?.kode_polda) || regency?.province_id || '';
  const province = provinceId ? getProvinceById(provinceId) : undefined;
  if (!province) return null;
  return normalizeGps(province.latitude, province.longitude);
}

/** Posisi peta satu baris: GPS-nya sendiri. Pengisi Jakarta hanya dipakai bila wilayah baris itu memang di sekitar titik itu. */
export function placeRecordGps(
  item: {
    lat?: unknown;
    lng?: unknown;
    la?: unknown;
    lo?: unknown;
    latitude?: unknown;
    longitude?: unknown;
    koordinat?: unknown;
    lokasi?: unknown;
    id_wilayah?: unknown;
    id_daerah?: unknown;
    wilayah?: unknown;
    daerah?: unknown;
    wilayah_name?: unknown;
    daerah_name?: unknown;
  },
  polresList: PolresItem[],
  poldaList: PoldaItem[],
): GpsPoint | null {
  const own = normalizeGps(item.lat ?? item.la ?? item.latitude, item.lng ?? item.lo ?? item.longitude)
    || parseCoordinateText(item.koordinat)
    || parseCoordinateText(item.lokasi);
  const home = territoryGps(item.id_wilayah, item.id_daerah, polresList, poldaList)
    || territoryGps(item.wilayah_name || item.wilayah, item.daerah_name || item.daerah, polresList, poldaList);
  if (own && !(isFillerGps(own.lat, own.lng) && home && distanceKm(own, home) > 25)) return own;
  return home || own;
}

/** Petugas aktif terdekat dari satu titik kejadian, yang masih dalam jangkauan. */
export function officersNearPoint<T extends { km: number }>(rows: T[], maxKm = 25, limit = 6): T[] {
  return rows
    .filter((item) => Number.isFinite(item.km) && item.km >= 0 && item.km <= maxKm)
    .sort((a, b) => a.km - b.km)
    .slice(0, limit);
}

/** Titik kejadian dari nama tempat yang punya koordinat, atau dari teks koordinat. */
export function incidentPointFromPlace(
  text: string,
  places: Array<{ nama?: string; lat?: unknown; lng?: unknown }>,
): GpsPoint | null {
  const needle = text.trim().toLowerCase();
  if (needle) {
    const named = places.find((place) => (place.nama || '').trim().toLowerCase() === needle);
    const gps = named ? normalizeGps(named.lat, named.lng) : null;
    if (gps) return gps;
  }
  return parseCoordinateText(text);
}
