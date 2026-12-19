export type PoiPinCategory =
  | 'pemerintahan'
  | 'energi'
  | 'transportasi'
  | 'wisata'
  | 'ibadah'
  | 'layanan';

export type PoiPinSpec = {
  id: string;
  label: string;
  category: PoiPinCategory;
  file: string;
  aliases: string[];
};

export const POI_PIN_CATALOG: PoiPinSpec[] = [
  // Row 1: Pemerintahan & Keamanan
  { id: 'pemerintahan', label: 'Pemerintahan', category: 'pemerintahan', file: '/map-pins/poi/pemerintahan.png', aliases: ['kantor pemerintahan', 'istana', 'dpr', 'balai kota'] },
  { id: 'kantor-pemerintah', label: 'Kantor Pemerintah', category: 'pemerintahan', file: '/map-pins/poi/kantor-pemerintah.png', aliases: ['kementerian', 'pemda', 'kantor bupati', 'kantor gubernur'] },
  { id: 'perkantoran', label: 'Perkantoran', category: 'pemerintahan', file: '/map-pins/poi/perkantoran.png', aliases: ['gedung perkantoran', 'cbd', 'kawasan kantor'] },
  { id: 'kantor-dinas', label: 'Kantor Dinas', category: 'pemerintahan', file: '/map-pins/poi/kantor-dinas.png', aliases: ['dinas', 'kantor kecamatan', 'kelurahan', 'dishub'] },
  { id: 'perumahan', label: 'Perumahan', category: 'pemerintahan', file: '/map-pins/poi/perumahan.png', aliases: ['pemukiman', 'komplek', 'rumah'] },
  { id: 'gedung-publik', label: 'Gedung Publik', category: 'pemerintahan', file: '/map-pins/poi/gedung-publik.png', aliases: ['museum', 'pengadilan', 'bank', 'gedung bersejarah'] },
  { id: 'pos-polisi', label: 'Pos Polisi', category: 'pemerintahan', file: '/map-pins/poi/pos-polisi.png', aliases: ['polres', 'polda', 'polsek', 'kantor polisi'] },
  { id: 'polantas', label: 'Polantas', category: 'pemerintahan', file: '/map-pins/poi/polantas.png', aliases: ['pos lantas', 'pos pam', 'posyan', 'satlantas'] },

  // Row 2: Energi, Utilitas & Industri
  { id: 'listrik', label: 'PLN / Listrik', category: 'energi', file: '/map-pins/poi/listrik.png', aliases: ['pln', 'energi', 'gardu'] },
  { id: 'sutet', label: 'SUTET / Gardu Induk', category: 'energi', file: '/map-pins/poi/sutet.png', aliases: ['gardu induk', 'transmisi listrik'] },
  { id: 'pembangkit', label: 'Pembangkit Listrik', category: 'energi', file: '/map-pins/poi/pembangkit.png', aliases: ['pltu', 'plta', 'pembangkit', 'pabrik'] },
  { id: 'kilang', label: 'Kilang / Industri', category: 'energi', file: '/map-pins/poi/kilang.png', aliases: ['pertamina', 'kilang minyak', 'industri energi'] },
  { id: 'menara-transmisi', label: 'Menara Transmisi', category: 'energi', file: '/map-pins/poi/menara-transmisi.png', aliases: ['bts', 'tower', 'telekomunikasi'] },
  { id: 'spbu', label: 'SPBU', category: 'energi', file: '/map-pins/poi/spbu.png', aliases: ['pom bensin', 'bbm', 'pertashop'] },
  { id: 'spklu', label: 'SPKLU', category: 'energi', file: '/map-pins/poi/spklu.png', aliases: ['ev charging', 'cas mobil listrik', 'stasiun pengisian'] },
  { id: 'pdam', label: 'PDAM / Menara Air', category: 'energi', file: '/map-pins/poi/pdam.png', aliases: ['air bersih', 'waduk', 'bendungan'] },

  // Row 3: Transportasi
  { id: 'bandara', label: 'Bandara', category: 'transportasi', file: '/map-pins/poi/bandara.png', aliases: ['airport', 'bandar udara'] },
  { id: 'landasan', label: 'Landasan Udara', category: 'transportasi', file: '/map-pins/poi/landasan.png', aliases: ['lanud', 'runway', 'helipad'] },
  { id: 'pelabuhan', label: 'Pelabuhan', category: 'transportasi', file: '/map-pins/poi/pelabuhan.png', aliases: ['pelabuhan laut', 'port', 'tanjung'] },
  { id: 'halte-bus', label: 'Halte Bus', category: 'transportasi', file: '/map-pins/poi/halte-bus.png', aliases: ['bus', 'transjakarta', 'brt'] },
  { id: 'stasiun', label: 'Stasiun Kereta', category: 'transportasi', file: '/map-pins/poi/stasiun.png', aliases: ['kereta', 'kai', 'lrt', 'mrt', 'krl'] },
  { id: 'dermaga', label: 'Dermaga / Ferry', category: 'transportasi', file: '/map-pins/poi/dermaga.png', aliases: ['asdp', 'penyeberangan', 'ferry'] },
  { id: 'terminal-bus', label: 'Terminal Bus', category: 'transportasi', file: '/map-pins/poi/terminal-bus.png', aliases: ['terminal', 'pool bus'] },
  { id: 'taxi', label: 'Pangkalan / Parkir', category: 'transportasi', file: '/map-pins/poi/taxi.png', aliases: ['taksi', 'rest area', 'parkir'] },

  // Row 4: Wisata & Kuliner
  { id: 'wisata-alam', label: 'Wisata Alam', category: 'wisata', file: '/map-pins/poi/wisata-alam.png', aliases: ['danau', 'alam', 'panorama'] },
  { id: 'pantai', label: 'Pantai', category: 'wisata', file: '/map-pins/poi/pantai.png', aliases: ['pesisir', 'pulau', 'resort'] },
  { id: 'gunung', label: 'Gunung / Kawah', category: 'wisata', file: '/map-pins/poi/gunung.png', aliases: ['pegunungan', 'pendakian', 'bukit'] },
  { id: 'air-terjun', label: 'Air Terjun', category: 'wisata', file: '/map-pins/poi/air-terjun.png', aliases: ['curug', 'grojogan'] },
  { id: 'candi', label: 'Wisata Budaya / Candi', category: 'wisata', file: '/map-pins/poi/candi.png', aliases: ['budaya', 'sejarah', 'keraton', 'monumen'] },
  { id: 'lembah', label: 'Taman Wisata / Hutan', category: 'wisata', file: '/map-pins/poi/lembah.png', aliases: ['hutan wisata', 'ekowisata', 'kebun raya'] },
  { id: 'spot-foto', label: 'Spot Wisata / Foto', category: 'wisata', file: '/map-pins/poi/spot-foto.png', aliases: ['objek wisata', 'destinasi', 'landmark'] },
  { id: 'kuliner', label: 'Pusat Kuliner', category: 'wisata', file: '/map-pins/poi/kuliner.png', aliases: ['restoran', 'rumah makan', 'foodcourt'] },

  // Row 5: Tempat Ibadah & Makam
  { id: 'masjid', label: 'Masjid', category: 'ibadah', file: '/map-pins/poi/masjid.png', aliases: ['mushola', 'islamic center'] },
  { id: 'gereja-kubah', label: 'Gereja Katedral', category: 'ibadah', file: '/map-pins/poi/gereja-kubah.png', aliases: ['katedral', 'basilika'] },
  { id: 'gereja', label: 'Gereja', category: 'ibadah', file: '/map-pins/poi/gereja.png', aliases: ['kapel', 'paroki'] },
  { id: 'pura', label: 'Pura', category: 'ibadah', file: '/map-pins/poi/pura.png', aliases: ['pura hindu'] },
  { id: 'klenteng', label: 'Klenteng', category: 'ibadah', file: '/map-pins/poi/klenteng.png', aliases: ['kelenteng', 'konghucu'] },
  { id: 'vihara', label: 'Vihara', category: 'ibadah', file: '/map-pins/poi/vihara.png', aliases: ['wihara'] },
  { id: 'wihara-buddha', label: 'Candi / Patung Buddha', category: 'ibadah', file: '/map-pins/poi/wihara-buddha.png', aliases: ['buddha', 'stupa'] },
  { id: 'makam', label: 'Pemakaman / TPU', category: 'ibadah', file: '/map-pins/poi/makam.png', aliases: ['tpu', 'tmp', 'kuburan', 'ziarah'] },

  // Row 6: Layanan Publik & Fasilitas Umum
  { id: 'medis', label: 'Klinik / Puskesmas', category: 'layanan', file: '/map-pins/poi/medis.png', aliases: ['puskesmas', 'klinik', 'apotek', 'igd'] },
  { id: 'rumah-sakit', label: 'Rumah Sakit', category: 'layanan', file: '/map-pins/poi/rumah-sakit.png', aliases: ['rsud', 'rsup', 'faskes', 'hospital'] },
  { id: 'posko', label: 'Posko / Shelter', category: 'layanan', file: '/map-pins/poi/posko.png', aliases: ['posko mudik', 'bnpb', 'bpbd', 'pengungsian'] },
  { id: 'pendidikan', label: 'Sekolah / Kampus', category: 'layanan', file: '/map-pins/poi/pendidikan.png', aliases: ['sekolah', 'universitas', 'kampus', 'madrasah'] },
  { id: 'keamanan', label: 'Pos Keamanan', category: 'layanan', file: '/map-pins/poi/keamanan.png', aliases: ['keamanan', 'koramil', 'kodim', 'tni'] },
  { id: 'pasar', label: 'Pasar / Pusat Belanja', category: 'layanan', file: '/map-pins/poi/pasar.png', aliases: ['pasar', 'mall', 'swalayan', 'supermarket'] },
  { id: 'stadion', label: 'Stadion / GOR', category: 'layanan', file: '/map-pins/poi/stadion.png', aliases: ['stadion', 'gor', 'olahraga'] },
  { id: 'taman', label: 'Taman Kota / RTH', category: 'layanan', file: '/map-pins/poi/taman.png', aliases: ['alun-alun', 'taman', 'rth'] },
  { id: 'damkar', label: 'Pemadam Kebakaran', category: 'layanan', file: '/map-pins/poi/damkar.png', aliases: ['damkar', 'pemadam'] },
  { id: 'daur-ulang', label: 'TPS / Daur Ulang', category: 'layanan', file: '/map-pins/poi/daur-ulang.png', aliases: ['tps', 'tpst', 'kebersihan', 'lingkungan'] },
];

/** Mengambil path file icon pin POI berdasarkan id, nama, atau kata kunci lokasi. */
export function resolvePoiPinUrl(nameOrKeyword?: string): string {
  const text = String(nameOrKeyword || '').trim().toLowerCase();
  if (!text) return '/map-pins/poi/pemerintahan.png';

  const exact = POI_PIN_CATALOG.find(
    (item) => item.id === text || item.label.toLowerCase() === text,
  );
  if (exact) return exact.file;

  const byAlias = POI_PIN_CATALOG.find(
    (item) =>
      text.includes(item.id.replace(/-/g, ' '))
      || item.aliases.some((alias) => text.includes(alias)),
  );
  if (byAlias) return byAlias.file;

  return '/map-pins/poi/spot-foto.png';
}
