import React, { useMemo } from 'react';
import { bpsDaerahFor, bpsWilayahFor } from '../../../data/regionMaster';
import type { CctvItem, PoldaItem, PolresItem } from '../../../types';
import type { MapPin } from '../petaFull/CommandOsmMap';
import type { TimeWindowId } from './TrafficAnalyticsRow';

type SchemeIconKind =
  | 'arah'
  | 'parkir'
  | 'barrier'
  | 'alihan'
  | 'cone'
  | 'heavy'
  | 'contra'
  | 'cfa';

type RegionSchemeItem = {
  icon: SchemeIconKind;
  label: string;
  subText: string;
};

type RegionReportCard = {
  key: string;
  name: string;
  subName: string;
  landmarkImg: string;
  totalVolume: number;
  inVal: number;
  outVal: number;
  cctvTotal: number;
  cctvOnline: number;
  gangguanCount: number;
  perMin: number;
  inSharePct: number;
  onlinePct: number;
  statusLabel: 'Relatif Lancar' | 'Terkendali' | 'Padat Terkendali';
  statusTone: 'green' | 'amber';
  topLocations: Array<{ name: string; volume: number; category: string }>;
  schemes: RegionSchemeItem[];
};

const CITY_LANDMARKS = [
  '/report-assets/city-medan.png',
  '/report-assets/city-bali.png',
  '/report-assets/city-solo.png',
  '/report-assets/city-jogja.png',
  '/report-assets/city-bandung.png',
];

function pickLandmark(name: string, index: number): string {
  const t = name.toLowerCase();
  if (/medan|sumut|sumatera utara|aceh|riau|padang|palembang/.test(t)) return '/report-assets/city-medan.png';
  if (/denpasar|bali|badung|gianyar|mataram|ntb|ntt/.test(t)) return '/report-assets/city-bali.png';
  if (/solo|surakarta|semarang|jateng|jawa tengah|klaten|boyolali/.test(t)) return '/report-assets/city-solo.png';
  if (/jogja|yogyakarta|sleman|bantul|kulon\s*progo|gunungkidul|diy/.test(t)) return '/report-assets/city-jogja.png';
  if (/bandung|jabar|jawa barat|bogor|bekasi|depok|jakarta|surabaya|jatim/.test(t)) return '/report-assets/city-bandung.png';
  return CITY_LANDMARKS[index % CITY_LANDMARKS.length];
}

function fmt(n: number): string {
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Math.round(n));
}

function fmtCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(Math.round(n));
}

function rowTotal(row: Record<string, unknown>): number {
  return (
    Number(
      row.total ??
        Number(row.motor || 0) +
          Number(row.minibus || row.mobil || 0) +
          Number(row.bus || 0) +
          Number(row.truck || row.truk || 0),
    ) || 0
  );
}

