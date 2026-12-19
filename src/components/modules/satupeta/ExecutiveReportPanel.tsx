import React, { useMemo } from 'react';
import { bpsDaerahFor, bpsWilayahFor } from '../../../data/regionMaster';
import type { CctvItem, PoldaItem, PolresItem } from '../../../types';
import type { MapPin } from '../petaFull/CommandOsmMap';
import type { TimeWindowId } from './TrafficAnalyticsRow';

type RegionReportCard = {
  key: string;
  name: string;
  subName: string;
  totalVolume: number;
  inVal: number;
  outVal: number;
  cctvTotal: number;
  cctvOnline: number;
  gangguanCount: number;
  perMin: number;
  statusLabel: 'Relatif Lancar' | 'Terkendali' | 'Padat Terkendali';
  statusTone: 'green' | 'amber';
  topLocations: Array<{ name: string; volume: number; category: string }>;
  categories: Array<{ label: string; count: number }>;
};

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

      const key = String(row.stream_id || row.streamId || row.id_datacctv || row.nama_cctv || row.nama_titik || '').trim().toLowerCase();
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
      if (!id) return 'Nasional';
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
      if (/medan/.test(text)) return { key: 'c:medan', name: 'Medan', subName: 'Sumatera Utara' };
      if (/denpasar|bali|kuta|sanur|ngurah/.test(text)) return { key: 'c:bali', name: 'Denpasar (Bali)', subName: 'Bali' };
      if (/solo|surakarta|tirtonadi|manahan/.test(text)) return { key: 'c:solo', name: 'Solo', subName: 'Jawa Tengah' };
      if (/jogja|yogyakarta|sleman|bantul|kulon\s*progo|malioboro|boro|giwangan/.test(text)) {
        return { key: 'c:jogja', name: 'Yogyakarta', subName: 'DI Yogyakarta' };
      }
      if (/bandung|pasteur|gedebage/.test(text)) return { key: 'c:bandung', name: 'Bandung', subName: 'Jawa Barat' };
      if (pName && pName !== 'Nasional') return { key: `p:${pName.toLowerCase()}`, name: pName, subName: 'Provinsi' };
      return { key: 'c:lainnya', name: cam.penempatan && !/^indstream$/i.test(cam.penempatan) ? cam.penempatan : 'Wilayah Pantauan', subName: areaLabel };
    };

    const filteredCctvs = cctvPins.length > 0
      ? cctvList.filter((c) => cctvPins.some((p) => p.id === `cctv-${c.id_datacctv}`))
      : cctvList;

    for (const cam of filteredCctvs) {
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
        category: cam.category || cam.fungsicctv || 'CCTV',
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
        const bucket = grouped.get(key) || { name, subName: areaLabel, cctvs: [], gangguan: 0 };
        bucket.cctvs.push({
          name: String(row.nama_cctv || row.nama_titik || row.stream_id || 'Titik Pantau'),
          volume: t,
          inVal,
          outVal,
          category: String(row.category || 'Traffic'),
          online: true,
        });
        grouped.set(key, bucket);
      }
    }

    for (const g of gangguanPins) {
      const text = `${g.title} ${g.detail} ${g.place}`.toLowerCase();
      let matchedKey: string | null = null;
      for (const [k, b] of grouped) {
        if (text.includes(b.name.toLowerCase().split(' ')[0])) {
          matchedKey = k;
          break;
        }
      }
      if (matchedKey) grouped.get(matchedKey)!.gangguan += 1;
    }

    const regionCards: RegionReportCard[] = Array.from(grouped.entries())
      .map(([key, b]) => {
        const totalVolume = b.cctvs.reduce((s, c) => s + c.volume, 0);
        const inVal = b.cctvs.reduce((s, c) => s + c.inVal, 0);
        const outVal = b.cctvs.reduce((s, c) => s + c.outVal, 0);
        const cctvTotal = b.cctvs.length;
        const cctvOnline = b.cctvs.filter((c) => c.online).length;
        const perMin = totalVolume / minutes;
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
          const label = c.category.trim() || 'CCTV';
          catMap.set(label, (catMap.get(label) || 0) + 1);
        }
        const categories = Array.from(catMap.entries())
          .sort((a, c) => c[1] - a[1])
          .slice(0, 3)
          .map(([label, count]) => ({ label, count }));

        return {
          key,
          name: b.name,
          subName: b.subName,
          totalVolume,
          inVal,
          outVal,
          cctvTotal,
          cctvOnline,
          gangguanCount: b.gangguan,
          perMin,
          statusLabel,
          statusTone,
          topLocations,
          categories,
        };
      })
      .sort((a, b) => b.totalVolume - a.totalVolume || b.cctvTotal - a.cctvTotal)
      .slice(0, 5);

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
      dominantVehicle: vehiclePairs[0]?.val > 0 ? vehiclePairs[0] : null,
      statusSistem,
    };
  }, [mapPins, cctvList, countingRows, poldaList, polresList, areaLabel, minutes]);

  const peakRegion = regions[0];
  const maxBar = Math.max(1, ...regions.flatMap((r) => [r.inVal, r.outVal]));

  return (
    <div className="exec-report-root flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto bg-gradient-to-b from-[#072659] via-[#0b3e82] to-[#051d47] px-3 py-3 font-['Roboto_Condensed',Roboto,sans-serif] text-[#0f2442]">
      <style>{`
        @media print {
          body * { visibility: hidden; }
          .exec-report-root, .exec-report-root * { visibility: visible; }
          .exec-report-root {
            position: fixed !important;
            inset: 0 !important;
            overflow: visible !important;
            height: auto !important;
            background: #ffffff !important;
            padding: 12px !important;
          }
          .exec-no-print { display: none !important; }
        }
      `}</style>

      {/* Banner Header Infografik (Logo + Judul + Highlight Kuning + Periode) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[#1d6fd1] bg-gradient-to-r from-[#041b44] via-[#08387e] to-[#062a61] px-4 py-3 text-white shadow-xl">
        <div className="flex items-center gap-3">
          <img src="/logo-korlantas.png" alt="Logo Korlantas" className="h-[52px] w-auto shrink-0 object-contain drop-shadow" />
          <div className="leading-tight">
            <p className="text-[11px] font-bold uppercase tracking-[1.4px] text-[#bfe0ff]">
              LAPORAN EKSEKUTIF
            </p>
            <h2 className="text-xl font-extrabold tracking-wide text-white sm:text-2xl">
              PANTAUAN &amp; REKAYASA LALU LINTAS
            </h2>
            <span className="mt-1 inline-block rounded-md bg-gradient-to-r from-[#ffd426] to-[#ffb300] px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-[#09182a] shadow">
              {areaLabel} — {regions.length} WILAYAH PANTAU
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 rounded-xl border border-[#38bdf8]/40 bg-[#041531]/80 px-3 py-1.5">
            <span className="text-lg">📅</span>
            <div className="leading-tight">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#9dd4ff]">Periode Monitoring</p>
              <p className="text-xs font-bold text-white">{periodLabel}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="exec-no-print flex h-[38px] items-center gap-1.5 rounded-xl border border-[#ffc61b] bg-gradient-to-b from-[#ffe270] to-[#ffb800] px-3.5 text-xs font-extrabold text-[#09182a] shadow transition hover:brightness-105"
          >
            <span>🖨️</span>
            <span>Cetak / PDF</span>
          </button>
        </div>
      </div>

      {/* 5 Top KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
        <div className="flex items-center gap-3 rounded-[14px] border border-[#2b82e3] bg-gradient-to-b from-[#0b4a9c] to-[#06295c] px-3.5 py-2.5 text-white shadow-md">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-lg">📍</div>
          <div className="min-w-0">
            <p className="text-[11px] text-[#bfe0ff]">Total Lokasi CCTV</p>
            <p className="text-2xl font-extrabold leading-tight tabular-nums">{fmt(totalCctv)} Titik</p>
            <p className="text-[10.5px] font-semibold text-[#5effa8]">{fmt(onlineCctv)} Online</p>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-[14px] border border-[#2b82e3] bg-gradient-to-b from-[#0b4a9c] to-[#06295c] px-3.5 py-2.5 text-white shadow-md">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-lg">🚗</div>
          <div className="min-w-0">
            <p className="text-[11px] text-[#bfe0ff]">Total Arus Kendaraan</p>
            <p className="text-2xl font-extrabold leading-tight tabular-nums">{kpi.total}</p>
            <p className="text-[10.5px] text-[#dceeff]">IN {kpi.inVal} · OUT {kpi.outVal}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-[14px] border border-[#2b82e3] bg-gradient-to-b from-[#0b4a9c] to-[#06295c] px-3.5 py-2.5 text-white shadow-md">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-lg">⚡</div>
          <div className="min-w-0">
            <p className="text-[11px] text-[#bfe0ff]">Rata-rata Arus / Menit</p>
            <p className="text-2xl font-extrabold leading-tight tabular-nums text-[#5effa8]">{kpi.perMin}</p>
            <p className="text-[10.5px] text-[#dceeff]">Window {timeWindow}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-[14px] border border-[#2b82e3] bg-gradient-to-b from-[#0b4a9c] to-[#06295c] px-3.5 py-2.5 text-white shadow-md">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-lg">⚠️</div>
          <div className="min-w-0">
            <p className="text-[11px] text-[#bfe0ff]">Gangguan Terpantau</p>
            <p className="text-2xl font-extrabold leading-tight tabular-nums text-[#ffd426]">{fmt(totalGangguan)} Titik</p>
            <p className="text-[10.5px] text-[#dceeff]">Sesuai filter aktif</p>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-[14px] border border-[#2b82e3] bg-gradient-to-b from-[#0b4a9c] to-[#06295c] px-3.5 py-2.5 text-white shadow-md">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-lg">🛡️</div>
          <div className="min-w-0">
            <p className="text-[11px] text-[#bfe0ff]">Status Implementasi</p>
            <span className="mt-0.5 inline-block rounded-full bg-[#16a34a] px-3 py-0.5 text-sm font-extrabold text-white shadow">
              {statusSistem}
            </span>
          </div>
        </div>
      </div>

      {/* 5 Kartu Wilayah Kontras Tinggi (Header Biru Tua + Body Putih Bersih ala Infografik) */}
      <div className={`grid grid-cols-1 gap-2.5 md:grid-cols-2 ${regions.length >= 4 ? 'xl:grid-cols-5' : regions.length === 3 ? 'xl:grid-cols-3' : 'xl:grid-cols-2'}`}>
        {regions.length === 0 ? (
          <div className="col-span-full rounded-[16px] border border-[#93c5fd] bg-white p-6 text-center text-sm font-semibold text-slate-600">
            Belum ada data wilayah untuk ditampilkan pada laporan ini.
          </div>
        ) : (
          regions.map((reg) => (
            <div
              key={reg.key}
              className="flex flex-col justify-between overflow-hidden rounded-[16px] border border-[#7dd3fc]/60 bg-gradient-to-b from-[#ffffff] to-[#eef6ff] shadow-lg"
            >
              <div>
                {/* Header Wilayah */}
                <div className="bg-gradient-to-r from-[#073a82] to-[#0d56b8] px-3 py-2 text-white">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#9dd4ff]">{reg.subName}</p>
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm">📍</span>
                    <h3 className="truncate text-base font-extrabold uppercase tracking-wide">{reg.name}</h3>
                  </div>
                </div>

                {/* Status Lalu Lintas */}
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-[#f8fbff] px-3 py-1.5">
                  <span className="rounded bg-[#0b4494] px-2 py-0.5 text-[10.5px] font-bold text-white">
                    Status Lalu Lintas
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-extrabold ${
                      reg.statusTone === 'amber' ? 'text-amber-600' : 'text-emerald-600'
                    }`}
                  >
                    <span className={`size-2 rounded-full ${reg.statusTone === 'amber' ? 'bg-amber-500' : 'bg-emerald-500'}`} />
                    {reg.statusLabel}
                  </span>
                </div>

                {/* Lokasi Prioritas */}
                <div className="px-3 pt-2">
                  <span className="inline-block rounded bg-[#0b4494] px-2 py-0.5 text-[10px] font-bold text-white">
                    Lokasi Prioritas ({reg.cctvTotal} CCTV)
                  </span>
                  <div className="mt-1.5 flex flex-col gap-1">
                    {reg.topLocations.map((loc) => (
                      <div key={loc.name} className="flex items-center justify-between gap-1.5 text-[11.5px] text-slate-800">
                        <span className="min-w-0 flex-1 truncate font-semibold">• {loc.name}</span>
                        <span className="shrink-0 rounded bg-sky-100 px-1.5 py-0.5 text-[10.5px] font-extrabold tabular-nums text-[#0b4494]">
                          {fmtCompact(loc.volume)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Sebaran Kategori */}
                <div className="px-3 pt-2">
                  <span className="inline-block rounded bg-[#0b4494] px-2 py-0.5 text-[10px] font-bold text-white">
                    Sebaran Kategori
                  </span>
                  <div className="mt-1.5 grid grid-cols-3 gap-1 text-center">
                    {reg.categories.map((cat) => (
                      <div key={cat.label} className="rounded-lg border border-slate-200 bg-white px-1 py-1 shadow-xs">
                        <p className="truncate text-[10px] font-semibold text-slate-500" title={cat.label}>{cat.label}</p>
                        <p className="text-xs font-extrabold tabular-nums text-[#0b4494]">{fmt(cat.count)}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Footer Metrik Wilayah */}
              <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-slate-200 bg-white/80 px-3 py-2">
                <div>
                  <p className="text-[10px] font-bold text-slate-500">Total Arus</p>
                  <p className="text-sm font-extrabold tabular-nums text-emerald-600">{fmtCompact(reg.totalVolume)}</p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] font-bold text-slate-500">Gangguan</p>
                  <p className="text-sm font-extrabold tabular-nums text-amber-600">{fmt(reg.gangguanCount)} Titik</p>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Bagian Bawah: Grafik Perbandingan, Rekapitulasi, Kesimpulan (Kuning), Saran (Kuning) */}
      <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-12">
        {/* Perbandingan Arus Antar Wilayah */}
        <div className="flex flex-col justify-between overflow-hidden rounded-[16px] border border-[#7dd3fc]/60 bg-white shadow-lg lg:col-span-4">
          <div className="flex items-center justify-between bg-gradient-to-r from-[#073a82] to-[#0d56b8] px-3.5 py-2 text-white">
            <h4 className="text-sm font-extrabold uppercase tracking-wide">Perbandingan Arus Wilayah</h4>
            <div className="flex items-center gap-2 text-[10.5px]">
              <span className="font-bold text-[#7dd3fc]">■ IN</span>
              <span className="font-bold text-[#ffd426]">■ OUT</span>
            </div>
          </div>
          <div className="flex h-[146px] items-end justify-around gap-2 px-3 pb-2 pt-5">
            {regions.map((r) => {
              const inH = Math.max(6, Math.round((r.inVal / maxBar) * 86));
              const outH = Math.max(6, Math.round((r.outVal / maxBar) * 86));
              return (
                <div key={r.key} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                  <div className="flex items-end gap-1">
                    <div className="flex flex-col items-center">
                      <span className="text-[9.5px] font-extrabold tabular-nums text-[#0b4494]">{fmtCompact(r.inVal)}</span>
                      <div className="w-4 rounded-t bg-[#0b72e7]" style={{ height: inH }} />
                    </div>
                    <div className="flex flex-col items-center">
                      <span className="text-[9.5px] font-extrabold tabular-nums text-amber-600">{fmtCompact(r.outVal)}</span>
                      <div className="w-4 rounded-t bg-[#ffc61b]" style={{ height: outH }} />
                    </div>
                  </div>
                  <span className="w-full truncate text-center text-[10.5px] font-bold text-slate-700">{r.name}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Rekapitulasi */}
        <div className="flex flex-col justify-between overflow-hidden rounded-[16px] border border-[#7dd3fc]/60 bg-white shadow-lg lg:col-span-2">
          <div className="bg-gradient-to-r from-[#073a82] to-[#0d56b8] px-3.5 py-2 text-white">
            <h4 className="text-sm font-extrabold uppercase tracking-wide">Rekapitulasi</h4>
          </div>
          <div className="grid flex-1 grid-cols-2 gap-2 p-3 lg:grid-cols-1">
            <div className="flex flex-col justify-center rounded-xl border border-emerald-200 bg-emerald-50 p-2 text-center">
              <p className="text-[11px] font-bold text-emerald-700">Total Masuk (IN)</p>
              <p className="text-xl font-extrabold tabular-nums text-emerald-600">{kpi.inVal}</p>
            </div>
            <div className="flex flex-col justify-center rounded-xl border border-amber-200 bg-amber-50 p-2 text-center">
              <p className="text-[11px] font-bold text-amber-700">Total Keluar (OUT)</p>
              <p className="text-xl font-extrabold tabular-nums text-amber-600">{kpi.outVal}</p>
            </div>
          </div>
        </div>

        {/* Kesimpulan */}
        <div className="flex flex-col overflow-hidden rounded-[16px] border border-[#fbbf24]/70 bg-white shadow-lg lg:col-span-3">
          <div className="flex items-center gap-2 bg-gradient-to-r from-[#ffd426] to-[#ffb300] px-3.5 py-2 text-[#09182a]">
            <span>📋</span>
            <h4 className="text-sm font-extrabold uppercase tracking-wide">Kesimpulan</h4>
          </div>
          <ul className="flex flex-1 flex-col gap-1.5 p-3 text-xs leading-snug text-slate-800">
            <li className="flex items-start gap-1.5">
              <span className="mt-0.5 text-emerald-600">✔</span>
              <span>
                Pemantauan <strong>{fmt(totalCctv)} titik CCTV</strong> ({fmt(onlineCctv)} online) mencatat{' '}
                <strong>{fmt(totalVolumeNum)} kendaraan</strong> (IN {fmt(totalInNum)}, OUT {fmt(totalOutNum)}).
              </span>
            </li>
            {peakRegion ? (
              <li className="flex items-start gap-1.5">
                <span className="mt-0.5 text-emerald-600">✔</span>
                <span>
                  Volume tertinggi berada di <strong>{peakRegion.name}</strong> ({fmt(peakRegion.totalVolume)} kendaraan,{' '}
                  {peakRegion.statusLabel}).
                </span>
              </li>
            ) : null}
            <li className="flex items-start gap-1.5">
              <span className="mt-0.5 text-emerald-600">✔</span>
              <span>
                {dominantVehicle ? `Kendaraan didominasi ${dominantVehicle.label} (${fmt(dominantVehicle.val)}). ` : ''}
                Tercatat <strong>{fmt(totalGangguan)} gangguan</strong> pada periode aktif.
              </span>
            </li>
          </ul>
        </div>

        {/* Saran */}
        <div className="flex flex-col overflow-hidden rounded-[16px] border border-[#fbbf24]/70 bg-white shadow-lg lg:col-span-3">
          <div className="flex items-center gap-2 bg-gradient-to-r from-[#ffd426] to-[#ffb300] px-3.5 py-2 text-[#09182a]">
            <span>⚙️</span>
            <h4 className="text-sm font-extrabold uppercase tracking-wide">Saran</h4>
          </div>
          <ul className="flex flex-1 flex-col gap-1.5 p-3 text-xs leading-snug text-slate-800">
            {peakRegion ? (
              <li className="flex items-start gap-1.5">
                <span className="mt-0.5 text-emerald-600">✔</span>
                <span>
                  Prioritaskan rekayasa arus pada koridor <strong>{peakRegion.name}</strong> (
                  {peakRegion.topLocations[0]?.name || 'titik utama'}).
                </span>
              </li>
            ) : null}
            {totalCctv - onlineCctv > 0 ? (
              <li className="flex items-start gap-1.5">
                <span className="mt-0.5 text-emerald-600">✔</span>
                <span>
                  Periksa konektivitas <strong>{fmt(totalCctv - onlineCctv)} CCTV offline</strong> agar pelaporan tetap akurat.
                </span>
              </li>
            ) : (
              <li className="flex items-start gap-1.5">
                <span className="mt-0.5 text-emerald-600">✔</span>
                <span>Pertahankan kesiapan seluruh kamera analitik ({fmt(onlineCctv)} online) untuk pemantauan real-time.</span>
              </li>
            )}
            <li className="flex items-start gap-1.5">
              <span className="mt-0.5 text-emerald-600">✔</span>
              <span>
                Siapkan skenario pengalihan arus bila kecepatan alir melampaui <strong>{kpi.perMin} kend/menit</strong>.
              </span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
};
