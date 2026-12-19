import type { GeoLevel } from '../../../types';

export const PANEL_BG =
  'linear-gradient(180deg, rgba(6,39,87,0.94) 0%, rgba(2,20,48,0.97) 100%)';

export const CARD_BG =
  'linear-gradient(180deg, rgba(6,54,117,0.75) 0%, rgba(3,21,52,0.9) 100%)';

export const BTN_PRIMARY =
  'bg-gradient-to-b from-[#ffe270] to-[#ffb800] text-[#111920] border border-[#ffe476]/80 hover:brightness-105';

export const BTN_SECONDARY =
  'bg-[#0c2b55] text-[#e8f3ff] border border-[#169ce9]/55 hover:bg-[#133b72]';

export const INPUT_CLS =
  'w-full rounded-lg border border-[#169ce9]/50 bg-[#031534] px-3 py-2 text-[13px] text-white placeholder-[#7fa6ca] focus:border-[#ffc61b] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f7ca17]/80';

export const LEVEL_LABELS: Record<GeoLevel, string> = {
  nasional: 'Nasional (Semua Wilayah)',
  provinsi: 'Provinsi (Polda)',
  kab_kota: 'Kab/Kota (Polres)',
};
