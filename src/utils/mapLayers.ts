export const GANGGUAN_LAYERS = [
  { id: 'laka', label: 'Rawan Laka' },
  { id: 'langgar', label: 'Langgar' },
  { id: 'pidana', label: 'T.Pdana' },
  { id: 'bencana', label: 'Bencana' },
] as const;

export type GangguanLayerId = (typeof GANGGUAN_LAYERS)[number]['id'];
export type DashboardLayerId = 'streaming' | 'traffic' | GangguanLayerId;

export function cctvMapLayer(fungsi?: string): 'streaming' | 'traffic' {
  return /traffic|lalin|etle|tol|counting|analytic/i.test(fungsi || '') ? 'traffic' : 'streaming';
}

export function gangguanMapLayer(text: string): GangguanLayerId | null {
  const value = text.toLowerCase();
  if (/bencana|banjir|longsor|gempa|pohon tumbang|genangan|puting beliung|angin kencang/.test(value)) return 'bencana';
  if (/pidana|pdana|kriminal|curanmor|pencurian|begal|penodongan/.test(value)) return 'pidana';
  if (/langgar|pelanggar|etle|tilang/.test(value)) return 'langgar';
  if (/laka|kecelakaan|tabrak/.test(value)) return 'laka';
  return null;
}
