import type { GeoLevel } from '../../../types';

export const PANEL_BG =
  'linear-gradient(180deg, #082450 0%, #082450 100%)';

export const CARD_BG =
  'linear-gradient(180deg, #082450 0%, #082450 100%)';

export const BTN_PRIMARY =
  'bg-[#ffc61b] text-[#09182a] border border-[#ffd44d] hover:bg-[#ffd44d]';

export const BTN_SECONDARY =
  'bg-[#0f3469] text-[#f4f8ff] border border-[#1b4b8a] hover:border-[#2b6cb0] hover:bg-[#143f7d]';

export const INPUT_CLS =
  'w-full rounded-lg border border-[#1b4b8a] bg-[#03122b] px-3 py-2 text-[13px] text-[#f4f8ff] placeholder-[#8ab4e8] focus:border-[#ffc61b] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ffc61b]/80';

export const LEVEL_LABELS: Record<GeoLevel, string> = {
  nasional: 'Nasional (Semua Wilayah)',
  provinsi: 'Provinsi (Polda)',
  kab_kota: 'Kab/Kota (Polres)',
};
