import type { MapPin } from '../components/modules/petaFull/CommandOsmMap';
import { resolvePoiPinUrl } from './poiPins';

export type AnalyticsCategoryId = 'obvit' | 'ibadah' | 'wisata' | 'gangguan';

export type CategoryLocationItem = {
  id: string;
  category: AnalyticsCategoryId;
  subId: string;
  subLabel: string;
  name: string;
  area: string;
  status: string;
  lat: number | null;
  lng: number | null;
  iconUrl: string;
  detail?: string;
  imageUrl?: string | null;
  photos?: Array<{ name: string; url: string }>;
  metaLines?: Array<{ label: string; value: string }>;
};

export type CategorySubDef = {
  id: string;
  label: string;
  color: string;
  defaultIcon: string;
};

export type CategoryGroupDef = {
  id: AnalyticsCategoryId;
  title: string;
  icon: string;
  subs: CategorySubDef[];
};

export const ANALYTICS_CATEGORIES: CategoryGroupDef[] = [
  {
    id: 'obvit',
    title: 'Peta Obvit',
    icon: '/figma-tmc/5460478272bc5b54.svg',
    subs: [
      { id: 'transportasi', label: 'Simpul Transportasi', color: '#0284c7', defaultIcon: '/map-pins/poi/bandara.png' },
      { id: 'energi', label: 'Energi & Utilitas', color: '#f97316', defaultIcon: '/map-pins/poi/listrik.png' },
      { id: 'pemerintahan', label: 'Pemerintahan & Pertahanan', color: '#ef4444', defaultIcon: '/map-pins/poi/pemerintahan.png' },
      { id: 'kesehatan', label: 'Kesehatan & Darurat', color: '#10b981', defaultIcon: '/map-pins/poi/rumah-sakit.png' },
      { id: 'pendidikan', label: 'Pendidikan & Riset', color: '#3b82f6', defaultIcon: '/map-pins/poi/pendidikan.png' },
      { id: 'ekonomi', label: 'Ekonomi & Perdagangan', color: '#eab308', defaultIcon: '/map-pins/poi/pasar.png' },
      { id: 'industri', label: 'Industri & Telekomunikasi', color: '#8b5cf6', defaultIcon: '/map-pins/poi/kilang.png' },
      { id: 'infrastruktur', label: 'Infrastruktur Strategis', color: '#64748b', defaultIcon: '/map-pins/poi/gedung-publik.png' },
    ],
  },
  {
    id: 'ibadah',
    title: 'Peta Tempat Ibadah',
    icon: '/figma-tmc/17ace1d8a79e8400.svg',
    subs: [
      { id: 'islam', label: 'Rumah Ibadah Islam', color: '#16a34a', defaultIcon: '/map-pins/poi/masjid.png' },
      { id: 'kristen', label: 'Rumah Ibadah Kristen', color: '#0284c7', defaultIcon: '/map-pins/poi/gereja.png' },
      { id: 'katolik', label: 'Rumah Ibadah Katolik', color: '#6366f1', defaultIcon: '/map-pins/poi/gereja-kubah.png' },
      { id: 'hindu', label: 'Rumah Ibadah Hindu', color: '#f97316', defaultIcon: '/map-pins/poi/pura.png' },
      { id: 'buddha', label: 'Rumah Ibadah Buddha', color: '#eab308', defaultIcon: '/map-pins/poi/vihara.png' },
      { id: 'konghucu', label: 'Rumah Ibadah Konghucu', color: '#dc2626', defaultIcon: '/map-pins/poi/klenteng.png' },
    ],
  },
  {
    id: 'wisata',
    title: 'Peta Tempat Wisata',
    icon: '/figma-tmc/3616f97f77ee3f19.svg',
    subs: [
      { id: 'alam', label: 'Wisata Alam & Bahari', color: '#0ea5e9', defaultIcon: '/map-pins/poi/pantai.png' },
      { id: 'budaya', label: 'Wisata Budaya & Sejarah', color: '#8b5cf6', defaultIcon: '/map-pins/poi/candi.png' },
      { id: 'religi', label: 'Wisata Religi', color: '#10b981', defaultIcon: '/map-pins/poi/makam.png' },
      { id: 'rekreasi', label: 'Rekreasi & Hiburan', color: '#ec4899', defaultIcon: '/map-pins/poi/taman.png' },
      { id: 'kuliner', label: 'Kuliner & Belanja', color: '#f59e0b', defaultIcon: '/map-pins/poi/kuliner.png' },
      { id: 'desa_agro', label: 'Desa & Agrowisata', color: '#84cc16', defaultIcon: '/map-pins/poi/lembah.png' },
    ],
  },
  {
    id: 'gangguan',
    title: 'Peta Gangguan',
    icon: '/figma-tmc/8bb01fc757a09692.svg',
    subs: [
      { id: 'laka', label: 'Rawan Kecelakaan', color: '#ff423a', defaultIcon: '/map-pins/gangguan/laka.png' },
      { id: 'langgar', label: 'Rawan Pelanggaran', color: '#ffaa12', defaultIcon: '/map-pins/gangguan/langgar.png' },
      { id: 'perlambatan', label: 'Rawan Perlambatan', color: '#eab308', defaultIcon: '/map-pins/gangguan/perlambatan.png' },
      { id: 'pidana', label: 'Rawan T.Pidana', color: '#a855f7', defaultIcon: '/map-pins/gangguan/pidana.png' },
      { id: 'blackspot', label: 'Black Spot', color: '#1f2937', defaultIcon: '/map-pins/gangguan/blackspot.png' },
      { id: 'troublespot', label: 'Trouble Spot', color: '#38bdf8', defaultIcon: '/map-pins/gangguan/troublespot.png' },
      { id: 'bencana', label: 'Rawan Bencana', color: '#14b8a6', defaultIcon: '/map-pins/gangguan/bencana.png' },
    ],
  },
];

