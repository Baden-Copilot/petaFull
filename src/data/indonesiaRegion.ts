import provincesRaw from './provinces.json';
import regenciesRaw from './regencies.json';

export interface IndonesiaRegency {
  id: string;
  province_id: string;
  name: string;
  alt_name?: string;
  latitude: number;
  longitude: number;
}

export interface IndonesiaProvince {
  id: string;
  name: string;
  alt_name?: string;
  latitude: number;
  longitude: number;
  regencies: IndonesiaRegency[];
}

export interface RegionBounds {
  south: number;
  west: number;
  north: number;
  east: number;
  center: [number, number];
  radiusMeters: number;
}

/** Known flipped latitudes in source JSON (should be southern hemisphere). */
const FLIP_LAT_PROVINCE_IDS = new Set(['31', '34']); // DKI JAKARTA, DI YOGYAKARTA

function normalizeLat(id: string, lat: number): number {
  if (FLIP_LAT_PROVINCE_IDS.has(id) && lat > 0) return -Math.abs(lat);
  return lat;
}

function haversineMeters(a: [number, number], b: [number, number]): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const provincesSource = provincesRaw as Omit<IndonesiaProvince, 'regencies'>[];
const regenciesSource = (regenciesRaw as IndonesiaRegency[]).map((r) => {
  let latitude = Number(r.latitude);
  if (FLIP_LAT_PROVINCE_IDS.has(r.province_id) && latitude > 0) {
    latitude = -Math.abs(latitude);
  }
  return {
    ...r,
    latitude,
    longitude: Number(r.longitude),
  };
});

const provinceIds = new Set(provincesSource.map((p) => p.id));
const orphanRegencies = regenciesSource.filter((r) => !provinceIds.has(r.province_id));
if (orphanRegencies.length > 0) {
  console.warn(
    `[indonesiaRegion] ${orphanRegencies.length} regency tanpa province_id valid`,
    orphanRegencies.slice(0, 5),
  );
}

export const INDONESIA_REGENCIES: IndonesiaRegency[] = regenciesSource.filter((r) =>
  provinceIds.has(r.province_id),
);

export const INDONESIA_PROVINCES: IndonesiaProvince[] = provincesSource
  .map((p) => {
    const latitude = normalizeLat(p.id, Number(p.latitude));
    const longitude = Number(p.longitude);
    const regencies = INDONESIA_REGENCIES.filter((r) => r.province_id === p.id).sort((a, b) =>
      a.name.localeCompare(b.name, 'id'),
    );
    return {
      ...p,
      latitude,
      longitude,
      regencies,
    };
  })
  .sort((a, b) => a.name.localeCompare(b.name, 'id'));

export const REGION_SYNC = {
  provinceCount: INDONESIA_PROVINCES.length,
  regencyCount: INDONESIA_REGENCIES.length,
  orphanCount: orphanRegencies.length,
  synced: orphanRegencies.length === 0 && INDONESIA_PROVINCES.every((p) => p.regencies.length > 0),
};

export const PROVINCE_GEOJSON_URL = '/geojson/Provinsi/38 Provinsi Indonesia - Provinsi.json';
export const REGENCY_GEOJSON_URL = '/geojson/Kabupaten/38 Provinsi Indonesia - Kabupaten.json';

export function getRegencyGeoJsonUrl(provinceId: string): string {
  return REGENCY_GEOJSON_URL;
}

const provinceById = new Map(INDONESIA_PROVINCES.map((province) => [province.id, province]));
const regencyById = new Map(INDONESIA_REGENCIES.map((regency) => [regency.id, regency]));

export function getProvinceById(id: string): IndonesiaProvince | undefined {
  return provinceById.get(id);
}

export function getProvinceByName(name: string): IndonesiaProvince | undefined {
  const key = name.trim().toLowerCase();
  if (!key) return undefined;
  return INDONESIA_PROVINCES.find(
    (p) =>
      p.name.toLowerCase() === key ||
      (p.alt_name || '').toLowerCase() === key ||
      p.name.toLowerCase().includes(key) ||
      key.includes(p.name.toLowerCase()),
  );
}

export function getRegenciesByProvinceId(provinceId: string): IndonesiaRegency[] {
  return getProvinceById(provinceId)?.regencies ?? [];
}

