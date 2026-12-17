import { MasterDaerah, MasterWilayah } from '../types';
import {
  INDONESIA_PROVINCES,
  INDONESIA_REGENCIES,
  getProvinceById,
  getProvinceByName,
  findRegencyById,
} from './indonesiaRegion';

/** Kode/nama lama (DA-/WIL-/POLDA/POLRES) → id BPS provinces.json / regencies.json */
const DAERAH_ALIAS: Record<string, string> = {
  'PLD-31': '31',
  'PLD-32': '32',
  'PLD-33': '33',
  'PLD-34': '34',
  'PLD-35': '35',
  'PLD-36': '36',
  'PLD-51': '51',
  'PLD-12': '12',
  'DA-01': '31',
  'DA-02': '32',
  'DA-03': '33',
  'DA-04': '35',
  'DA-05': '51',
  'DA-06': '12',
  PMJ: '31',
  PJB: '32',
  PJT: '33',
  PJM: '35',
  PBL: '51',
  PSU: '12',
  'POLDA METRO JAYA': '31',
  'METRO JAYA': '31',
  'KEPOLISIAN DAERAH METRO JAYA': '31',
  'POLDA JAWA BARAT': '32',
  'POLDA JAWA TENGAH': '33',
  'POLDA JAWA TIMUR': '35',
  'POLDA BALI': '51',
  'POLDA SUMATERA UTARA': '12',
  'POLDA SUMUT': '12',
};

const WILAYAH_ALIAS: Record<string, string> = {
  'POLRES-3101': '3173',
  'POLRES-3102': '3171',
  'POLRES-3103': '3172',
  'POLRES-3201': '3273',
  'POLRES-3202': '3201',
  'POLRES-3203': '3274',
  'POLRES-3301': '3374',
  'POLRES-3302': '3372',
  'POLRES-3501': '3578',
  'POLRES-3502': '3573',
  'POLRES-5101': '5171',
  'POLRES-1201': '1275',
  'WIL-01': '3173',
  'WIL-02': '3171',
  'WIL-03': '3172',
  'WIL-04': '3273',
  'WIL-05': '3201',
  'WIL-06': '3274',
  'WIL-07': '3374',
  'WIL-08': '3372',
  'WIL-09': '3578',
  'WIL-10': '3573',
  'WIL-11': '5171',
  'WIL-12': '1275',
  JAKPUS: '3173',
  JAKSEL: '3171',
  JAKTIM: '3172',
  'POLRES METRO JAKARTA PUSAT': '3173',
  'POLRES METRO JAKARTA SELATAN': '3171',
  'POLRES METRO JAKARTA TIMUR': '3172',
  'POLRESTABES BANDUNG': '3273',
  'POLRES BOGOR': '3201',
  'POLRES CIREBON': '3274',
  'POLRESTABES SEMARANG': '3374',
  'POLRESTA SURAKARTA': '3372',
  'POLRESTABES SURABAYA': '3578',
  'POLRESTA MALANG': '3573',
  'POLRESTA DENPASAR': '5171',
  'POLRESTABES MEDAN': '1275',
};

function keyOf(raw?: string): string {
  return (raw || '').trim().toUpperCase();
}

function packed(raw: string): string {
  return stripAdminPrefix(raw).replace(/[^A-Z0-9]/g, '');
}

/** Nama folder sesi tanpa spasi, misalnya JawaBarat, tetap menjadi kode BPS. */
function packedProvinceId(raw: string): string {
  const key = packed(raw);
  if (key.length < 4) return '';
  return INDONESIA_PROVINCES.find((item) => packed(item.name) === key)?.id || '';
}

function packedRegencyId(raw: string): string {
  const key = packed(raw);
  if (key.length < 4) return '';
  return INDONESIA_REGENCIES.find((item) => packed(item.name) === key)?.id || '';
}

