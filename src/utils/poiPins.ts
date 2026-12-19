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
  // 1. Simpul Transportasi
  { id: 'bandara', label: 'Bandara', category: 'transportasi', file: '/map-pins/poi/bandara.png', aliases: ['airport', 'bandar udara'] },
  { id: 'pelabuhan', label: 'Pelabuhan', category: 'transportasi', file: '/map-pins/poi/pelabuhan.png', aliases: ['pelabuhan laut', 'port', 'tanjung'] },
  { id: 'stasiun', label: 'Stasiun', category: 'transportasi', file: '/map-pins/poi/stasiun.png', aliases: ['stasiun kereta', 'kereta', 'kai', 'lrt', 'mrt', 'krl'] },
  { id: 'terminal-bus', label: 'Terminal', category: 'transportasi', file: '/map-pins/poi/terminal-bus.png', aliases: ['terminal bus', 'terminal', 'pool bus'] },
  { id: 'dermaga', label: 'Dermaga / Penyeberangan', category: 'transportasi', file: '/map-pins/poi/dermaga.png', aliases: ['asdp', 'penyeberangan', 'ferry'] },
  { id: 'gerbang-tol', label: 'Gerbang Tol', category: 'transportasi', file: '/map-pins/poi/gerbang-tol.png', aliases: ['gerbang tol', 'gt ', 'toll gate'] },
  { id: 'halte-bus', label: 'Halte / Shelter BRT', category: 'transportasi', file: '/map-pins/poi/halte-bus.png', aliases: ['halte', 'shelter brt', 'transjakarta', 'brt', 'bus'] },
  { id: 'landasan', label: 'Landasan Udara', category: 'transportasi', file: '/map-pins/poi/landasan.png', aliases: ['lanud', 'runway', 'helipad'] },
  { id: 'taxi', label: 'Pangkalan / Parkir', category: 'transportasi', file: '/map-pins/poi/taxi.png', aliases: ['taksi', 'rest area', 'parkir'] },

  // 2. Energi & Utilitas
  { id: 'listrik', label: 'Gardu Listrik', category: 'energi', file: '/map-pins/poi/listrik.png', aliases: ['gardu listrik', 'gardu', 'pln', 'listrik'] },
  { id: 'spbu', label: 'SPBU', category: 'energi', file: '/map-pins/poi/spbu.png', aliases: ['pom bensin', 'bbm', 'pertashop'] },
  { id: 'spklu', label: 'SPKLU', category: 'energi', file: '/map-pins/poi/spklu.png', aliases: ['ev charging', 'cas mobil listrik', 'stasiun pengisian'] },
  { id: 'pembangkit', label: 'Pembangkit Listrik', category: 'energi', file: '/map-pins/poi/pembangkit.png', aliases: ['pembangkit listrik', 'pltu', 'plta', 'pltg'] },
  { id: 'kilang', label: 'Kilang / Depo Migas', category: 'energi', file: '/map-pins/poi/kilang.png', aliases: ['kilang', 'depo migas', 'migas', 'pertamina'] },
  { id: 'pdam', label: 'PDAM / Pengolahan Air', category: 'energi', file: '/map-pins/poi/pdam.png', aliases: ['pdam', 'pengolahan air', 'air bersih', 'waduk', 'bendungan'] },
  { id: 'sutet', label: 'SUTET / Gardu Induk', category: 'energi', file: '/map-pins/poi/sutet.png', aliases: ['gardu induk', 'transmisi listrik'] },

  // 3. Pemerintahan & Pertahanan
  { id: 'istana', label: 'Gedung Negara / Istana', category: 'pemerintahan', file: '/map-pins/poi/istana.png', aliases: ['gedung negara', 'istana'] },
  { id: 'dprd', label: 'Kantor DPRD', category: 'pemerintahan', file: '/map-pins/poi/dprd.png', aliases: ['kantor dprd', 'dprd', 'dpr'] },
  { id: 'pemerintahan', label: 'Kantor Pemerintahan', category: 'pemerintahan', file: '/map-pins/poi/pemerintahan.png', aliases: ['kantor pemerintahan', 'balai kota', 'pemda', 'kantor bupati', 'kantor gubernur'] },
  { id: 'kantor-pemerintah', label: 'Kantor Pemerintah', category: 'pemerintahan', file: '/map-pins/poi/kantor-pemerintah.png', aliases: ['kementerian'] },
  { id: 'kantor-dinas', label: 'Kantor Dinas', category: 'pemerintahan', file: '/map-pins/poi/kantor-dinas.png', aliases: ['dinas', 'kantor kecamatan', 'kelurahan', 'dishub'] },
  { id: 'pos-polisi', label: 'Markas TNI / Polri', category: 'pemerintahan', file: '/map-pins/poi/pos-polisi.png', aliases: ['markas tni', 'tni', 'polri', 'polres', 'polda', 'polsek', 'kantor polisi', 'kodim', 'koramil'] },
  { id: 'polantas', label: 'Polantas', category: 'pemerintahan', file: '/map-pins/poi/polantas.png', aliases: ['pos lantas', 'pos pam', 'posyan', 'satlantas'] },
  { id: 'lapas', label: 'Lembaga Pemasyarakatan', category: 'pemerintahan', file: '/map-pins/poi/lapas.png', aliases: ['lembaga pemasyarakatan', 'lapas', 'rutan'] },
  { id: 'imigrasi', label: 'Kantor Imigrasi / Bea Cukai', category: 'pemerintahan', file: '/map-pins/poi/imigrasi.png', aliases: ['imigrasi', 'bea cukai'] },

  // 4. Kesehatan & Darurat
  { id: 'rumah-sakit', label: 'Rumah Sakit', category: 'layanan', file: '/map-pins/poi/rumah-sakit.png', aliases: ['rumah sakit', 'rsud', 'rsup', 'hospital'] },
  { id: 'medis', label: 'Puskesmas / Klinik', category: 'layanan', file: '/map-pins/poi/medis.png', aliases: ['puskesmas', 'klinik', 'apotek', 'igd', 'faskes'] },
  { id: 'pmi', label: 'PMI / Bank Darah', category: 'layanan', file: '/map-pins/poi/pmi.png', aliases: ['pmi', 'bank darah'] },
  { id: 'damkar', label: 'Pos Damkar', category: 'layanan', file: '/map-pins/poi/damkar.png', aliases: ['damkar', 'pemadam kebakaran', 'pemadam'] },
  { id: 'pos-sar', label: 'Pos SAR', category: 'layanan', file: '/map-pins/poi/pos-sar.png', aliases: ['pos sar', 'basarnas', 'sar '] },
  { id: 'posko', label: 'Posko / Shelter', category: 'layanan', file: '/map-pins/poi/posko.png', aliases: ['posko', 'bnpb', 'bpbd', 'pengungsian'] },

  // 5. Pendidikan & Riset
  { id: 'kampus', label: 'Kampus / Universitas', category: 'layanan', file: '/map-pins/poi/kampus.png', aliases: ['kampus', 'universitas', 'institut', 'politeknik'] },
  { id: 'pesantren', label: 'Pesantren / Asrama', category: 'layanan', file: '/map-pins/poi/pesantren.png', aliases: ['pesantren', 'asrama', 'madrasah'] },
  { id: 'pusat-riset', label: 'Pusat Riset', category: 'layanan', file: '/map-pins/poi/pusat-riset.png', aliases: ['pusat riset', 'riset', 'litbang', 'laboratorium', 'brin'] },
  { id: 'perpustakaan', label: 'Perpustakaan', category: 'layanan', file: '/map-pins/poi/perpustakaan.png', aliases: ['perpustakaan'] },
  { id: 'pendidikan', label: 'Sekolah', category: 'layanan', file: '/map-pins/poi/pendidikan.png', aliases: ['sekolah', 'sma', 'smp', 'sd ', 'smk', 'pendidikan'] },

  // 6. Ekonomi & Perdagangan
  { id: 'bursa', label: 'Bursa / Kantor Keuangan', category: 'layanan', file: '/map-pins/poi/bursa.png', aliases: ['bursa', 'kantor keuangan', 'ojk', 'beii'] },
  { id: 'bank', label: 'Bank', category: 'layanan', file: '/map-pins/poi/bank.png', aliases: ['bank ', 'bri', 'bca', 'bni', 'mandiri'] },
  { id: 'mall', label: 'Mall / Pusat Perbelanjaan', category: 'layanan', file: '/map-pins/poi/mall.png', aliases: ['mall', 'pusat perbelanjaan', 'plaza', 'swalayan', 'supermarket'] },
  { id: 'pasar', label: 'Pasar', category: 'layanan', file: '/map-pins/poi/pasar.png', aliases: ['pasar'] },
  { id: 'logistik', label: 'Sentra Logistik', category: 'layanan', file: '/map-pins/poi/logistik.png', aliases: ['sentra logistik', 'logistik', 'gudang', 'pergudangan'] },

  // 7. Industri & Telekomunikasi
  { id: 'kawasan-industri', label: 'Kawasan Industri', category: 'energi', file: '/map-pins/poi/kawasan-industri.png', aliases: ['kawasan industri'] },
  { id: 'pabrik', label: 'Pabrik', category: 'energi', file: '/map-pins/poi/pabrik.png', aliases: ['pabrik', 'manufaktur'] },
  { id: 'menara-transmisi', label: 'Menara Telekomunikasi', category: 'energi', file: '/map-pins/poi/menara-transmisi.png', aliases: ['menara telekomunikasi', 'telekomunikasi', 'bts', 'tower'] },
  { id: 'data-center', label: 'Data Center', category: 'energi', file: '/map-pins/poi/data-center.png', aliases: ['data center', 'server'] },
  { id: 'kantor-pos', label: 'Kantor Pos / Hub Kurir', category: 'energi', file: '/map-pins/poi/kantor-pos.png', aliases: ['kantor pos', 'hub kurir', 'kurir'] },

  // 8. Infrastruktur Strategis
  { id: 'jembatan', label: 'Jembatan', category: 'pemerintahan', file: '/map-pins/poi/jembatan.png', aliases: ['jembatan', 'flyover'] },
  { id: 'jalan-tol', label: 'Jalan Tol / Arteri', category: 'pemerintahan', file: '/map-pins/poi/jalan-tol.png', aliases: ['ruas tol', 'jalan tol'] },
  { id: 'fasilitas-vital', label: 'Fasilitas Vital Lainnya', category: 'pemerintahan', file: '/map-pins/poi/fasilitas-vital.png', aliases: ['fasilitas vital', 'infrastruktur'] },
  { id: 'gedung-publik', label: 'Gedung Publik', category: 'pemerintahan', file: '/map-pins/poi/gedung-publik.png', aliases: ['pengadilan', 'gedung publik'] },
  { id: 'perkantoran', label: 'Perkantoran', category: 'pemerintahan', file: '/map-pins/poi/perkantoran.png', aliases: ['gedung perkantoran', 'cbd', 'kawasan kantor'] },
  { id: 'perumahan', label: 'Perumahan', category: 'pemerintahan', file: '/map-pins/poi/perumahan.png', aliases: ['pemukiman', 'komplek'] },

  // 9. Wisata Alam & Bahari
  { id: 'pulau-wisata', label: 'Pulau Wisata', category: 'wisata', file: '/map-pins/poi/pulau-wisata.png', aliases: ['pulau wisata', 'pulau'] },
  { id: 'pantai', label: 'Pantai', category: 'wisata', file: '/map-pins/poi/pantai.png', aliases: ['pantai', 'pesisir', 'resort'] },
  { id: 'wisata-alam', label: 'Danau / Situ', category: 'wisata', file: '/map-pins/poi/wisata-alam.png', aliases: ['danau', 'situ', 'telaga', 'panorama'] },
  { id: 'air-terjun', label: 'Air Terjun', category: 'wisata', file: '/map-pins/poi/air-terjun.png', aliases: ['air terjun', 'curug', 'grojogan'] },
  { id: 'gunung', label: 'Gunung / Kawah', category: 'wisata', file: '/map-pins/poi/gunung.png', aliases: ['gunung', 'kawah', 'pegunungan', 'pendakian', 'bukit'] },
  { id: 'goa', label: 'Goa / Geopark', category: 'wisata', file: '/map-pins/poi/goa.png', aliases: ['goa', 'gua', 'geopark'] },
  { id: 'lembah', label: 'Taman Wisata Alam', category: 'wisata', file: '/map-pins/poi/lembah.png', aliases: ['taman wisata alam', 'hutan wisata', 'ekowisata', 'kebun raya'] },

  // 10. Wisata Budaya & Sejarah
  { id: 'museum', label: 'Museum', category: 'wisata', file: '/map-pins/poi/museum.png', aliases: ['museum'] },
  { id: 'monumen', label: 'Monumen', category: 'wisata', file: '/map-pins/poi/monumen.png', aliases: ['monumen', 'tugu'] },
  { id: 'benteng', label: 'Benteng / Keraton / Cagar Budaya', category: 'wisata', file: '/map-pins/poi/benteng.png', aliases: ['benteng', 'keraton', 'cagar budaya', 'istana budaya'] },
  { id: 'candi', label: 'Candi / Situs Purba', category: 'wisata', file: '/map-pins/poi/candi.png', aliases: ['candi', 'situs purba', 'budaya', 'sejarah'] },
  { id: 'taman-budaya', label: 'Taman Budaya', category: 'wisata', file: '/map-pins/poi/taman-budaya.png', aliases: ['taman budaya'] },

  // 11. Wisata Religi
  { id: 'wisata-religi', label: 'Situs Wisata Religi', category: 'wisata', file: '/map-pins/poi/wisata-religi.png', aliases: ['situs wisata religi', 'wisata religi'] },
  { id: 'makam', label: 'Makam Wali / Ziarah', category: 'wisata', file: '/map-pins/poi/makam.png', aliases: ['makam wali', 'kawasan ziarah', 'ziarah', 'tpu', 'tmp', 'kuburan'] },

  // 12. Rekreasi & Hiburan
  { id: 'taman-hiburan', label: 'Taman Hiburan', category: 'wisata', file: '/map-pins/poi/taman-hiburan.png', aliases: ['taman hiburan', 'waterpark', 'theme park', 'wahana'] },
  { id: 'kebun-binatang', label: 'Kebun Binatang', category: 'wisata', file: '/map-pins/poi/kebun-binatang.png', aliases: ['kebun binatang', 'taman safari', 'zoo'] },
  { id: 'taman', label: 'Taman Kota / Alun-Alun', category: 'wisata', file: '/map-pins/poi/taman.png', aliases: ['taman kota', 'alun-alun', 'alun alun', 'rth'] },
  { id: 'stadion', label: 'Stadion / Arena Olahraga', category: 'wisata', file: '/map-pins/poi/stadion.png', aliases: ['stadion', 'arena olahraga', 'gor', 'olahraga'] },

  // 13. Kuliner & Belanja
  { id: 'kuliner', label: 'Pusat Kuliner', category: 'wisata', file: '/map-pins/poi/kuliner.png', aliases: ['pusat kuliner', 'kuliner', 'restoran', 'rumah makan', 'foodcourt'] },
  { id: 'pasar-seni', label: 'Pasar Seni / Oleh-Oleh', category: 'wisata', file: '/map-pins/poi/pasar-seni.png', aliases: ['pasar seni', 'oleh-oleh', 'souvenir'] },
  { id: 'wisata-kota', label: 'Kawasan Wisata Kota', category: 'wisata', file: '/map-pins/poi/wisata-kota.png', aliases: ['kawasan wisata kota', 'wisata kota', 'malioboro'] },

  // 14. Desa & Agrowisata
  { id: 'desa-wisata', label: 'Desa Wisata', category: 'wisata', file: '/map-pins/poi/desa-wisata.png', aliases: ['desa wisata'] },
  { id: 'agrowisata', label: 'Agrowisata', category: 'wisata', file: '/map-pins/poi/agrowisata.png', aliases: ['agrowisata', 'kebun wisata'] },
  { id: 'bumi-perkemahan', label: 'Bumi Perkemahan', category: 'wisata', file: '/map-pins/poi/bumi-perkemahan.png', aliases: ['bumi perkemahan', 'camping', 'perkemahan'] },
  { id: 'spot-foto', label: 'Spot Wisata / Foto', category: 'wisata', file: '/map-pins/poi/spot-foto.png', aliases: ['objek wisata', 'landmark'] },
  { id: 'destinasi-lainnya', label: 'Destinasi Wisata Lainnya', category: 'wisata', file: '/map-pins/poi/destinasi-lainnya.png', aliases: ['destinasi wisata lainnya', 'destinasi'] },

  // 15. Tempat Ibadah
  { id: 'masjid', label: 'Masjid / Mushola / Islamic Center', category: 'ibadah', file: '/map-pins/poi/masjid.png', aliases: ['masjid', 'mushola', 'islamic center'] },
  { id: 'gereja-kubah', label: 'Gereja Katedral', category: 'ibadah', file: '/map-pins/poi/gereja-kubah.png', aliases: ['gereja katedral', 'katedral', 'basilika'] },
  { id: 'gereja-katolik', label: 'Gereja Katolik', category: 'ibadah', file: '/map-pins/poi/gereja-katolik.png', aliases: ['gereja katolik', 'katolik'] },
  { id: 'gereja', label: 'Gereja / Kapel', category: 'ibadah', file: '/map-pins/poi/gereja.png', aliases: ['gereja', 'kapel', 'paroki', 'kristen'] },
  { id: 'pura', label: 'Pura', category: 'ibadah', file: '/map-pins/poi/pura.png', aliases: ['pura', 'hindu'] },
  { id: 'vihara', label: 'Vihara / Pagoda', category: 'ibadah', file: '/map-pins/poi/vihara.png', aliases: ['vihara', 'wihara', 'pagoda'] },
  { id: 'wihara-buddha', label: 'Stupa / Buddha', category: 'ibadah', file: '/map-pins/poi/wihara-buddha.png', aliases: ['buddha', 'stupa'] },
  { id: 'klenteng', label: 'Klenteng', category: 'ibadah', file: '/map-pins/poi/klenteng.png', aliases: ['klenteng', 'kelenteng', 'konghucu'] },
  { id: 'litang', label: 'Litang', category: 'ibadah', file: '/map-pins/poi/litang.png', aliases: ['litang'] },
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