export function getRegencyById(provinceId: string, regencyId: string): IndonesiaRegency | undefined {
  return getRegenciesByProvinceId(provinceId).find((r) => r.id === regencyId);
}

export function findRegencyById(regencyId: string): IndonesiaRegency | undefined {
  return regencyById.get(regencyId);
}

export function resolveProvinceIdFromStored(value?: string): string {
  if (!value) return '';
  const byId = getProvinceById(value);
  if (byId) return byId.id;
  return getProvinceByName(value)?.id || '';
}

export function resolveRegencyIdFromStored(provinceId: string, value?: string): string {
  if (!value || !provinceId) return '';
  const regs = getRegenciesByProvinceId(provinceId);
  const byId = regs.find((r) => r.id === value);
  if (byId) return byId.id;
  const key = value.trim().toLowerCase();
  return (
    regs.find(
      (r) =>
        r.name.toLowerCase() === key ||
        (r.alt_name || '').toLowerCase() === key ||
        r.name.toLowerCase().includes(key) ||
        key.includes(r.name.toLowerCase()),
    )?.id || ''
  );
}

/** Fallback bbox from point data when polygon belum termuat. */
export function getProvinceBounds(provinceId: string): RegionBounds | null {
  const province = getProvinceById(provinceId);
  if (!province) return null;

  const points: [number, number][] = [
    [province.latitude, province.longitude],
    ...province.regencies.map((r): [number, number] => [r.latitude, r.longitude]),
  ];

  const lats = points.map((p) => p[0]);
  const lngs = points.map((p) => p[1]);
  const center: [number, number] = [province.latitude, province.longitude];
  let maxDist = 25000;
  for (const pt of points) maxDist = Math.max(maxDist, haversineMeters(center, pt));

  return {
    south: Math.min(...lats),
    west: Math.min(...lngs),
    north: Math.max(...lats),
    east: Math.max(...lngs),
    center,
    radiusMeters: Math.round(maxDist * 1.15),
  };
}

export function getRegencyBounds(regencyId: string): RegionBounds | null {
  const regency = findRegencyById(regencyId);
  if (!regency) return null;
  const center: [number, number] = [regency.latitude, regency.longitude];
  const radiusMeters = regency.name.startsWith('KOTA') ? 12000 : 28000;
  const dLat = radiusMeters / 111320;
  const dLng = radiusMeters / (111320 * Math.cos((center[0] * Math.PI) / 180));
  return {
    south: center[0] - dLat,
    north: center[0] + dLat,
    west: center[1] - dLng,
    east: center[1] + dLng,
    center,
    radiusMeters,
  };
}

// Cache berisi promise (bukan hasil) supaya request yang sedang berjalan
// ikut dipakai ulang — prefetch + render tidak men-download file yang sama dua kali.
const geoJsonCache = new Map<string, Promise<any>>();

function fetchGeoJsonCached(url: string, label: string, allow404 = false): Promise<any | null> {
  let pending = geoJsonCache.get(url);
  if (!pending) {
    pending = fetch(url)
      .then((res) => {
        if (allow404 && res.status === 404) return null;
        if (!res.ok) throw new Error(`Gagal memuat ${label} (${res.status})`);
        return res.json();
      })
      .catch((err) => {
        geoJsonCache.delete(url); // gagal → boleh dicoba lagi nanti
        throw err;
      });
    geoJsonCache.set(url, pending);
  }
  return pending;
}

export function fetchProvincePolygons(): Promise<any> {
  return fetchGeoJsonCached(PROVINCE_GEOJSON_URL, 'polygon provinsi');
}

export function fetchRegencyPolygons(provinceId: string): Promise<any | null> {
  if (!provinceId) return Promise.resolve(null);
  return fetchGeoJsonCached(getRegencyGeoJsonUrl(provinceId), 'polygon kab/kota', true);
}

// Panggil lebih awal (mis. saat peta mulai di-mount) agar file sudah ada di cache
// ketika dibutuhkan untuk render. Error diabaikan; render akan mencoba ulang.
export function prefetchRegionPolygons(provinceId?: string): void {
  fetchProvincePolygons().catch(() => {});
  if (provinceId) fetchRegencyPolygons(provinceId).catch(() => {});
}
