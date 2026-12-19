export const GANGGUAN_LAYERS = [
  { id: 'laka', label: 'Rawan Kecelakaan' },
  { id: 'langgar', label: 'Rawan Pelanggaran' },
  { id: 'perlambatan', label: 'Rawan Perlambatan' },
  { id: 'pidana', label: 'Rawan T.Pidana' },
  { id: 'blackspot', label: 'Black Spot' },
  { id: 'troublespot', label: 'Trouble Spot' },
  { id: 'bencana', label: 'Rawan Bencana' },
] as const;

export type GangguanLayerId = (typeof GANGGUAN_LAYERS)[number]['id'];
export type DashboardLayerId = 'streaming' | 'traffic' | GangguanLayerId;

const GANGGUAN_ICON_MAP: Record<GangguanLayerId, string> = {
  laka: '/map-pins/gangguan/laka.png',
  langgar: '/map-pins/gangguan/langgar.png',
  perlambatan: '/map-pins/gangguan/perlambatan.png',
  pidana: '/map-pins/gangguan/pidana.png',
  blackspot: '/map-pins/gangguan/blackspot.png',
  troublespot: '/map-pins/gangguan/troublespot.png',
  bencana: '/map-pins/gangguan/bencana.png',
};

export function gangguanPinIcon(layer?: string): string {
  if (layer && layer in GANGGUAN_ICON_MAP) {
    return GANGGUAN_ICON_MAP[layer as GangguanLayerId];
  }
  return '/map-pins/kejadian.png';
}

export function cctvMapLayer(fungsi?: string): 'streaming' | 'traffic' {
  return /traffic|lalin|etle|tol|counting|analytic/i.test(fungsi || '') ? 'traffic' : 'streaming';
}

export function gangguanMapLayer(text: string): GangguanLayerId | null {
  const value = text.toLowerCase();
  if (/black\s*spot|blackspot|titik\s*rawan\s*laka/.test(value)) return 'blackspot';
  if (/trouble\s*spot|troublespot|trubble\s*spot|titik\s*masalah/.test(value)) return 'troublespot';
  if (/bencana|banjir|longsor|pohon\s*tumbang|gempa|rob|kebakaran/.test(value)) return 'bencana';
  if (/perlambatan|perlabatan|macet|kemacetan|padat|antrian|antrean/.test(value)) return 'perlambatan';
  if (/pidana|pdana|t\.?\s*pidana|kriminal|curanmor|pencurian|begal|penodongan/.test(value)) return 'pidana';
  if (/langgar|pelanggar|etle|tilang/.test(value)) return 'langgar';
  if (/laka|kecelakaan|tabrak/.test(value)) return 'laka';
  return null;
}