/** Multi-color vector icons matching the "Jenis Rekayasa" illustrations in the executive infographic */
function SchemeGlyph({ kind }: { kind: SchemeIconKind }) {
  switch (kind) {
    case 'arah':
      return (
        <svg viewBox="0 0 36 36" className="size-8 shrink-0">
          <path d="M12 29V11m0 0-4.5 4.5M12 11l4.5 4.5" fill="none" stroke="#0b72e7" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M24 29V11m0 0-4.5 4.5M24 11l4.5 4.5" fill="none" stroke="#1892ff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'parkir':
      return (
        <svg viewBox="0 0 36 36" className="size-8 shrink-0">
          <circle cx="18" cy="18" r="13" fill="#fff5f5" stroke="#e11d48" strokeWidth="3.2" />
          <path d="M14.5 24V12h4.8a3.8 3.8 0 0 1 0 7.6h-4.8" fill="none" stroke="#0f172a" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          <line x1="9" y1="9" x2="27" y2="27" stroke="#e11d48" strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      );
    case 'barrier':
      return (
        <svg viewBox="0 0 36 36" className="size-8 shrink-0">
          <rect x="4" y="10" width="28" height="10" rx="2" fill="#f97316" />
          <path d="M9 10l-4 10h4l4-10zm10 0-4 10h4l4-10zm10 0-4 10h4l3-7.5V10z" fill="#fde047" />
          <path d="M9 20v8M27 20v8" stroke="#475569" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
      );
    case 'alihan':
      return (
        <svg viewBox="0 0 36 36" className="size-8 shrink-0">
          <path d="M10 28v-8a7 7 0 0 1 7-7h9m0 0-4.5-4.5M26 13l-4.5 4.5" fill="none" stroke="#0b72e7" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'cone':
      return (
        <svg viewBox="0 0 36 36" className="size-8 shrink-0">
          <path d="M15 6h6l6 22H9z" fill="#f97316" />
          <path d="M13.2 13h9.6l1.1 4H12.1zm-1.9 7h13.4l1.1 4H10.2z" fill="#ffffff" />
          <rect x="6" y="27" width="24" height="3.5" rx="1.5" fill="#ea580c" />
        </svg>
      );
    case 'heavy':
      return (
        <svg viewBox="0 0 36 36" className="size-8 shrink-0">
          <circle cx="18" cy="18" r="13" fill="#fff5f5" stroke="#e11d48" strokeWidth="3" />
          <rect x="9.5" y="14" width="11" height="7" rx="1" fill="#1e293b" />
          <path d="M20.5 16h4l2 2.5V21h-6z" fill="#334155" />
          <circle cx="13" cy="22.5" r="2" fill="#0f172a" />
          <circle cx="23.5" cy="22.5" r="2" fill="#0f172a" />
          <line x1="9" y1="9" x2="27" y2="27" stroke="#e11d48" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'contra':
      return (
        <svg viewBox="0 0 36 36" className="size-8 shrink-0">
          <circle cx="18" cy="18" r="13" fill="#e0f2fe" stroke="#0284c7" strokeWidth="2.2" />
          <path d="M13 24v-9m0 0-3.5 3.5M13 15l3.5 3.5" fill="none" stroke="#0284c7" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M23 12v9m0 0-3.5-3.5M23 21l3.5-3.5" fill="none" stroke="#f97316" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'cfa':
      return (
        <svg viewBox="0 0 36 36" className="size-8 shrink-0">
          <circle cx="11" cy="11" r="2.6" fill="#0b72e7" />
          <path d="M8.5 25v-6.5a2.5 2.5 0 0 1 5 0V25" fill="#0b72e7" />
          <circle cx="18" cy="9.5" r="3" fill="#0369a1" />
          <path d="M14.8 26v-8a3.2 3.2 0 0 1 6.4 0v8" fill="#0369a1" />
          <circle cx="25" cy="11" r="2.6" fill="#0b72e7" />
          <path d="M22.5 25v-6.5a2.5 2.5 0 0 1 5 0V25" fill="#0b72e7" />
        </svg>
      );
  }
}

function GreenCheckIcon() {
  return (
    <svg viewBox="0 0 20 20" className="mt-0.5 size-4 shrink-0">
      <circle cx="10" cy="10" r="9" fill="#16a34a" />
      <path d="m6 10.2 2.6 2.6L14.2 7" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function StopwatchSvg({ className = 'size-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`shrink-0 text-[#093b82] ${className}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="10" y1="2" x2="14" y2="2" />
      <line x1="12" y1="2" x2="12" y2="5" />
      <path d="m18.5 6.5 1.5-1.5" />
      <circle cx="12" cy="13.5" r="7.5" />
      <polyline points="12 9.5 12 13.5 15 15" />
    </svg>
  );
}

function CarFrontSvg({ className = 'size-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`shrink-0 text-[#093b82] ${className}`} fill="currentColor">
      <path d="M5.5 11 7.2 6.5A2 2 0 0 1 9.08 5.2h5.84a2 2 0 0 1 1.88 1.3L18.5 11H20a1 1 0 0 1 1 1v5.5a1 1 0 0 1-1 1h-1v1.3a1.2 1.2 0 0 1-2.4 0V18.5H7.4v1.3a1.2 1.2 0 0 1-2.4 0V18.5H4a1 1 0 0 1-1-1V12a1 1 0 0 1 1-1h1.5Zm1.7 0h9.6l-1.15-3.3a.6.6 0 0 0-.57-.4H8.92a.6.6 0 0 0-.57.4L7.2 11Zm-.2 4.2a1.3 1.3 0 1 0 0-2.6 1.3 1.3 0 0 0 0 2.6Zm10 0a1.3 1.3 0 1 0 0-2.6 1.3 1.3 0 0 0 0 2.6Z" />
    </svg>
  );
}

export const ExecutiveReportPanel: React.FC<{
  areaLabel: string;
  periodLabel: string;
  timeWindow: TimeWindowId;
  cctvList: CctvItem[];
  countingRows: Array<Record<string, unknown>>;
  mapPins: MapPin[];
  poldaList: PoldaItem[];
  polresList: PolresItem[];
  kpi: {
    total: string;
    inVal: string;
    outVal: string;
    perMin: string;
  };
}> = ({
  areaLabel,
  periodLabel,
  timeWindow,
  cctvList,
  countingRows,
  mapPins,
  poldaList,
  polresList,
  kpi,
}) => {
  const minutes = timeWindow === '1h' ? 60 : timeWindow === '6h' ? 360 : timeWindow === '12h' ? 720 : 1440;

  const {
    regions,
    totalCctv,
    onlineCctv,
    totalGangguan,
    totalVolumeNum,
    totalInNum,
    totalOutNum,
    uniqueCategoryCount,
    dominantVehicle,
    statusSistem,
  } = useMemo(() => {
    const cctvPins = mapPins.filter((p) => p.kind === 'cctv');
    const gangguanPins = mapPins.filter((p) => p.kind === 'opsdal');

    const volByCctv = new Map<string, { total: number; inVal: number; outVal: number }>();
    let motorSum = 0;
    let mobilSum = 0;
    let trukSum = 0;
    let busSum = 0;
    let rawTotal = 0;
    let rawIn = 0;
    let rawOut = 0;

    for (const row of countingRows) {
      const t = rowTotal(row);
      const inPart = Number(row.in_total ?? row.inVal ?? Math.round(t * 0.51)) || 0;
      const outPart = Number(row.out_total ?? row.outVal ?? Math.max(0, t - inPart)) || 0;
      rawTotal += t;
      rawIn += inPart;
      rawOut += outPart;
      motorSum += Number(row.motor || 0) || 0;
      mobilSum += Number(row.minibus || row.mobil || 0) || 0;
      trukSum += Number(row.truck || row.truk || 0) || 0;
      busSum += Number(row.bus || 0) || 0;

      const key = String(row.stream_id || row.streamId || row.id_datacctv || row.nama_cctv || row.nama_titik || '')
        .trim()
        .toLowerCase();
      if (key) {
        const cur = volByCctv.get(key) || { total: 0, inVal: 0, outVal: 0 };
        cur.total += t;
        cur.inVal += inPart;
        cur.outVal += outPart;
        volByCctv.set(key, cur);
      }
    }

    const vehiclePairs = [
      { label: 'Motor', val: motorSum },
      { label: 'Mobil', val: mobilSum },
      { label: 'Truk', val: trukSum },
      { label: 'Bus', val: busSum },
    ].sort((a, b) => b.val - a.val);

    const poldaName = (id?: string) => {
      if (!id) return 'SMART CITY';
      const bps = bpsDaerahFor(id);
      const found = poldaList.find((p) => p.id_polda === id || bpsDaerahFor(p.id_polda) === bps);
      return found?.provinsi || found?.nama_polda || id;
    };
    const polresName = (id?: string) => {
      if (!id) return '';
      const bps = bpsWilayahFor(id);
      const found = polresList.find((r) => r.id_polres === id || bpsWilayahFor(r.id_polres) === bps);
      return found?.kabupaten_kota || found?.nama_polres || id;
    };

    const grouped = new Map<
      string,
      {
        name: string;
        subName: string;
        cctvs: Array<{ name: string; volume: number; inVal: number; outVal: number; category: string; online: boolean }>;
        gangguan: number;
      }
    >();

    const inferCityFromCctv = (cam: CctvItem): { key: string; name: string; subName: string } => {
      const rName = polresName(cam.id_wilayah);
      const pName = poldaName(cam.id_daerah);
      if (rName) return { key: `w:${rName.toLowerCase()}`, name: rName, subName: pName };
      const text = `${cam.nama_titik || ''} ${cam.penempatan || ''} ${cam.id_datacctv || ''}`.toLowerCase();
      if (/medan/.test(text)) return { key: 'c:medan', name: 'Medan', subName: 'SMART CITY' };
      if (/denpasar|bali|kuta|sanur|ngurah/.test(text)) return { key: 'c:bali', name: 'Denpasar (Bali)', subName: 'SMART CITY' };
      if (/solo|surakarta|tirtonadi|manahan/.test(text)) return { key: 'c:solo', name: 'Solo', subName: 'SMART CITY' };
      if (/jogja|yogyakarta|sleman|bantul|kulon\s*progo|malioboro|boro|giwangan/.test(text)) {
        return { key: 'c:jogja', name: 'Yogyakarta', subName: 'SMART CITY' };
      }
      if (/bandung|pasteur|gedebage/.test(text)) return { key: 'c:bandung', name: 'Bandung', subName: 'SMART CITY' };
      if (pName && pName !== 'SMART CITY') return { key: `p:${pName.toLowerCase()}`, name: pName, subName: 'PROVINSI' };
      return {
        key: 'c:lainnya',
        name: cam.penempatan && !/^indstream$/i.test(cam.penempatan) ? cam.penempatan : 'Wilayah Pantauan',
        subName: 'SMART CITY',
      };
    };

    const filteredCctvs =
      cctvPins.length > 0
        ? cctvList.filter((c) => cctvPins.some((p) => p.id === `cctv-${c.id_datacctv}`))
        : cctvList;

    const allCats = new Set<string>();
    for (const cam of filteredCctvs) {
      const catLabel = (cam.category || cam.fungsicctv || 'Traffic').trim();
      if (catLabel) allCats.add(catLabel.toUpperCase());
      const region = inferCityFromCctv(cam);
      const bucket = grouped.get(region.key) || {
        name: region.name,
        subName: region.subName,
        cctvs: [],
        gangguan: 0,
      };
      const vol =
        volByCctv.get(String(cam.id_datacctv || '').toLowerCase()) ||
        volByCctv.get(String(cam.nama_titik || '').toLowerCase()) || { total: 0, inVal: 0, outVal: 0 };
      const online = !/offline/i.test(cam.status_koneksi || '');
      bucket.cctvs.push({
        name: cam.nama_titik || cam.id_datacctv,
        volume: vol.total,
        inVal: vol.inVal,
        outVal: vol.outVal,
        category: catLabel,
        online,
      });
      grouped.set(region.key, bucket);
    }

    if (grouped.size === 0 && countingRows.length > 0) {
      for (const row of countingRows) {
        const name = String(row.polres || row.polda || areaLabel || 'Wilayah Utama');
        const key = name.toLowerCase();
        const t = rowTotal(row);
        const inVal = Math.round(t * 0.51);
        const outVal = Math.max(0, t - inVal);
        const cat = String(row.category || 'Traffic');
        allCats.add(cat.toUpperCase());
        const bucket = grouped.get(key) || { name, subName: 'SMART CITY', cctvs: [], gangguan: 0 };
        bucket.cctvs.push({
          name: String(row.nama_cctv || row.nama_titik || row.stream_id || 'Titik Pantau'),
          volume: t,
          inVal,
          outVal,
          category: cat,
          online: true,
        });
        grouped.set(key, bucket);
      }
    }

    for (const g of gangguanPins) {
      const text = `${g.title} ${g.detail} ${g.place}`.toLowerCase();
      for (const [, b] of grouped) {
        if (text.includes(b.name.toLowerCase().split(' ')[0])) {
          b.gangguan += 1;
          break;
        }
      }
    }

    const mapCategoryToScheme = (catRaw: string, count: number, fallbackIdx: number): RegionSchemeItem => {
      const c = catRaw.toLowerCase();
      if (/tol|contra/.test(c)) return { icon: 'contra', label: 'Koridor Tol', subText: `${count} Titik` };
      if (/batas|gerbang|alihan/.test(c)) return { icon: 'alihan', label: 'Batas Wilayah', subText: `${count} Titik` };
      if (/obvit|vital|bandara|gereja|masjid/.test(c)) return { icon: 'parkir', label: 'Objek Vital', subText: `${count} Titik` };
      if (/wisata|malioboro|cfa|pantai/.test(c)) return { icon: 'cfa', label: 'Kawasan Wisata', subText: `${count} Titik` };
      if (/berat|truk|logistik/.test(c)) return { icon: 'heavy', label: 'Jalur Logistik', subText: `${count} Titik` };
      if (/dalam\s*kota|arteri|streaming|cctv|traffic/.test(c)) {
        const defaults: Array<{ icon: SchemeIconKind; label: string }> = [
          { icon: 'arah', label: 'Arteri Kota' },
          { icon: 'cone', label: 'Titik Pantau' },
          { icon: 'barrier', label: 'Simpang Utama' },
        ];
        const picked = defaults[fallbackIdx % defaults.length];
        return { icon: picked.icon, label: picked.label, subText: `${count} Titik` };
      }
      return { icon: 'arah', label: catRaw.slice(0, 16), subText: `${count} Titik` };
    };

    const sortedEntries = Array.from(grouped.entries())
      .sort((a, b) => {
        const volA = a[1].cctvs.reduce((s, c) => s + c.volume, 0);
        const volB = b[1].cctvs.reduce((s, c) => s + c.volume, 0);
        return volB - volA || b[1].cctvs.length - a[1].cctvs.length;
      })
      .slice(0, 5);

    const regionCards: RegionReportCard[] = sortedEntries.map(([key, b], idx) => {
      const totalVolume = b.cctvs.reduce((s, c) => s + c.volume, 0);
      const inVal = b.cctvs.reduce((s, c) => s + c.inVal, 0);
      const outVal = b.cctvs.reduce((s, c) => s + c.outVal, 0);
      const cctvTotal = b.cctvs.length;
      const cctvOnline = b.cctvs.filter((c) => c.online).length;
      const perMin = totalVolume / minutes;
      const inSharePct = totalVolume > 0 ? Math.round((inVal / totalVolume) * 100) : 50;
      const onlinePct = cctvTotal > 0 ? Math.round((cctvOnline / cctvTotal) * 100) : 100;
      const loadPerCam = cctvTotal > 0 ? totalVolume / cctvTotal : totalVolume;

      const statusLabel: RegionReportCard['statusLabel'] =
        b.gangguan >= 3 || loadPerCam > 6000
          ? 'Padat Terkendali'
          : b.gangguan >= 1 || loadPerCam > 2000
            ? 'Terkendali'
            : 'Relatif Lancar';
      const statusTone: RegionReportCard['statusTone'] =
        statusLabel === 'Padat Terkendali' ? 'amber' : 'green';

      const topLocations = b.cctvs
        .slice()
        .sort((a, c) => c.volume - a.volume)
        .slice(0, 3)
        .map((c) => ({ name: c.name, volume: c.volume, category: c.category }));

      const catMap = new Map<string, number>();
      for (const c of b.cctvs) {
        const label = c.category.trim() || 'Arteri';
        catMap.set(label, (catMap.get(label) || 0) + 1);
      }
      const rawCats = Array.from(catMap.entries())
        .sort((a, c) => c[1] - a[1])
        .slice(0, 3);

      const schemes: RegionSchemeItem[] = rawCats.map(([cat, cnt], sIdx) => mapCategoryToScheme(cat, cnt, sIdx));
      if (schemes.length < 3) {
        schemes.push({ icon: 'cone', label: 'CCTV Online', subText: `${cctvOnline}/${cctvTotal}` });
      }
      if (schemes.length < 3) {
        schemes.push({ icon: 'barrier', label: 'Gangguan', subText: `${b.gangguan} Titik` });
      }

      return {
        key,
        name: b.name,
        subName: b.subName,
        landmarkImg: pickLandmark(b.name, idx),
        totalVolume,
        inVal,
        outVal,
        cctvTotal,
        cctvOnline,
        gangguanCount: b.gangguan,
        perMin,
        inSharePct,
        onlinePct,
        statusLabel,
        statusTone,
        topLocations,
        schemes: schemes.slice(0, 3),
      };
    });

    const onlineCount = filteredCctvs.filter((c) => !/offline/i.test(c.status_koneksi || '')).length;
    const statusSistem: string = gangguanPins.length >= 5 ? 'Siaga' : 'Efektif';

    return {
      regions: regionCards,
      totalCctv: filteredCctvs.length,
      onlineCctv: onlineCount,
      totalGangguan: gangguanPins.length,
      totalVolumeNum: rawTotal,
      totalInNum: rawIn,
      totalOutNum: rawOut,
      uniqueCategoryCount: Math.max(1, allCats.size),
      dominantVehicle: vehiclePairs[0]?.val > 0 ? vehiclePairs[0] : null,
      statusSistem,
    };
  }, [mapPins, cctvList, countingRows, poldaList, polresList, areaLabel, minutes]);

  const peakRegion = regions[0];
  const maxBar = Math.max(1, ...regions.flatMap((r) => [r.inVal, r.outVal]));
  const yTicks = [maxBar, Math.round(maxBar * 0.75), Math.round(maxBar * 0.5), Math.round(maxBar * 0.25), 0];

  return (
    <div className="exec-report-root flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto bg-gradient-to-b from-[#b9dffb] via-[#e4f2fe] to-[#cbe5fb] px-3 py-2.5 font-['Roboto_Condensed',Roboto,sans-serif] text-[#0b2548] sm:px-4">
      <style>{`
        @media print {
          body * { visibility: hidden; }
          .exec-report-root, .exec-report-root * { visibility: visible; }
          .exec-report-root {
            position: fixed !important;
            inset: 0 !important;
            overflow: visible !important;
            height: auto !important;
            padding: 10px !important;
          }
          .exec-no-print { display: none !important; }
        }
      `}</style>

      {/* 1. TOP BANNER INFOGRAFIK (Logo + Cone 3D + Judul + Pita Kuning + Foto Jalan Raya) */}
      <div className="relative overflow-hidden rounded-[18px] border-2 border-[#1e6fd9] bg-gradient-to-r from-[#021d50] via-[#073b88] to-[#0a4da8] px-4 py-2.5 text-white shadow-[0_8px_24px_rgba(3,34,88,0.35)]">
        {/* Foto Jalan Raya di Sisi Kanan dengan Fade Halus */}
        <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-[42%] overflow-hidden md:block">
          <img
            src="/report-assets/banner-highway.jpg"
            alt=""
            className="h-full w-full object-cover object-right opacity-85"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#073b88] via-[#073b88]/60 to-transparent" />
        </div>

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3.5">
            <img
              src="/logo-korlantas.png"
              alt="Logo Korlantas"
              className="h-[54px] w-auto shrink-0 object-contain drop-shadow-[0_3px_8px_rgba(0,0,0,0.45)] sm:h-[60px]"
            />
            <img
              src="/report-assets/cone.png"
              alt=""
              className="hidden h-[56px] w-auto shrink-0 object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.45)] sm:block"
            />
            <div className="leading-none">
              <p className="text-[12px] font-extrabold uppercase tracking-[1.6px] text-[#dbeeff] sm:text-[14px]">
                LAPORAN EKSEKUTIF
              </p>
              <h2 className="mt-0.5 text-xl font-black uppercase tracking-wide text-white drop-shadow sm:text-[28px]">
                REKAYASA &amp; PANTAUAN LALU LINTAS
              </h2>
              <div className="mt-1.5 inline-block -skew-x-12 rounded-[5px] bg-gradient-to-r from-[#ffe03b] via-[#ffc700] to-[#f5a600] px-3.5 py-1 shadow-md">
                <span className="block skew-x-12 text-[11.5px] font-black uppercase tracking-wider text-[#081b38] sm:text-[13px]">
                  {areaLabel.toUpperCase()} – {regions.length} WILAYAH
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2.5 rounded-xl border border-white/25 bg-[#031d4e]/80 px-3.5 py-2 backdrop-blur-sm">
              <svg viewBox="0 0 24 24" className="size-7 shrink-0 text-white" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="4" width="18" height="17" rx="2.5" />
                <line x1="8" y1="2.5" x2="8" y2="6" />
                <line x1="16" y1="2.5" x2="16" y2="6" />
                <line x1="3" y1="9.5" x2="21" y2="9.5" />
                <path d="M8 13.5h2v2H8zm5 0h2v2h-2zm-5 3.5h2v2H8z" fill="currentColor" stroke="none" />
              </svg>
              <div className="leading-tight">
                <p className="text-[11px] font-semibold text-[#bfdfff]">Periode Monitoring</p>
                <p className="text-sm font-extrabold text-white sm:text-[15px]">{periodLabel}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="exec-no-print flex h-[42px] items-center gap-1.5 rounded-xl border border-[#ffe047] bg-gradient-to-b from-[#ffe46b] to-[#ffb800] px-3.5 text-xs font-black uppercase tracking-wide text-[#081b38] shadow-lg transition hover:brightness-105"
            >
              <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 9V3h12v6" />
                <rect x="3" y="9" width="18" height="9" rx="2" />
                <path d="M6 15h12v6H6z" fill="#ffffff" />
              </svg>
              <span>Cetak / PDF</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. BARIS 5 KAPSUL KPI DUA-WARNA (Persis Desain Infografik) */}
      <div className="rounded-[20px] border border-white/80 bg-white/55 p-2 shadow-[0_6px_20px_rgba(11,64,138,0.14)] backdrop-blur-sm">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          {/* KPI 1: Total Lokasi */}
          <div className="relative flex min-h-[76px] items-stretch overflow-hidden rounded-[15px] border border-[#5ba8ea] bg-gradient-to-r from-[#043478] via-[#094da3] to-[#cbe6fc] shadow">
            <div className="flex w-[74px] shrink-0 items-center justify-center bg-gradient-to-b from-[#063f8c] to-[#032356] text-white">
              <svg viewBox="0 0 36 36" className="size-10" fill="none">
                <path d="M18 5a7.5 7.5 0 0 0-7.5 7.5c0 5.4 7.5 13 7.5 13s7.5-7.6 7.5-13A7.5 7.5 0 0 0 18 5Zm0 10.2a2.7 2.7 0 1 1 0-5.4 2.7 2.7 0 0 1 0 5.4Z" fill="#ffffff" />
                <path d="M7 25.5 12 22h12l5 3.5-3.5 4.5h-15L7 25.5Z" stroke="#93c5fd" strokeWidth="2" strokeLinejoin="round" />
              </svg>
            </div>
            <div className="flex min-w-0 flex-1 flex-col justify-center bg-gradient-to-b from-[#e4f2fe] to-[#b7dcf8] px-3">
              <p className="truncate text-[11px] font-bold leading-tight text-[#063373]">Total Lokasi CCTV</p>
              <p className="text-[22px] font-black leading-tight tabular-nums text-[#081f44]">{fmt(totalCctv)} Titik</p>
            </div>
          </div>

          {/* KPI 2: Kategori / Skema */}
          <div className="relative flex min-h-[76px] items-stretch overflow-hidden rounded-[15px] border border-[#5ba8ea] bg-gradient-to-r from-[#043478] via-[#094da3] to-[#cbe6fc] shadow">
            <div className="flex w-[74px] shrink-0 items-center justify-center bg-gradient-to-b from-[#063f8c] to-[#032356] text-white">
              <CarFrontSvg className="size-9 !text-white" />
            </div>
            <div className="flex min-w-0 flex-1 flex-col justify-center bg-gradient-to-b from-[#e4f2fe] to-[#b7dcf8] px-3">
              <p className="truncate text-[11px] font-bold leading-tight text-[#063373]">Kategori Pantauan</p>
              <p className="text-[22px] font-black leading-tight tabular-nums text-[#081f44]">{fmt(uniqueCategoryCount)} Jenis</p>
            </div>
          </div>

          {/* KPI 3: Rata-rata Arus / Menit */}
          <div className="relative flex min-h-[76px] items-stretch overflow-hidden rounded-[15px] border border-[#5ba8ea] bg-gradient-to-r from-[#043478] via-[#094da3] to-[#cbe6fc] shadow">
            <div className="flex w-[74px] shrink-0 items-center justify-center bg-gradient-to-b from-[#063f8c] to-[#032356] text-white">
              <svg viewBox="0 0 32 32" className="size-9" fill="#ffffff">
                <rect x="5" y="18" width="5" height="9" rx="1" />
                <rect x="13.5" y="13" width="5" height="14" rx="1" />
                <rect x="22" y="7" width="5" height="20" rx="1" />
              </svg>
            </div>
            <div className="flex min-w-0 flex-1 flex-col justify-center bg-gradient-to-b from-[#e4f2fe] to-[#b7dcf8] px-3">
              <p className="truncate text-[11px] font-bold leading-tight text-[#063373]">Rata-rata Arus / Menit</p>
              <p className="text-[22px] font-black leading-tight tabular-nums text-[#15803d]">▲ {kpi.perMin}</p>
            </div>
          </div>

          {/* KPI 4: Total Arus Kendaraan */}
          <div className="relative flex min-h-[76px] items-stretch overflow-hidden rounded-[15px] border border-[#5ba8ea] bg-gradient-to-r from-[#043478] via-[#094da3] to-[#cbe6fc] shadow">
            <div className="flex w-[74px] shrink-0 items-center justify-center bg-gradient-to-b from-[#063f8c] to-[#032356] text-white">
              <svg viewBox="0 0 36 32" className="size-10" fill="#ffffff">
                <path d="M5 17.5 6.5 13h9l1.5 4.5H18a1 1 0 0 1 1 1v4.5h-2v1.5h-2V23H7v1.5H5V23H3.5v-4.5a1 1 0 0 1 1-1H5Zm13-3 1.5-4.5h9L30 14.5h1a1 1 0 0 1 1 1V20h-2v1.5h-2V20h-7v1.5h-2V20h-1Z" />
              </svg>
            </div>
            <div className="flex min-w-0 flex-1 flex-col justify-center bg-gradient-to-b from-[#e4f2fe] to-[#b7dcf8] px-3">
              <p className="truncate text-[11px] font-bold leading-tight text-[#063373]">Total Arus Kendaraan</p>
              <p className="truncate text-[21px] font-black leading-tight tabular-nums text-[#15803d]">{kpi.total}</p>
            </div>
          </div>

          {/* KPI 5: Status Implementasi */}
          <div className="relative flex min-h-[76px] items-stretch overflow-hidden rounded-[15px] border border-[#5ba8ea] bg-gradient-to-r from-[#043478] to-[#0a4da4] text-white shadow">
            <div className="flex w-[74px] shrink-0 items-center justify-center">
              <svg viewBox="0 0 36 36" className="size-11" fill="none">
                <path d="M18 4 7 8.5v8.8C7 24.4 11.7 30.6 18 32c6.3-1.4 11-7.6 11-14.7V8.5L18 4Z" fill="#ffffff" />
                <path d="m13.2 18.2 3.2 3.2 6.6-6.8" stroke="#063b84" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <div className="flex min-w-0 flex-1 flex-col justify-center pr-3">
              <p className="text-[11.5px] font-bold leading-tight text-[#d7ebff]">Status Implementasi</p>
              <div className="mt-1">
                <span className="inline-block rounded-full border-2 border-[#bbf7d0] bg-gradient-to-b from-[#22c55e] to-[#15803d] px-4 py-0.5 text-[15px] font-black tracking-wide text-white shadow">
                  {statusSistem}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3. BARIS 5 KARTU SMART CITY / WILAYAH DENGAN ILUSTRASI LANDMARK & IKON VEKTOR */}
      <div className={`grid grid-cols-1 gap-2.5 md:grid-cols-2 ${regions.length >= 4 ? 'xl:grid-cols-5' : regions.length === 3 ? 'xl:grid-cols-3' : 'xl:grid-cols-2'}`}>
        {regions.length === 0 ? (
          <div className="col-span-full rounded-[18px] border border-[#7cbcf2] bg-white p-6 text-center text-sm font-bold text-slate-600 shadow">
            Belum ada data wilayah untuk ditampilkan pada periode ini.
          </div>
        ) : (
          regions.map((reg) => (
            <div
              key={reg.key}
              className="flex flex-col justify-between overflow-hidden rounded-[18px] border-[1.5px] border-[#6fb6f0] bg-white shadow-[0_8px_20px_rgba(9,56,125,0.15)]"
            >
              <div>
                {/* Header Kota + Landmark Asli */}
                <div className="relative flex h-[74px] items-center overflow-hidden bg-gradient-to-r from-[#042f6e] via-[#08479e] to-[#0f62c9] px-3 text-white">
                  <img
                    src={reg.landmarkImg}
                    alt=""
                    className="pointer-events-none absolute bottom-0 right-0 h-full w-[56%] object-cover object-right-bottom"
                  />
                  <div className="relative z-10 flex max-w-[66%] items-center gap-2">
                    <svg viewBox="0 0 24 24" className="size-7 shrink-0 drop-shadow" fill="#ffffff">
                      <path d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5Z" />
                    </svg>
                    <div className="min-w-0 leading-none">
                      <p className="truncate text-[10px] font-extrabold uppercase tracking-wider text-[#b7dcff]">
                        {reg.subName}
                      </p>
                      <h3 className="mt-0.5 truncate text-[18px] font-black uppercase tracking-tight text-white drop-shadow">
                        {reg.name}
                      </h3>
                    </div>
                  </div>
                </div>

                {/* Status Lalu Lintas */}
                <div className="flex items-center justify-between gap-1.5 px-2.5 pt-2.5">
                  <span className="rounded-full bg-[#073b84] px-2.5 py-0.5 text-[10.5px] font-extrabold text-white">
                    Status Lalu Lintas
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-[#f1f7fe] px-2.5 py-0.5 text-[11px] font-extrabold text-[#0b2548]">
                    <span
                      className={`size-2.5 rounded-full ${
                        reg.statusTone === 'amber' ? 'bg-amber-500' : 'bg-[#22c55e]'
                      }`}
                    />
                    {reg.statusLabel}
                  </span>
                </div>

                {/* Lokasi Prioritas */}
                <div className="px-2.5 pt-2">
                  <span className="inline-block rounded-full bg-[#073b84] px-2.5 py-0.5 text-[10.5px] font-extrabold text-white">
                    Lokasi Prioritas
                  </span>
                  <ul className="mt-1.5 flex flex-col gap-1">
                    {reg.topLocations.map((loc) => (
                      <li key={loc.name} className="flex items-center justify-between gap-1.5 text-[11.5px] text-[#0f294d]">
                        <div className="flex min-w-0 flex-1 items-center gap-1.5">
                          <svg viewBox="0 0 16 16" className="size-3.5 shrink-0 text-[#0949a3]" fill="currentColor">
                            <path d="M8 1.5a4.5 4.5 0 0 0-4.5 4.5c0 3.2 4.5 8.5 4.5 8.5s4.5-5.3 4.5-8.5A4.5 4.5 0 0 0 8 1.5Zm0 6.2a1.7 1.7 0 1 1 0-3.4 1.7 1.7 0 0 1 0 3.4Z" />
                          </svg>
                          <span className="truncate font-bold">{loc.name}</span>
                        </div>
                        <span className="shrink-0 rounded bg-[#e5f1fd] px-1.5 py-0.2 text-[10px] font-black tabular-nums text-[#073b84]">
                          {fmtCompact(loc.volume)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Jenis Rekayasa / Skema Kategori (3 Ikon Berwarna + Divider Vertikal) */}
                <div className="px-2.5 pt-2.5">
                  <span className="inline-block rounded-full bg-[#073b84] px-2.5 py-0.5 text-[10.5px] font-extrabold text-white">
                    Jenis &amp; Sebaran Titik
                  </span>
                  <div className="mt-2 grid grid-cols-3 divide-x divide-slate-200 pb-1 text-center">
                    {reg.schemes.map((sc, sIdx) => (
                      <div key={`${sc.label}-${sIdx}`} className="flex flex-col items-center px-1">
                        <SchemeGlyph kind={sc.icon} />
                        <p className="mt-1 line-clamp-2 text-[10.5px] font-extrabold leading-tight text-[#0f294d]">
                          {sc.label}
                        </p>
                        <span className="text-[10px] font-bold text-[#0b5ac2]">{sc.subText}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Footer 2 Metrik (Stopwatch & Mobil + Nilai Hijau Tebal) */}
              <div className="mt-2 grid grid-cols-2 gap-1.5 border-t border-[#cbe3fb] bg-gradient-to-b from-[#f3f9ff] to-[#e4f1fd] px-2.5 py-2">
                <div className="flex items-center gap-1.5">
                  <StopwatchSvg className="size-6" />
                  <div className="min-w-0 leading-tight">
                    <p className="truncate text-[10px] font-bold text-[#1e3a5f]">Arus / Menit</p>
                    <p className="text-[15px] font-black tabular-nums text-[#15803d]">
                      ▲ {reg.perMin.toFixed(1)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <CarFrontSvg className="size-6" />
                  <div className="min-w-0 leading-tight">
                    <p className="truncate text-[10px] font-bold text-[#1e3a5f]">Total Arus</p>
                    <p className="text-[15px] font-black tabular-nums text-[#15803d]">
                      {fmtCompact(reg.totalVolume)}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* 4. PANEL BAWAH: GRAFIK PERBANDINGAN, REKAPITULASI, KESIMPULAN (PITA KUNING), SARAN (PITA KUNING) */}
      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-12">
        {/* Panel 1: Perbandingan Arus Lalu Lintas */}
        <div className="flex flex-col justify-between overflow-hidden rounded-[18px] border-[1.5px] border-[#6fb6f0] bg-white shadow-[0_8px_20px_rgba(9,56,125,0.14)] xl:col-span-4">
          <div className="flex items-center gap-2 bg-gradient-to-r from-[#053375] to-[#0b56b8] px-3.5 py-2 text-white">
            <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="currentColor">
              <rect x="3" y="13" width="4" height="8" rx="1" />
              <rect x="10" y="9" width="4" height="12" rx="1" />
              <rect x="17" y="4" width="4" height="17" rx="1" />
            </svg>
            <h4 className="truncate text-[13.5px] font-black uppercase tracking-wide">
              PERBANDINGAN ARUS LALU LINTAS WILAYAH
            </h4>
          </div>

          <div className="flex flex-1 flex-col justify-between px-3 pb-2.5 pt-3">
            <div className="relative flex h-[138px] pl-9">
              {/* Y-Axis Ticks & Gridlines */}
              <div className="pointer-events-none absolute inset-0 flex flex-col justify-between pb-5">
                {yTicks.map((val, idx) => (
                  <div key={idx} className="flex items-center gap-1.5">
                    <span className="w-7 text-right text-[10px] font-bold tabular-nums text-slate-600">
                      {fmtCompact(val)}
                    </span>
                    <div className="h-px flex-1 bg-slate-200" />
                  </div>
                ))}
              </div>

              {/* Paired Glossy Bars */}
              <div className="relative z-10 flex flex-1 items-end justify-around gap-2 pb-5 pt-3">
                {regions.map((r) => {
                  const inH = Math.max(6, Math.round((r.inVal / maxBar) * 90));
                  const outH = Math.max(6, Math.round((r.outVal / maxBar) * 90));
                  return (
                    <div key={r.key} className="flex min-w-0 flex-1 flex-col items-center">
                      <div className="flex items-end gap-1">
                        <div className="flex flex-col items-center">
                          <span className="mb-0.5 text-[10px] font-black tabular-nums text-[#083b82]">
                            {fmtCompact(r.inVal)}
                          </span>
                          <div
                            className="w-4 rounded-t-[4px] bg-gradient-to-b from-[#2998ff] to-[#065ad8] shadow-xs sm:w-5"
                            style={{ height: inH }}
                          />
                        </div>
                        <div className="flex flex-col items-center">
                          <span className="mb-0.5 text-[10px] font-black tabular-nums text-[#b45309]">
                            {fmtCompact(r.outVal)}
                          </span>
                          <div
                            className="w-4 rounded-t-[4px] bg-gradient-to-b from-[#ffe14d] to-[#f59e0b] shadow-xs sm:w-5"
                            style={{ height: outH }}
                          />
                        </div>
                      </div>
                      <span className="mt-1 w-full truncate text-center text-[10.5px] font-extrabold text-[#0b2548]">
                        {r.name}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="mt-1 flex items-center justify-center gap-4 text-[11px] font-bold text-[#0f294d]">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-3 rounded-[3px] bg-gradient-to-b from-[#2998ff] to-[#065ad8]" />
                Arus Masuk (IN)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-3 rounded-[3px] bg-gradient-to-b from-[#ffe14d] to-[#f59e0b]" />
                Arus Keluar (OUT)
              </span>
            </div>
          </div>
        </div>

        {/* Panel 2: Rekapitulasi Wilayah */}
        <div className="flex flex-col justify-between overflow-hidden rounded-[18px] border-[1.5px] border-[#6fb6f0] bg-white shadow-[0_8px_20px_rgba(9,56,125,0.14)] xl:col-span-2">
          <div className="flex items-center gap-2 bg-gradient-to-r from-[#053375] to-[#0b56b8] px-3 py-2 text-white">
            <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <path d="M3 9h18M8 13h3m-3 3.5h5" strokeLinecap="round" />
            </svg>
            <h4 className="truncate text-[13px] font-black uppercase tracking-wide">
              REKAPITULASI {regions.length} WILAYAH
            </h4>
          </div>

          <div className="grid flex-1 grid-cols-2 gap-2 p-2.5 xl:grid-cols-1 2xl:grid-cols-2">
            <div className="flex flex-col items-center justify-between rounded-xl border border-[#cde3fa] bg-gradient-to-b from-[#f4f9ff] to-[#e6f2fe] px-2 py-2.5 text-center">
              <StopwatchSvg className="size-8" />
              <p className="text-[10.5px] font-extrabold leading-tight text-[#0b2548]">
                Total Arus Masuk (IN)
              </p>
              <p className="text-lg font-black tabular-nums text-[#15803d]">▲ {kpi.inVal}</p>
            </div>
            <div className="flex flex-col items-center justify-between rounded-xl border border-[#cde3fa] bg-gradient-to-b from-[#f4f9ff] to-[#e6f2fe] px-2 py-2.5 text-center">
              <CarFrontSvg className="size-8" />
              <p className="text-[10.5px] font-extrabold leading-tight text-[#0b2548]">
                Total Arus Keluar (OUT)
              </p>
              <p className="text-lg font-black tabular-nums text-[#15803d]">▼ {kpi.outVal}</p>
            </div>
          </div>
        </div>

        {/* Panel 3: Kesimpulan (Header Pita Kuning + Ikon Clipboard + Checklist Hijau) */}
        <div className="flex flex-col overflow-hidden rounded-[18px] border-[1.5px] border-[#6fb6f0] bg-white shadow-[0_8px_20px_rgba(9,56,125,0.14)] xl:col-span-3">
          <div className="flex items-center">
            <div className="flex items-center gap-2 rounded-br-[18px] bg-gradient-to-r from-[#ffe033] to-[#f7b500] px-4 py-2 text-[#081b38] shadow-xs">
              <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="5" y="4" width="14" height="17" rx="2" />
                <path d="M9 4.5h6v2H9zM8.5 11h7m-7 3.5h7m-7 3.5h4.5" />
              </svg>
              <h4 className="text-[14px] font-black uppercase tracking-wide">KESIMPULAN</h4>
            </div>
          </div>
          <ul className="flex flex-1 flex-col justify-center gap-2 p-3 text-[12px] leading-snug text-[#0f294d]">
            <li className="flex items-start gap-2">
              <GreenCheckIcon />
              <span>
                Pemantauan lalu lintas pada <strong>{fmt(totalCctv)} titik CCTV</strong> ({fmt(onlineCctv)} aktif) berjalan{' '}
                <strong>{statusSistem.toLowerCase()}</strong>, mencatat total <strong>{fmt(totalVolumeNum)} kendaraan</strong>.
              </span>
            </li>
            {peakRegion ? (
              <li className="flex items-start gap-2">
                <GreenCheckIcon />
                <span>
                  Kondisi umum terkendali, dengan volume tertinggi di <strong>{peakRegion.name}</strong> (
                  {fmt(peakRegion.totalVolume)} kendaraan · {peakRegion.statusLabel}).
                </span>
              </li>
            ) : null}
            <li className="flex items-start gap-2">
              <GreenCheckIcon />
              <span>
                {dominantVehicle ? `Arus didominasi ${dominantVehicle.label} (${fmt(dominantVehicle.val)} unit). ` : ''}
                Terpantau <strong>{fmt(totalGangguan)} titik gangguan</strong> sepanjang periode monitoring.
              </span>
            </li>
          </ul>
        </div>

        {/* Panel 4: Saran (Header Pita Kuning + Ikon Gear + Checklist Hijau) */}
        <div className="flex flex-col overflow-hidden rounded-[18px] border-[1.5px] border-[#6fb6f0] bg-white shadow-[0_8px_20px_rgba(9,56,125,0.14)] xl:col-span-3">
          <div className="flex items-center">
            <div className="flex items-center gap-2 rounded-br-[18px] bg-gradient-to-r from-[#ffe033] to-[#f7b500] px-4 py-2 text-[#081b38] shadow-xs">
              <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
              <h4 className="text-[14px] font-black uppercase tracking-wide">SARAN</h4>
            </div>
          </div>
          <ul className="flex flex-1 flex-col justify-center gap-2 p-3 text-[12px] leading-snug text-[#0f294d]">
            {peakRegion ? (
              <li className="flex items-start gap-2">
                <GreenCheckIcon />
                <span>
                  Pertahankan pemantauan &amp; siapkan skenario penguraian arus di titik prioritas{' '}
                  <strong>{peakRegion.name}</strong> ({peakRegion.topLocations[0]?.name || 'koridor utama'}).
                </span>
              </li>
            ) : null}
            {totalCctv - onlineCctv > 0 ? (
              <li className="flex items-start gap-2">
                <GreenCheckIcon />
                <span>
                  Optimalkan pemeliharaan pada <strong>{fmt(totalCctv - onlineCctv)} kamera offline</strong> agar analitik
                  real-time tetap menyeluruh.
                </span>
              </li>
            ) : (
              <li className="flex items-start gap-2">
                <GreenCheckIcon />
                <span>
                  Optimalkan pemanfaatan seluruh CCTV analitik ({fmt(onlineCctv)} online) dan informasi rekayasa secara real-time.
                </span>
              </li>
            )}
            <li className="flex items-start gap-2">
              <GreenCheckIcon />
              <span>
                Tingkatkan koordinasi petugas lapangan bila laju arus melampaui <strong>{kpi.perMin} kend/menit</strong>.
              </span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
};
