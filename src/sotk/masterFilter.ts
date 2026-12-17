import { bpsDaerahFor, bpsWilayahFor } from '../data/regionMaster';
import type { PoldaItem, PolresItem } from '../types';

function norm(value: unknown): string {
  return String(value ?? '').trim().toLowerCase();
}

/** Mencari entri Polda master berdasarkan id, kode, nama, atau kode BPS. */
export function findPolda(poldaList: PoldaItem[], token?: unknown): PoldaItem | undefined {
  const key = norm(token);
  if (!key || key === 'semua' || key === 'all') return undefined;

  const direct = poldaList.find(
    (item) =>
      norm(item.id_polda) === key
      || norm(item.kode_polda) === key
      || norm(item.nama_polda) === key
      || norm(item.provinsi) === key,
  );
  if (direct) return direct;

  const bps = bpsDaerahFor(String(token));
  if (!bps) return undefined;
  return poldaList.find(
    (item) =>
      bpsDaerahFor(item.id_polda) === bps
      || bpsDaerahFor(item.kode_polda) === bps
      || bpsDaerahFor(item.provinsi) === bps,
  );
}

/** Mencari entri Polres master berdasarkan id, kode, nama, atau kode BPS. */
export function findPolres(polresList: PolresItem[], token?: unknown): PolresItem | undefined {
  const key = norm(token);
  if (!key || key === 'semua' || key === 'all') return undefined;

  const direct = polresList.find(
    (item) =>
      norm(item.id_polres) === key
      || norm(item.kode_polres) === key
      || norm(item.nama_polres) === key
      || norm(item.kabupaten_kota) === key,
  );
  if (direct) return direct;

  const bps = bpsWilayahFor(String(token));
  if (!bps) return undefined;
  return polresList.find(
    (item) =>
      bpsWilayahFor(item.id_polres) === bps
      || bpsWilayahFor(item.kode_polres) === bps
      || bpsWilayahFor(item.kabupaten_kota) === bps,
  );
}