export function classifyObvitSub(text: string): string {
  const t = text.toLowerCase();
  if (/bandara|airport|pelabuhan|stasiun|terminal|dermaga|penyeberangan|ferry|gerbang\s*tol|halte|shelter\s*brt|brt|kereta/.test(t)) {
    return 'transportasi';
  }
  if (/gardu|spbu|spklu|pembangkit|kilang|migas|pdam|pengolahan\s*air|pln|listrik|energi|sutet|pertamina/.test(t)) {
    return 'energi';
  }
  if (/rumah\s*sakit|rsud|rsup|puskesmas|klinik|pmi|bank\s*darah|pos\s*sar|damkar|pemadam|kesehatan|darurat/.test(t)) {
    return 'kesehatan';
  }
  if (/kampus|universitas|sekolah|pesantren|asrama|pusat\s*riset|riset|madrasah|pendidikan/.test(t)) {
    return 'pendidikan';
  }
  if (/\bbank\b|bursa|keuangan|pasar|mall|pusat\s*perbelanjaan|sentra\s*logistik|logistik|perdagangan/.test(t)) {
    return 'ekonomi';
  }
  if (/pabrik|kawasan\s*industri|menara\s*telekomunikasi|telekomunikasi|bts|data\s*center|kantor\s*pos|kurir|industri/.test(t)) {
    return 'industri';
  }
  if (/pemerintahan|gedung\s*negara|istana|dprd|dpr|tni|polri|polres|polda|polsek|pemasyarakatan|lapas|rutan|imigrasi|bea\s*cukai|kementerian|pemda/.test(t)) {
    return 'pemerintahan';
  }
  return 'infrastruktur';
}

export function classifyIbadahSub(text: string): string {
  const t = text.toLowerCase();
  if (/katolik|katedral|basilika/.test(t)) return 'katolik';
  if (/gereja|kapel|paroki|kristen/.test(t)) return 'kristen';
  if (/pura|hindu/.test(t)) return 'hindu';
  if (/vihara|wihara|pagoda|buddha|stupa/.test(t)) return 'buddha';
  if (/klenteng|kelenteng|litang|konghucu/.test(t)) return 'konghucu';
  return 'islam';
}

export function classifyWisataSub(text: string): string {
  const t = text.toLowerCase();
  if (/religi|makam\s*wali|ziarah/.test(t)) return 'religi';
  if (/taman\s*hiburan|kebun\s*binatang|waterpark|taman\s*kota|alun-?alun|stadion|arena\s*olahraga|rekreasi|hiburan/.test(t)) {
    return 'rekreasi';
  }
  if (/kuliner|pasar\s*seni|oleh-?oleh|wisata\s*kota|malioboro|belanja|restoran/.test(t)) return 'kuliner';
  if (/desa\s*wisata|agrowisata|bumi\s*perkemahan|destinasi\s*wisata\s*lainnya/.test(t)) return 'desa_agro';
  if (/museum|monumen|cagar\s*budaya|benteng|keraton|candi|situs\s*purba|taman\s*budaya|budaya|sejarah/.test(t)) {
    return 'budaya';
  }
  return 'alam';
}

export function toCategoryMapPin(item: CategoryLocationItem): MapPin | null {
  if (item.lat == null || item.lng == null || !Number.isFinite(item.lat) || !Number.isFinite(item.lng)) {
    return null;
  }
  return {
    id: `cat-${item.category}-${item.id}`,
    kind: item.category === 'gangguan' ? 'opsdal' : 'poi',
    layer: item.category === 'gangguan' ? (item.subId as MapPin['layer']) : (item.category as MapPin['layer']),
    asset: item.category === 'gangguan' ? 'kejadian' : 'rutin',
    iconUrl: item.iconUrl || resolvePoiPinUrl(`${item.name} ${item.subLabel}`),
    lat: item.lat,
    lng: item.lng,
    title: item.name,
    detail: item.detail || item.subLabel,
    kicker: item.subLabel,
    status: item.status || 'Aktif',
    place: item.area || `${item.lat.toFixed(5)}, ${item.lng.toFixed(5)}`,
    imageUrl: item.imageUrl || null,
    photos: item.photos,
    metaLines: item.metaLines,
  };
}
