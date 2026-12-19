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
      { id: 'pemerintahan', label: 'Pemerintahan', color: '#f42f31', defaultIcon: '/map-pins/poi/pemerintahan.png' },
      { id: 'energi', label: 'Energi / PLN', color: '#ff9f1a', defaultIcon: '/map-pins/poi/listrik.png' },
      { id: 'transport', label: 'Bandara / Pelabuhan', color: '#38bdf8', defaultIcon: '/map-pins/poi/bandara.png' },
    ],
  },
  {
    id: 'ibadah',
    title: 'Peta Tempat Ibadah',
    icon: '/figma-tmc/17ace1d8a79e8400.svg',
    subs: [
      { id: 'masjid', label: 'Masjid', color: '#0bd777', defaultIcon: '/map-pins/poi/masjid.png' },
      { id: 'gereja', label: 'Gereja', color: '#38bdf8', defaultIcon: '/map-pins/poi/gereja.png' },
      { id: 'pura_vihara', label: 'Pura / Vihara', color: '#ffc61b', defaultIcon: '/map-pins/poi/pura.png' },
    ],
  },
  {
    id: 'wisata',
    title: 'Peta Tempat Wisata',
    icon: '/figma-tmc/3616f97f77ee3f19.svg',
    subs: [
      { id: 'alam', label: 'Pantai / Alam', color: '#943cf4', defaultIcon: '/map-pins/poi/pantai.png' },
      { id: 'budaya', label: 'Budaya', color: '#38bdf8', defaultIcon: '/map-pins/poi/candi.png' },
      { id: 'kuliner', label: 'Kuliner / Kota', color: '#ffc61b', defaultIcon: '/map-pins/poi/kuliner.png' },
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
      { id: 'blackspot', label: 'Black Spot', color: '#ef4444', defaultIcon: '/map-pins/gangguan/blackspot.png' },
      { id: 'troublespot', label: 'Trouble Spot', color: '#38bdf8', defaultIcon: '/map-pins/gangguan/troublespot.png' },
      { id: 'bencana', label: 'Rawan Bencana', color: '#14b8a6', defaultIcon: '/map-pins/gangguan/bencana.png' },
    ],
  },
];

export function classifyObvitSub(text: string): string {
  const t = text.toLowerCase();
  if (/bandara|airport|pelabuhan|dermaga|stasiun|terminal|kereta|ferry/.test(t)) return 'transport';
  if (/pln|listrik|energi|sutet|gardu|pembangkit|spbu|spklu|pertamina|kilang|pdam/.test(t)) return 'energi';
  return 'pemerintahan';
}

export function classifyIbadahSub(text: string): string {
  const t = text.toLowerCase();
  if (/gereja|katedral|kapel|paroki/.test(t)) return 'gereja';
  if (/pura|vihara|wihara|klenteng|kelenteng|buddha|konghucu/.test(t)) return 'pura_vihara';
  return 'masjid';
}

export function classifyWisataSub(text: string): string {
  const t = text.toLowerCase();
  if (/candi|budaya|keraton|museum|sejarah|monumen|adat/.test(t)) return 'budaya';
  if (/kuliner|kota|malioboro|pasar|belanja|mall|restoran|alun/.test(t)) return 'kuliner';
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