function stripAdminPrefix(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/POLRESTABES|POLRESTA|POLRES METRO|POLDA METRO|POLRES|POLDA|METRO JAYA|KORLANTAS|POLRI PUSAT|PROVINSI|DI\s+|DKI\s+/g, ' ')
    .replace(/KABUPATEN|KOTA/g, ' ')
    .replace(/[^A-Z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** id BPS provinsi (11…94) dari id/kode/nama lama atau baru */
export function canonicalDaerahId(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (getProvinceById(trimmed)) return trimmed;
  const alias = DAERAH_ALIAS[keyOf(trimmed)] || DAERAH_ALIAS[trimmed];
  if (alias) return alias;
  const byName = getProvinceByName(trimmed);
  if (byName) return byName.id;
  const stripped = stripAdminPrefix(trimmed);
  if (stripped.length < 5) return '';
  const fuzzy = INDONESIA_PROVINCES.find((p) => {
    const pn = stripAdminPrefix(p.name);
    if (pn.length < 5) return false;
    return pn === stripped || pn.includes(stripped) || stripped.includes(pn);
  });
  return fuzzy?.id || '';
}

/**
 * Kode BPS provinsi hanya bila id, alias, atau namanya sama persis.
 * Tidak memakai “teks mengandung teks”, supaya Jawa tidak menelan Jawa Barat.
 */
export function strictDaerahId(raw?: string): string {
  if (!raw || raw.trim() === '' || raw === 'ALL') return '';
  const fromMaster = poldaTokenToBps.get(raw.trim().toLowerCase());
  if (fromMaster) return fromMaster;
  const trimmed = raw.trim();
  if (getProvinceById(trimmed)) return trimmed;
  const alias = DAERAH_ALIAS[keyOf(trimmed)] || DAERAH_ALIAS[trimmed];
  if (alias) return alias;
  const key = trimmed.toLowerCase();
  const exact = INDONESIA_PROVINCES.find(
    (p) => p.name.toLowerCase() === key || (p.alt_name || '').toLowerCase() === key,
  );
  if (exact) return exact.id;
  const stripped = stripAdminPrefix(trimmed);
  if (stripped.length < 4) return '';
  const byStrip = INDONESIA_PROVINCES.find((p) => stripAdminPrefix(p.name) === stripped);
  if (byStrip) return byStrip.id;
  return packedProvinceId(trimmed);
}

/** Kode BPS kab/kota hanya bila id, alias master, atau namanya sama persis. */
export function strictWilayahId(raw?: string): string {
  if (!raw || raw.trim() === '' || raw === 'ALL') return '';
  const fromMaster = polresTokenToBps.get(raw.trim().toLowerCase());
  if (fromMaster) return fromMaster;
  return canonicalWilayahId(raw);
}

/** id BPS kab/kota dari id/kode/nama lama atau baru */
export function canonicalWilayahId(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (findRegencyById(trimmed)) return trimmed;
  const alias = WILAYAH_ALIAS[keyOf(trimmed)] || WILAYAH_ALIAS[trimmed];
  if (alias) return alias;
  const key = trimmed.toLowerCase();
  const exact = INDONESIA_REGENCIES.find(
    (r) => r.name.toLowerCase() === key || (r.alt_name || '').toLowerCase() === key,
  );
  if (exact) return exact.id;
  const stripped = stripAdminPrefix(trimmed);
  if (stripped.length < 4) return '';
  const hit = INDONESIA_REGENCIES.find((r) => {
    const rs = stripAdminPrefix(r.name);
    if (rs.length < 4) return false;
    return rs === stripped;
  });
  if (hit) return hit.id;
  return packedRegencyId(trimmed);
}

function isNationalDaerah(raw?: string): boolean {
  const k = (raw || '').trim().toUpperCase();
  if (!k) return false;
  if (k === '00' || k === 'NASIONAL') return true;
  return /KORLANTAS|MABES POLRI|POLRI PUSAT/.test(k) && !/POLDA|POLRES/.test(k);
}

/** Menghapus kata POLDA atau KEPOLISIAN DAERAH agar nama daerah/provinsi di list tidak mengandung kata Polda */
export function stripPolda(raw?: string): string {
  if (!raw) return '';
  return raw
    .replace(/^POLDA\s+/i, '')
    .replace(/^KEPOLISIAN\s+DAERAH\s+/i, '')
    .trim();
}

// ---- Nama Polda/Polres dari master SOTK (level 1-2) ----
// Sumber nama untuk tampilan = master_hirarki_wilayah_instansi ("Polda Metro Jaya",
// "Polres Metro Jakarta Pusat"), bukan nama provinsi/kab-kota BPS ("DKI JAKARTA").
// Kunci = id BPS (kode master). Diisi AppContext setiap kali master termuat.
const masterPoldaName = new Map<string, string>();
const masterPolresName = new Map<string, string>();
/** id SOTK (`PLD-…`, nama) → kode BPS provinsi. Master yang hidup, bukan alias statis. */
const poldaTokenToBps = new Map<string, string>();
/** id SOTK (`POLRES-…`, nama) → kode BPS kab/kota. */
const polresTokenToBps = new Map<string, string>();
/** id/kode master apa adanya (`PLD-560`, `POLRES-562`, ...) → nama master, walau tidak bisa dipetakan ke kode BPS. */
const poldaTokenToName = new Map<string, string>();
const polresTokenToName = new Map<string, string>();

function rememberToken(map: Map<string, string>, token: string | undefined, bps: string) {
  const key = (token || '').trim().toLowerCase();
  if (key && key !== 'all') map.set(key, bps);
}

export function registerSotkMasterNames(
  polda: Array<{ kode_polda?: string; id_polda?: string; nama_polda?: string; provinsi?: string }>,
  polres: Array<{ kode_polres?: string; id_polres?: string; nama_polres?: string; kabupaten_kota?: string; nama_polda?: string }>,
): void {
  masterPoldaName.clear();
  masterPolresName.clear();
  poldaTokenToBps.clear();
  polresTokenToBps.clear();
  poldaTokenToName.clear();
  polresTokenToName.clear();
  for (const p of polda) {
    if (p.nama_polda) {
      rememberToken(poldaTokenToName, p.id_polda, p.nama_polda);
      rememberToken(poldaTokenToName, p.kode_polda, p.nama_polda);
    }
    const id = canonicalDaerahId(p.kode_polda) || canonicalDaerahId(p.provinsi) || canonicalDaerahId(p.nama_polda);
    if (!id) continue;
    if (p.nama_polda) masterPoldaName.set(id, p.nama_polda);
    rememberToken(poldaTokenToBps, p.id_polda, id);
    rememberToken(poldaTokenToBps, p.kode_polda, id);
    rememberToken(poldaTokenToBps, p.nama_polda, id);
    rememberToken(poldaTokenToBps, p.provinsi, id);
  }
  for (const p of polres) {
    if (p.nama_polres) {
      rememberToken(polresTokenToName, p.id_polres, p.nama_polres);
      rememberToken(polresTokenToName, p.kode_polres, p.nama_polres);
    }
    const id = canonicalWilayahId(p.kode_polres) || canonicalWilayahId(p.kabupaten_kota) || canonicalWilayahId(p.nama_polres);
    if (!id) continue;
    if (p.nama_polres) masterPolresName.set(id, p.nama_polres);
    rememberToken(polresTokenToBps, p.id_polres, id);
    rememberToken(polresTokenToBps, p.kode_polres, id);
    rememberToken(polresTokenToBps, p.nama_polres, id);
    rememberToken(polresTokenToBps, p.kabupaten_kota, id);
  }
}

/**
 * Kode BPS provinsi untuk id SOTK, kode, atau nama.
 * Master yang sudah termuat didahulukan supaya `PLD-31` tidak tertukar dengan alias statis.
 */
export function bpsDaerahFor(raw?: string): string {
  if (!raw || raw === 'ALL') return '';
  const fromMaster = poldaTokenToBps.get(raw.trim().toLowerCase());
  if (fromMaster) return fromMaster;
  return canonicalDaerahId(raw);
}

/** Kode BPS kab/kota untuk id SOTK, kode, atau nama. */
export function bpsWilayahFor(raw?: string): string {
  if (!raw || raw === 'ALL') return '';
  const fromMaster = polresTokenToBps.get(raw.trim().toLowerCase());
  if (fromMaster) return fromMaster;
  return canonicalWilayahId(raw);
}

/** Menghapus awalan POLRES / POLRESTA / POLRESTABES agar nama di list tidak mengandung kata Polres */
export function stripPolres(raw?: string): string {
  if (!raw) return '';
  return raw.replace(/^(POLRESTABES|POLRESTA|POLRES)\s+/i, '').trim();
}

/**
 * Teks yang sama dengan nama master (dengan atau tanpa awalan, mis. "Polda Riau" / "Riau")
 * dikembalikan sebagai nama master lengkap.
 */
function exactMasterName(map: Map<string, string>, raw: string | undefined, strip: (s?: string) => string): string {
  const key = (raw || '').trim().toLowerCase();
  if (!key) return '';
  for (const name of map.values()) if (name.toLowerCase() === key) return name;
  for (const name of map.values()) if (strip(name).toLowerCase() === key) return name;
  return '';
}

/**
 * Cari nama master dari beberapa field baris. Urutan: (1) field yang persis nama master,
 * (2) field berupa kode/id, (3) field nama lama (pencocokan fuzzy) — agar
 * "Polres Kota Bandung" tidak salah dikenali sebagai "Polres Bandung".
 */
function resolveMasterFromFields(
  values: unknown[],
  map: Map<string, string>,
  strip: (s?: string) => string,
  toId: (raw: string) => string,
): { id: string; master: string } {
  const texts = values.map((v) => (v == null ? '' : String(v).trim())).filter(Boolean);
  // Id/kode master apa adanya (mis. PLD-560 / POLRES-562) → langsung nama master.
  const tokenNames = map === masterPoldaName ? poldaTokenToName : polresTokenToName;
  for (const t of texts) {
    const direct = tokenNames.get(t.toLowerCase());
    if (direct) return { id: toId(t) || firstCanonicalId([direct], toId), master: direct };
  }
  for (const t of texts) {
    const m = exactMasterName(map, t, strip);
    if (m) {
      for (const [id, name] of map) if (name === m) return { id, master: m };
    }
  }
  for (const t of texts.filter(looksLikeCode)) {
    const id = toId(t);
    if (id && map.get(id)) return { id, master: map.get(id) || '' };
  }
  for (const t of texts) {
    const id = toId(t);
    if (id && map.get(id)) return { id, master: map.get(id) || '' };
  }
  return { id: firstCanonicalId(texts, toId), master: '' };
}

/** Nama Polda master untuk id BPS provinsi; kosong bila belum termuat / tidak terdaftar. */
export function masterPoldaLabel(id?: string): string {
  return id ? masterPoldaName.get(id) || '' : '';
}

/** Nama Polres master untuk id BPS kab/kota; kosong bila belum termuat / tidak terdaftar. */
export function masterPolresLabel(id?: string): string {
  return id ? masterPolresName.get(id) || '' : '';
}

/** Teks mentah yang hanya berupa kode/id (bukan nama), mis. "31", "3173", "DA-01". */
function looksLikeCode(text: string): boolean {
  return /^[\d.\-\s]+$/.test(text) || /^[A-Z]{1,8}-\d+$/i.test(text);
}

/**
 * Nama Polda untuk tampilan: SELALU persis isian SOTK master ("Polda Metro Jaya").
 * Input boleh id BPS, nama lama (DKI JAKARTA), atau nama master dengan/tanpa awalan.
 * Bila tidak ada di master: teks asli apa adanya (bukan nama provinsi BPS);
 * nama provinsi hanya dipakai bila inputnya sekadar kode dan master belum termuat.
 */
export function labelDaerah(raw?: string): string {
  if (isNationalDaerah(raw) && !canonicalDaerahId(raw)) return 'Nasional';
  const { id, master } = resolveMasterFromFields([raw], masterPoldaName, stripPolda, canonicalDaerahId);
  if (master) return master;
  const text = (raw || '').trim();
  if (text && !looksLikeCode(text)) return text;
  const name = id ? getProvinceById(id)?.name : undefined;
  return name || text || '—';
}

/** Menghapus kata KABUPATEN atau KAB. agar nama wilayah tidak mengandung kata kabupaten */
export function stripKabupaten(raw?: string): string {
  if (!raw) return '';
  return raw
    .replace(/^KABUPATEN\s+/i, '')
    .replace(/^KAB\.\s+/i, '')
    .replace(/\s+KABUPATEN$/i, '')
    .trim();
}

/**
 * Nama Polres untuk tampilan: SELALU persis isian SOTK master ("Polres Metro Jakarta Pusat").
 * Bila tidak ada di master: teks asli apa adanya (bukan nama kab/kota BPS);
 * nama kab/kota hanya dipakai bila inputnya sekadar kode dan master belum termuat.
 */
export function labelWilayah(raw?: string): string {
  const { id, master } = resolveMasterFromFields([raw], masterPolresName, stripPolres, canonicalWilayahId);
  if (master) return master;
  const text = (raw || '').trim();
  if (text && !looksLikeCode(text)) return text;
  const name = id ? findRegencyById(id)?.name : undefined;
  return name || text || '—';
}

function provinceNameFrom(raw: string): string {
  const id = bpsDaerahFor(raw);
  const province = id ? getProvinceById(id)?.name : undefined;
  if (province) return province;
  const master = poldaTokenToName.get(raw.toLowerCase());
  if (!master) return '';
  const fromMaster = bpsDaerahFor(master);
  const named = fromMaster ? getProvinceById(fromMaster)?.name : undefined;
  if (named) return named;
  const stripped = stripPolda(master);
  return stripped && !looksLikeCode(stripped) ? stripped : '';
}

function regencyNameFrom(raw: string): string {
  const id = bpsWilayahFor(raw);
  const regency = id ? findRegencyById(id)?.name : undefined;
  if (regency) return stripKabupaten(regency);
  const master = polresTokenToName.get(raw.toLowerCase());
  if (!master) return '';
  const fromMaster = bpsWilayahFor(master);
  const named = fromMaster ? findRegencyById(fromMaster)?.name : undefined;
  if (named) return stripKabupaten(named);
  const stripped = stripKabupaten(stripPolres(master));
  return stripped && !looksLikeCode(stripped) ? stripped : '';
}

/** Nama provinsi BPS (untuk kolom "Provinsi", bukan nama Polda). Kode SOTK seperti PLD-560 ikut diurai ke nama. */
export function namaProvinsi(raw?: string): string {
  const text = (raw || '').trim();
  if (!text || text === 'ALL') return '—';
  return provinceNameFrom(text) || (looksLikeCode(text) ? '—' : text);
}

/** Nama kab/kota BPS (untuk kolom "Kab/Kota", bukan nama Polres). Kode SOTK seperti POLRES-561 ikut diurai ke nama. */
export function namaKabKota(raw?: string): string {
  const text = (raw || '').trim();
  if (!text || text === 'ALL') return '—';
  return regencyNameFrom(text) || (looksLikeCode(text) ? '—' : stripKabupaten(text) || text);
}

/**
 * Nama di daftar Master Polda: persis yang diketik.
 * "Polda Metro Jaya" tetap "Polda Metro Jaya"; "Aceh" tetap "Aceh".
 */
export function sotkPoldaListName(name?: string): string {
  return (name || '').trim();
}

/**
 * Nama ringkas untuk list Config SOTK: tanpa "Polres" / "Polres Metro"
 * ("Polres Metro Jakarta Selatan" → "Jakarta Selatan", "Polres Kota Bandung" → "Kota Bandung").
 */
export function sotkPolresListName(name?: string): string {
  const text = (name || '').trim();
  return text.replace(/^(POLRESTABES|POLRESTA|POLRES)(\s+METRO)?\s+/i, '').trim() || text;
}

/** Nama Polda master untuk kode/nama apa pun; kosong bila tidak ada di master (atau master belum termuat). */
export function masterPoldaNameFor(raw?: string): string {
  const text = (raw || '').trim();
  return text ? resolveMasterFromFields([text], masterPoldaName, stripPolda, canonicalDaerahId).master : '';
}

/** Nama Polres master untuk kode/nama apa pun; kosong bila tidak ada di master (atau master belum termuat). */
export function masterPolresNameFor(raw?: string): string {
  const text = (raw || '').trim();
  return text ? resolveMasterFromFields([text], masterPolresName, stripPolres, canonicalWilayahId).master : '';
}

/** Nama Polda master bila dikenali (untuk teks tersimpan di profil/header); selain itu teks asli. */
export function poldaNameOrRaw(raw?: string): string {
  const text = (raw || '').trim();
  if (!text) return '';
  return resolveMasterFromFields([text], masterPoldaName, stripPolda, canonicalDaerahId).master || text;
}

/** Nama Polres master bila dikenali (untuk teks tersimpan di profil/header); selain itu teks asli. */
export function polresNameOrRaw(raw?: string): string {
  const text = (raw || '').trim();
  if (!text) return '';
  return resolveMasterFromFields([text], masterPolresName, stripPolres, canonicalWilayahId).master || text;
}

/** id BPS dari field baris pertama yang bisa dikenali. */
function firstCanonicalId(values: unknown[], toId: (raw: string) => string): string {
  for (const v of values) {
    if (v == null) continue;
    const s = String(v).trim();
    if (!s) continue;
    const id = toId(s);
    if (id) return id;
  }
  return '';
}

/** Nama Polda dari beberapa field baris (id dulu, nama lama POLDA, dsb.): master dulu, cadangan nama provinsi. */
export function labelDaerahFromRow(row: Record<string, unknown>): string {
  const nameHint = String(row.daerah_name || row.namadaerah || '');
  const hasWilayah = !!(row.wilayah || row.id_wilayah || row.wilayah_name || row.namawilayah);
  if (isNationalDaerah(nameHint) && !hasWilayah) return 'Nasional';
  const { id, master } = resolveMasterFromFields(
    [row.id_daerah, row.daerah, row.namadaerah, row.daerah_name, row.nama_polda],
    masterPoldaName,
    stripPolda,
    canonicalDaerahId,
  );
  const fallback = String(row.namadaerah || row.daerah_name || row.daerah || row.nama_polda || '').trim();
  if (master) return master;
  if (fallback && !looksLikeCode(fallback)) return fallback;
  const province = id ? getProvinceById(id)?.name : undefined;
  return province || fallback || '—';
}

/** Nama Polres dari beberapa field baris: master dulu, cadangan nama kab/kota (tanpa KABUPATEN). */
export function labelWilayahFromRow(row: Record<string, unknown>): string {
  const { id, master } = resolveMasterFromFields(
    [row.id_wilayah, row.wilayah, row.namawilayah, row.wilayah_name, row.nama_polres],
    masterPolresName,
    stripPolres,
    canonicalWilayahId,
  );
  const fallback = String(row.namawilayah || row.wilayah_name || row.wilayah || row.nama_polres || '').trim();
  if (master) return master;
  if (fallback && !looksLikeCode(fallback)) return fallback;
  const regency = id ? findRegencyById(id)?.name : undefined;
  return regency || fallback || '—';
}

export const REGION_DAERAH: MasterDaerah[] = INDONESIA_PROVINCES.map((p) => ({
  id_daerah: p.id,
  kodedaerah: p.id,
  namadaerah: stripPolda(p.name),
  lat: p.latitude,
  lng: p.longitude,
  jumlah_polres: p.regencies.length,
  jumlah_personil: 0,
}));

export const REGION_WILAYAH: MasterWilayah[] = INDONESIA_REGENCIES.map((r) => {
  const prov = getProvinceById(r.province_id);
  return {
    id_wilayah: r.id,
    kodewilayah: r.id,
    namawilayah: stripKabupaten(r.name),
    id_daerah: r.province_id,
    daerah_name: prov?.name || r.province_id,
    lat: r.latitude,
    lng: r.longitude,
    jumlah_polsek: 0,
  };
});
