export interface MasterDaerah {
  id_daerah: string;
  kodedaerah?: string;
  namadaerah: string;
  lat?: number;
  lng?: number;
  jumlah_polres?: number;
  jumlah_personil?: number;
}

export interface MasterWilayah {
  id_wilayah: string;
  kodewilayah?: string;
  namawilayah: string;
  id_daerah: string;
  daerah_name?: string;
  lat?: number;
  lng?: number;
  jumlah_polsek?: number;
}

export interface PoldaItem {
  id_polda: string;
  kode_polda?: string;
  nama_polda: string;
  provinsi?: string;
  lat?: number | string;
  lng?: number | string;
}

export interface PolresItem {
  id_polres: string;
  id_polda?: string;
  kode_polres?: string;
  nama_polres: string;
  kabupaten_kota?: string;
  nama_polda?: string;
  lat?: number | string;
  lng?: number | string;
}

export type GeoLevel = 'nasional' | 'provinsi' | 'kab_kota';

export type PermissionKey =
  | 'peta:view'
  | 'cctv:create'
  | 'cctv:edit'
  | 'cctv:delete'
  | 'user:manage'
  | 'role:manage';

export interface RoleItem {
  id_role: string;
  kode_role: string;
  nama_role: string;
  level: GeoLevel;
  deskripsi?: string;
  permissions: PermissionKey[];
  is_system?: boolean;
}

export interface UserItem {
  id: string;
  username: string;
  nama: string;
  email?: string;
  id_role?: string;
  role: string;
  level?: GeoLevel | string;
  daerah?: string;
  wilayah?: string;
  daerah_name?: string;
  wilayah_name?: string;
  status?: 'aktif' | 'nonaktif';
  created_at?: string;
}

export interface CctvItem {
  id_datacctv: string;
  id_daerah?: string;
  id_wilayah?: string;
  fungsicctv?: string;
  status_koneksi?: string;
  status_cctv?: string;
  category?: string;
  nama_titik?: string;
  penempatan?: string;
  url_stream?: string;
  keterangan?: string;
  lat?: number | string;
  lng?: number | string;
  la?: number | string;
  lo?: number | string;
  latitude?: number | string;
  longitude?: number | string;
  koordinat?: string;
  lokasi?: string;
}

export interface ContigencyItem {
  id_contigency: string;
  tanggal?: string;
  id_daerah?: string;
  id_wilayah?: string;
  jeniscontigency?: string;
  uraian?: string;
  lokasi?: string;
  status_opsdal?: string;
  lat?: number | string;
  lng?: number | string;
  koordinat?: string;
}

export interface PatroliCctvItem {
  id_patrolicctv: string;
  tanggal?: string;
  id_daerah?: string;
  id_wilayah?: string;
  kategori_kejadian?: string;
  peristiwa?: string;
  lokasi?: string;
  nama_titik?: string;
  tindak_lanjut?: string;
  lat?: number | string;
  lng?: number | string;
  koordinat?: string;
}

export interface GangguanJalanItem {
  id_datagangguan: string;
  tanggal_mulai?: string;
  id_daerah?: string;
  id_wilayah?: string;
  jenis_gangguan?: string;
  faktor?: string;
  penyebab?: string;
  dampak?: string;
  namajalan?: string;
  status?: string;
  lat?: number | string;
  lng?: number | string;
  koordinat?: string;
  lokasi?: string;
}

export interface CctvHitungan {
  namaCctv?: string;
  motor: number;
  minibus: number;
  bus: number;
  truck: number;
  total: number;
  tanggal: string;
  jam: string;
}

export interface CctvHasilResponse {
  image?: string | null;
  note?: string | null;
  hitungan: CctvHitungan | null;
}
