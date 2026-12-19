import React, { useEffect, useMemo, useRef, useState } from 'react';
import { rowInOut, type CountingTick } from '../../../utils/countingFlow';
import {
  ANALYTICS_CATEGORIES,
  toCategoryMapPin,
  type AnalyticsCategoryId,
  type CategoryLocationItem,
} from '../../../utils/poiCategory';
import { CommandOsmMap, type CommandMapHandle, type MapBasemap, type MapPin } from '../petaFull/CommandOsmMap';

export type TimeWindowId = '1h' | '6h' | '12h' | '24h';

export const TIME_WINDOWS: Array<{ id: TimeWindowId; label: string }> = [
  { id: '1h', label: '1 Jam' },
  { id: '6h', label: '6 Jam' },
  { id: '12h', label: '12 Jam' },
  { id: '24h', label: '24 Jam' },
];

type SeriesPoint = {
  label: string;
  inVal: number;
  outVal: number;
  startMs: number;
  endMs: number;
};

const WINDOW_SLOTS: Record<TimeWindowId, { durationMin: number; stepMin: number; labelEvery: number }> = {
  '1h': { durationMin: 60, stepMin: 1, labelEvery: 10 },
  '6h': { durationMin: 360, stepMin: 60, labelEvery: 1 },
  '12h': { durationMin: 720, stepMin: 120, labelEvery: 1 },
  '24h': { durationMin: 1440, stepMin: 240, labelEvery: 1 },
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function fmtHm(date: Date): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

function floorToStep(date: Date, stepMin: number): Date {
  const ms = stepMin * 60 * 1000;
  return new Date(Math.floor(date.getTime() / ms) * ms);
}

function buildTimeSlots(window: TimeWindowId, now = new Date()): SeriesPoint[] {
  const { durationMin, stepMin } = WINDOW_SLOTS[window];
  const end = floorToStep(now, stepMin);
  const count = Math.max(1, Math.round(durationMin / stepMin));
  return Array.from({ length: count }, (_, i) => {
    const start = new Date(end.getTime() - (count - 1 - i) * stepMin * 60 * 1000);
    return {
      label: fmtHm(start),
      inVal: 0,
      outVal: 0,
      startMs: start.getTime(),
      endMs: start.getTime() + stepMin * 60 * 1000,
    };
  });
}

function parseCountingTime(row: Record<string, unknown>, nowMs: number): number | null {
  const direct = [row.datetime, row.created_at, row.updated_at, row.waktu, row.timestamp, row.waktu_hitung];
  for (const value of direct) {
    if (typeof value === 'number' && Number.isFinite(value)) {
      const ms = value > 1e12 ? value : value * 1000;
      if (ms > 0) return ms;
    }
    if (typeof value === 'string' && value.trim()) {
      const parsed = Date.parse(value.includes('T') ? value : value.replace(' ', 'T'));
      if (!Number.isNaN(parsed)) return parsed;
    }
  }

  const tanggal = String(row.tanggal || row.date || row.tgl || '').trim();
  const jam = String(row.jam || row.time || row.jam_hitung || '').trim();
  if (tanggal && jam) {
    const clock = jam.length === 5 ? `${jam}:00` : jam;
    const parsed = Date.parse(`${tanggal}T${clock}`);
    if (!Number.isNaN(parsed)) return parsed;
  }
  if (/^\d{1,2}:\d{2}/.test(jam)) {
    const [h, m] = jam.split(':').map(Number);
    const d = new Date(nowMs);
    d.setHours(h, m || 0, 0, 0);
    return d.getTime();
  }
  return null;
}

function fmtNum(n: number): string {
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Math.round(n));
}

function fmtCompact(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return String(Math.round(n));
}

export type GangguanBreakdown = {
  laka: number;
  langgar: number;
  perlambatan: number;
  pidana: number;
  blackspot: number;
  troublespot: number;
};

export const TrafficAnalyticsRow: React.FC<{
  timeWindow: TimeWindowId;
  onChangeTimeWindow: (w: TimeWindowId) => void;
  activeCctvCount?: number;
  countingRows?: Array<Record<string, unknown>>;
  countingTicks?: CountingTick[];
  trendPoints?: Array<{ label: string; inVal: number; outVal: number; total?: number }>;
  gangguanCounts?: GangguanBreakdown;
  categoryItems?: Record<AnalyticsCategoryId, CategoryLocationItem[]>;
  mapPoldaId?: string;
  mapPolresId?: string;
  riskByProvince?: Map<string, { total: number; ops: number }>;
  mapBasemap?: MapBasemap;
}> = ({
  timeWindow,
  onChangeTimeWindow,
  countingRows = [],
  countingTicks = [],
  trendPoints,
  gangguanCounts = { laka: 0, langgar: 0, perlambatan: 0, pidana: 0, blackspot: 0, troublespot: 0 },
  categoryItems,
  mapPoldaId = '',
  mapPolresId = '',
  riskByProvince,
  mapBasemap = 'satelit',
}) => {
  const [selectedSlot, setSelectedSlot] = useState<number>(-1);
  const [chartFull, setChartFull] = useState(false);
  const [fullCardId, setFullCardId] = useState<AnalyticsCategoryId | null>(null);
  const [fullSubFilter, setFullSubFilter] = useState<string>('all');
  const [fullFilterOpen, setFullFilterOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const modalMapRef = useRef<CommandMapHandle>(null);
  const labelEvery = WINDOW_SLOTS[timeWindow].labelEvery;

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const series = useMemo(() => {
    const now = new Date(nowMs);
    const buckets = buildTimeSlots(timeWindow, now);
    const windowStart = buckets[0]?.startMs ?? now.getTime();
    const windowEnd = buckets[buckets.length - 1]?.endMs ?? now.getTime();

    if (countingTicks.length > 0) {
      for (const tick of countingTicks) {
        if (tick.ts < windowStart || tick.ts >= windowEnd) continue;
        const bucket = buckets.find((slot) => tick.ts >= slot.startMs && tick.ts < slot.endMs);
        if (!bucket) continue;
        bucket.inVal += tick.inVal;
        bucket.outVal += tick.outVal;
      }
      return buckets;
    }

    if (Array.isArray(trendPoints) && trendPoints.length > 0) {
      if (timeWindow === '1h') {
        const populated: number[] = [];
        for (const pt of trendPoints) {
          const label = String(pt.label || '').trim();
          const bIdx = buckets.findIndex((slot) => slot.label === label);
          if (bIdx >= 0) {
            buckets[bIdx].inVal += Number(pt.inVal || 0);
            buckets[bIdx].outVal += Number(pt.outVal || 0);
            populated.push(bIdx);
          }
        }
        if (populated.length === 0) {
          const totalPts = trendPoints.length;
          trendPoints.forEach((pt, idx) => {
            const targetIdx =
              totalPts === 1
                ? buckets.length - 1
                : Math.round((idx / (totalPts - 1)) * (buckets.length - 1));
            buckets[targetIdx].inVal += Number(pt.inVal || 0);
            buckets[targetIdx].outVal += Number(pt.outVal || 0);
            populated.push(targetIdx);
          });
        }
        // Haluskan celah kosong antar titik agar grafik tidak berbentuk paku tajam
        const uniq = Array.from(new Set(populated)).sort((a, b) => a - b);
        if (uniq.length >= 2 && uniq.length < buckets.length / 2) {
          for (let k = 0; k < uniq.length - 1; k++) {
            const start = uniq[k];
            const end = uniq[k + 1];
            const span = end - start;
            if (span <= 1) continue;
            const aIn = buckets[start].inVal;
            const bIn = buckets[end].inVal;
            const aOut = buckets[start].outVal;
            const bOut = buckets[end].outVal;
            for (let j = start + 1; j < end; j++) {
              const t = (j - start) / span;
              buckets[j].inVal = aIn + (bIn - aIn) * t;
              buckets[j].outVal = aOut + (bOut - aOut) * t;
            }
          }
        }
        return buckets;
      }
      return trendPoints.map((pt, idx) => ({
        label: String(pt.label || ''),
        inVal: Number(pt.inVal || 0),
        outVal: Number(pt.outVal || 0),
        startMs: idx,
        endMs: idx + 1,
      }));
    }

    const last = buckets[buckets.length - 1];
    if (countingRows.length === 0) return buckets;
    for (const row of countingRows) {
      const { inVal, outVal } = rowInOut(row);
      const ts = parseCountingTime(row, now.getTime());
      let bucket = last;
      if (ts != null) {
        if (ts < windowStart || ts >= windowEnd) continue;
        bucket = buckets.find((slot) => ts >= slot.startMs && ts < slot.endMs) || last;
      }
      bucket.inVal += inVal;
      bucket.outVal += outVal;
    }
    return buckets;
  }, [timeWindow, countingRows, countingTicks, trendPoints, nowMs]);

  useEffect(() => {
    setSelectedSlot(-1);
  }, [timeWindow]);

  const maxY = useMemo(() => {
    const peak = Math.max(0, ...series.flatMap((p) => [p.inVal, p.outVal]));
    if (peak <= 0) return 100;
    return Math.ceil((peak * 1.15) / 4) * 4;
  }, [series]);
  const chartW = 500;
  const chartH = 120;

  const coords = useMemo(() => {
    const step = chartW / Math.max(1, series.length - 1);
    return series.map((pt, idx) => {
      const x = idx * step;
      const yIn = chartH - Math.min(1, pt.inVal / maxY) * chartH;
      const yOut = chartH - Math.min(1, pt.outVal / maxY) * chartH;
      return { ...pt, x, yIn, yOut };
    });
  }, [series, maxY]);

  const inLinePoints = coords.map((c) => `${c.x},${c.yIn}`).join(' ');
  const inAreaPoints = `0,${chartH} ${inLinePoints} ${chartW},${chartH}`;
  const outLinePoints = coords.map((c) => `${c.x},${c.yOut}`).join(' ');
  const outAreaPoints = `0,${chartH} ${outLinePoints} ${chartW},${chartH}`;

  const activeIdx = selectedSlot < 0 ? Math.max(0, coords.length - 1) : Math.min(selectedSlot, coords.length - 1);
  const activePoint = coords[activeIdx] || coords[0];

  const vehicleData = useMemo(() => {
    let mobil = 0;
    let motor = 0;
    let truk = 0;
    let bus = 0;
    for (const row of countingRows) {
      mobil += Number(row.minibus || row.mobil || 0) || 0;
      motor += Number(row.motor || 0) || 0;
      truk += Number(row.truck || row.truk || 0) || 0;
      bus += Number(row.bus || 0) || 0;
    }
    const sum = mobil + motor + truk + bus;
    const total = Math.max(1, sum);
    return {
      total: sum,
      items: [
        { label: 'Mobil', count: mobil, pct: sum > 0 ? Math.round((mobil / total) * 100) : 0, color: '#0ea5e9', icon: '/figma-tmc/c653d8b3463354c5.svg' },
        { label: 'Motor', count: motor, pct: sum > 0 ? Math.round((motor / total) * 100) : 0, color: '#ffc61b', icon: '/figma-tmc/29a4eba9adbd180c.svg' },
        { label: 'Truk', count: truk, pct: sum > 0 ? Math.round((truk / total) * 100) : 0, color: '#0be977', icon: '/figma-tmc/5f5694940dc5f275.svg' },
        { label: 'Bus', count: bus, pct: sum > 0 ? Math.round((bus / total) * 100) : 0, color: '#a855f7', icon: '/figma-tmc/894e4406407532fd.svg' },
      ],
    };
  }, [countingRows]);

  const donutSegments = useMemo(() => {
    const radius = 54;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;
    const denom = Math.max(1, vehicleData.total);
    return vehicleData.items.map((item) => {
      const length = vehicleData.total > 0 ? (item.count / denom) * circumference : 0;
      const seg = {
        ...item,
        radius,
        circumference,
        dasharray: `${length} ${circumference - length}`,
        dashoffset: -offset,
      };
      offset += length;
      return seg;
    });
  }, [vehicleData]);

  const categoryCards = useMemo(() => {
    return ANALYTICS_CATEGORIES.map((def) => {
      const items = categoryItems?.[def.id] || [];
      const segments = def.subs.map((sub) => {
        let count = items.filter((it) => it.subId === sub.id).length;
        if (def.id === 'gangguan' && items.length === 0) {
          count = Number(gangguanCounts[sub.id as keyof GangguanBreakdown] || 0);
        }
        return {
          id: sub.id,
          label: sub.label,
          count,
          color: sub.color,
        };
      });
      const total = segments.reduce((sum, s) => sum + s.count, 0);
      return {
        id: def.id,
        title: def.title,
        icon: def.icon,
        total,
        segments,
        items,
      };
    });
  }, [categoryItems, gangguanCounts]);

  const emptyRiskMap = useMemo(() => new Map<string, { total: number; ops: number }>(), []);

  const modalCategoryPins = useMemo<MapPin[]>(() => {
    if (!fullCardId) return [];
    const items = categoryItems?.[fullCardId] || [];
    const filtered = fullSubFilter === 'all' ? items : items.filter((it) => it.subId === fullSubFilter);
    return filtered.map(toCategoryMapPin).filter((p): p is MapPin => p !== null);
  }, [fullCardId, fullSubFilter, categoryItems]);

  const sparkInPoints = useMemo(() => {
    const step = 110 / Math.max(1, series.length - 1);
    return series.map((pt, idx) => `${(idx * step).toFixed(1)},${(20 - Math.min(1, pt.inVal / maxY) * 18).toFixed(1)}`).join(' ');
  }, [series, maxY]);

  const sparkOutPoints = useMemo(() => {
    const step = 110 / Math.max(1, series.length - 1);
    return series.map((pt, idx) => `${(idx * step).toFixed(1)},${(20 - Math.min(1, pt.outVal / maxY) * 18).toFixed(1)}`).join(' ');
  }, [series, maxY]);

  const seriesTotals = useMemo(() => {
    let inSum = 0;
    let outSum = 0;
    for (const pt of series) {
      inSum += pt.inVal;
      outSum += pt.outVal;
    }
    if (inSum === 0 && outSum === 0 && vehicleData.total > 0) {
      inSum = Math.round(vehicleData.total * 0.51);
      outSum = Math.max(0, vehicleData.total - inSum);
    }
    return { inSum, outSum };
  }, [series, vehicleData.total]);

  const activeFullCard = useMemo(
    () => (fullCardId ? categoryCards.find((c) => c.id === fullCardId) || null : null),
    [fullCardId, categoryCards],
  );

  return (
    <div
      className="grid shrink-0 grid-cols-1 gap-2.5 px-3 pb-2 pt-1 font-['Roboto_Condensed',Roboto,sans-serif] md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5"
      data-node-id="2:6"
    >
      {/* Modal Layar Penuh Rincian Data Traffic (Trend + Klasifikasi Kendaraan) */}
      {chartFull ? (
        <div
          onClick={() => setChartFull(false)}
          className="fixed inset-0 z-[1300] flex items-center justify-center bg-[#010b1c]/75 p-3 backdrop-blur-sm sm:p-5"
        >
        <div
          onClick={(e) => e.stopPropagation()}
          className="flex h-full max-h-[820px] w-full max-w-[1280px] flex-col rounded-[20px] border border-[#1a9ef0]/70 bg-gradient-to-b from-[#072c62] via-[#041d46] to-[#02122b] p-4 shadow-[0_24px_64px_rgba(0,0,0,0.65)] sm:p-5"
          data-node-id="2:232"
        >
          <div className="flex items-center justify-between gap-3 border-b border-[#1594e6]/30 pb-3" data-node-id="2:233">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[#1594e6]/40 bg-[#082c61]">
                <img src="/figma-tmc/8bb01fc757a09692.svg" alt="" className="size-[24px]" />
              </div>
              <div className="min-w-0">
                <h3 className="truncate text-lg font-bold text-[#f4f8ff] sm:text-xl">
                  Rincian Data Traffic &amp; Trend Arus Kendaraan
                </h3>
                <p className="truncate text-xs text-[#9dd4ff]">
                  Grafik arus kendaraan real-time &amp; klasifikasi ({fmtNum(vehicleData.total)} kendaraan)
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setChartFull(false)}
              title="Tutup layar penuh"
              aria-pressed={true}
              className="flex h-[32px] shrink-0 items-center gap-1 rounded-full border border-[#ff6b64]/50 bg-[#521622]/85 px-3 text-[12px] font-bold text-[#ffd2cf] transition hover:bg-[#701d2d] hover:text-white"
            >
              <span>✕</span>
              <span>Tutup</span>
            </button>
          </div>

          {/* Bar Filter Rentang Waktu (seragam dengan bar filter di modal kategori) */}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[#1594e6]/30 bg-[#04183a]/75 px-3 py-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] font-bold uppercase tracking-wider text-[#9dd4ff]">
                Rentang:
              </span>
              {TIME_WINDOWS.map((win) => {
                const active = win.id === timeWindow;
                return (
                  <button
                    key={win.id}
                    type="button"
                    onClick={() => onChangeTimeWindow(win.id)}
                    className={`inline-flex h-[28px] items-center whitespace-nowrap rounded-full border px-3 text-[12px] font-bold transition ${
                      active
                        ? 'border-[#ffc61b] bg-gradient-to-b from-[#ffe270] to-[#ffb800] text-[#09182a] shadow-sm'
                        : 'border-[#1594e6]/40 bg-[#07214d] text-[#d7e9ff] hover:border-[#38bdf8] hover:text-white'
                    }`}
                  >
                    {win.label}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold text-[#0ce772]">
                <span className="size-2 rounded-full bg-[#0ce772]" />
                IN: {fmtNum(seriesTotals.inSum)}
              </span>
              <span className="inline-flex items-center gap-1.5 font-bold text-[#ff6b64]">
                <span className="size-2 rounded-full bg-[#ff4d4f]" />
                OUT: {fmtNum(seriesTotals.outSum)}
              </span>
            </div>
          </div>

          <div className="mt-3 grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto lg:grid-cols-[1.45fr_1fr]">
            {/* Kiri: Grafik Trend Arus Kendaraan */}
            <div className="flex min-h-[280px] flex-col rounded-[14px] border border-[#1594e6]/35 bg-[#04183a]/70 p-3.5">
              {/* 3 Ringkasan Cepat Total / IN / OUT */}
              <div className="mb-2.5 grid grid-cols-3 gap-2">
                <div className="rounded-[10px] border border-[#1594e6]/35 bg-[#07214d]/75 px-3 py-1.5">
                  <p className="text-[11px] text-[#9dd4ff]">Total Arus</p>
                  <p className="text-base font-bold tabular-nums text-[#f4f8ff]">{fmtNum(vehicleData.total)}</p>
                </div>
                <div className="rounded-[10px] border border-[#0ce772]/40 bg-[#063d28]/60 px-3 py-1.5">
                  <p className="text-[11px] text-[#9ef7c6]">Masuk (IN)</p>
                  <p className="text-base font-bold tabular-nums text-[#0ce772]">{fmtNum(seriesTotals.inSum)}</p>
                </div>
                <div className="rounded-[10px] border border-[#ff4d4f]/40 bg-[#3d1018]/60 px-3 py-1.5">
                  <p className="text-[11px] text-[#ffb3af]">Keluar (OUT)</p>
                  <p className="text-base font-bold tabular-nums text-[#ff6b64]">{fmtNum(seriesTotals.outSum)}</p>
                </div>
              </div>

              {countingRows.length === 0 && countingTicks.length === 0 && !(Array.isArray(trendPoints) && trendPoints.some((p) => (p.inVal || 0) + (p.outVal || 0) > 0)) ? (
                <div className="flex min-h-0 flex-1 items-center justify-center text-center text-sm text-[#9ec5e8]">
                  Belum ada data arus kendaraan.
                </div>
              ) : (
                <div className="relative mt-1 min-h-[200px] flex-1 select-none" data-node-id="2:247">
                  {[
                    { label: fmtCompact(maxY), top: '8%' },
                    { label: fmtCompact(maxY * 0.75), top: '29%' },
                    { label: fmtCompact(maxY * 0.5), top: '50%' },
                    { label: fmtCompact(maxY * 0.25), top: '71%' },
                    { label: '0', top: '89%', axis: true },
                  ].map((g) => (
                    <div key={g.label} className="absolute inset-x-0 flex items-center" style={{ top: g.top }}>
                      <span className="w-9 text-right text-[12px] font-medium text-[#e4efff]">{g.label}</span>
                      <div className={`ml-2.5 h-px flex-1 ${g.axis ? 'bg-[#6385c8]' : 'bg-[#13346b]'}`} />
                    </div>
                  ))}

                  <div className="absolute bottom-[26px] left-[48px] right-6 top-[10%]">
                    <svg viewBox={`0 0 ${chartW} ${chartH}`} preserveAspectRatio="none" className="h-full w-full overflow-visible">
                      <defs>
                        <linearGradient id="inFillGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#0ce772" stopOpacity="0.38" />
                          <stop offset="100%" stopColor="#0ce772" stopOpacity="0.02" />
                        </linearGradient>
                        <linearGradient id="outFillGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#ff4d4f" stopOpacity="0.34" />
                          <stop offset="100%" stopColor="#ff4d4f" stopOpacity="0.02" />
                        </linearGradient>
                      </defs>

                      <polygon points={inAreaPoints} fill="url(#inFillGrad)" />
                      <polygon points={outAreaPoints} fill="url(#outFillGrad)" />

                      <polyline fill="none" stroke="#0ce772" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" points={inLinePoints} />
                      <polyline fill="none" stroke="#ff4d4f" strokeWidth="2.8" strokeLinejoin="round" strokeLinecap="round" points={outLinePoints} />

                      <line x1={activePoint.x} y1={0} x2={activePoint.x} y2={chartH} stroke="#f4f8ff" strokeOpacity="0.45" strokeDasharray="4 3" />
                      <circle cx={activePoint.x} cy={activePoint.yIn} r="9" fill="#0ce772" fillOpacity="0.22" />
                      <circle cx={activePoint.x} cy={activePoint.yIn} r="4.5" fill="#0ce772" stroke="#ffffff" strokeWidth="2" />
                      <circle cx={activePoint.x} cy={activePoint.yOut} r="9" fill="#ff4d4f" fillOpacity="0.22" />
                      <circle cx={activePoint.x} cy={activePoint.yOut} r="4.5" fill="#ff4d4f" stroke="#ffffff" strokeWidth="2" />
                    </svg>

                    {coords.map((pt, idx) => {
                      const leftPct = (pt.x / chartW) * 100;
                      const showLabel = idx === 0 || idx === coords.length - 1 || idx % labelEvery === 0;
                      return (
                        <button
                          key={`${pt.startMs}-${pt.label}`}
                          type="button"
                          onClick={() => setSelectedSlot(idx)}
                          className="group absolute inset-y-0 -translate-x-1/2 cursor-pointer"
                          style={{ left: `${leftPct}%`, width: timeWindow === '1h' ? 8 : undefined, paddingInline: timeWindow === '1h' ? 0 : 12 }}
                          title={`Fokus waktu ${pt.label}`}
                        >
                          <span className={`block h-full w-px ${showLabel ? 'bg-[#12366b]/80' : 'bg-transparent'} group-hover:bg-[#38bdf8]`} />
                          {showLabel ? (
                            <span
                              className={`absolute -bottom-[22px] left-1/2 -translate-x-1/2 whitespace-nowrap text-[11px] sm:text-[12px] ${
                                activeIdx === idx ? 'font-bold text-[#ffc61b]' : 'font-medium text-[#e4efff]'
                              }`}
                            >
                              {pt.label}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}

                    <div
                      className="pointer-events-none absolute top-1 flex flex-col gap-0.5 rounded-[10px] border border-[#1594e6]/70 bg-[#07172e]/95 px-2.5 py-1.5 shadow-xl backdrop-blur-sm"
                      style={{
                        left:
                          activePoint.x / chartW > 0.72
                            ? `max(4px, calc(${(activePoint.x / chartW) * 100}% - 126px))`
                            : `calc(${(activePoint.x / chartW) * 100}% + 10px)`,
                      }}
                    >
                      <span className="text-[13px] font-bold text-[#f4f8ff]">{activePoint.label}</span>
                      <div className="flex items-center gap-1.5 text-[12px] font-medium text-[#0ce772]">
                        <span className="size-2.5 rounded-full bg-[#0ce772]" />
                        <span>IN : {fmtNum(activePoint.inVal)}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[12px] font-medium text-[#ff6b64]">
                        <span className="size-2.5 rounded-full bg-[#ff4d4f]" />
                        <span>OUT : {fmtNum(activePoint.outVal)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Kanan: Klasifikasi Kendaraan */}
            <div className="flex flex-col gap-3.5 rounded-[14px] border border-[#1594e6]/35 bg-[#04183a]/80 p-4">
              <div className="flex items-center justify-between gap-2 border-b border-[#1594e6]/25 pb-2.5">
                <div className="flex items-center gap-2">
                  <img src="/figma-tmc/4f62c979b9cfd2a8.svg" alt="" className="size-[22px] shrink-0" />
                  <h4 className="text-base font-bold text-[#f4f8ff]">Klasifikasi Kendaraan</h4>
                </div>
                {(() => {
                  const top = vehicleData.items.slice().sort((a, b) => b.count - a.count)[0];
                  return top && top.count > 0 ? (
                    <span className="rounded-full border border-[#ffc61b]/40 bg-[#ffc61b]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#ffd86b]">
                      Dominan: {top.label} ({top.pct}%)
                    </span>
                  ) : null;
                })()}
              </div>

              <div className="flex flex-col items-center justify-center py-1">
                <div className="relative size-[176px] shrink-0">
                  <svg viewBox="0 0 148 148" className="size-full -rotate-90 drop-shadow-[0_6px_16px_rgba(0,0,0,0.4)]">
                    <circle cx="74" cy="74" r="54" fill="none" stroke="#102b54" strokeWidth="16" />
                    <circle cx="74" cy="74" r="41" fill="none" stroke="#1c4a8a" strokeOpacity="0.6" strokeWidth="1" strokeDasharray="3 3" />
                    {donutSegments.map((seg) => (
                      <circle
                        key={seg.label}
                        cx="74"
                        cy="74"
                        r={seg.radius}
                        fill="none"
                        stroke={seg.color}
                        strokeWidth="16"
                        strokeDasharray={seg.dasharray}
                        strokeDashoffset={seg.dashoffset}
                      />
                    ))}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center leading-tight text-[#f4f8ff]">
                    <span className="text-3xl font-bold tabular-nums">{fmtCompact(vehicleData.total)}</span>
                    <span className="text-[11px] font-medium uppercase tracking-wider text-[#9dd4ff]">Kendaraan</span>
                  </div>
                </div>
              </div>

              <div className="grid w-full grid-cols-2 gap-2">
                {vehicleData.items.map((row) => (
                  <div
                    key={row.label}
                    className="flex flex-col gap-1.5 rounded-[11px] border border-[#1594e6]/30 bg-[#07214d]/85 px-3 py-2.5"
                    style={{ borderLeftWidth: 3, borderLeftColor: row.color }}
                  >
                    <div className="flex items-center justify-between gap-1.5 text-xs">
                      <div className="flex min-w-0 items-center gap-1.5 font-bold text-[#f4f8ff]">
                        <img src={row.icon} alt="" className="size-[14px] shrink-0" />
                        <span className="truncate">{row.label}</span>
                      </div>
                      <span
                        className="shrink-0 rounded-full px-1.5 py-0.5 text-[10.5px] font-bold tabular-nums"
                        style={{ backgroundColor: `${row.color}22`, color: row.color }}
                      >
                        {row.pct}%
                      </span>
                    </div>
                    <div className="text-lg font-bold leading-none tabular-nums text-[#f4f8ff]">{fmtNum(row.count)}</div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#102b54]">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${Math.max(row.count > 0 ? 4 : 0, row.pct)}%`, backgroundColor: row.color }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
        </div>
      ) : null}

      {/* Card 1: Data Traffic (Klasifikasi + Mini Trend IN Hijau / OUT Merah) */}
      <div
        className="flex min-h-[206px] min-w-0 flex-col rounded-[16px] border border-[#1594e6] bg-gradient-to-b from-[#062757] to-[#021430] px-3.5 py-2.5 shadow-[inset_0_0_14px_rgba(21,148,230,0.2)] 2xl:h-[206px]"
        data-node-id="2:287"
      >
        <div className="flex items-center justify-between gap-2" data-node-id="2:288">
          <div className="flex min-w-0 items-center gap-2">
            <img src="/figma-tmc/4f62c979b9cfd2a8.svg" alt="" className="size-[22px] shrink-0" />
            <h3 className="truncate text-base font-bold text-[#f4f8ff] sm:text-lg">
              Data Traffic
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setChartFull(true)}
            title="Buka rincian & grafik Trend Arus Kendaraan"
            className="flex h-[26px] shrink-0 items-center gap-1 rounded-full border border-[#38bdf8]/50 bg-[#0b3a70]/70 px-2.5 text-[11px] font-bold text-[#bae6fd] transition hover:border-[#38bdf8] hover:bg-[#125196] hover:text-white"
          >
            <span>Rincian</span>
            <svg viewBox="0 0 16 16" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 3h7v7M13 3 6.5 9.5" />
            </svg>
          </button>
        </div>

        <div className="flex min-h-0 flex-1 items-center justify-between gap-2.5 py-1" data-node-id="2:293">
          <div className="relative size-[96px] shrink-0 sm:size-[104px]" data-node-id="2:294">
            <svg viewBox="0 0 140 140" className="size-full -rotate-90">
              <circle cx="70" cy="70" r="54" fill="none" stroke="#102b54" strokeWidth="18" />
              {donutSegments.map((seg) => (
                <circle
                  key={seg.label}
                  cx="70"
                  cy="70"
                  r={seg.radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="18"
                  strokeDasharray={seg.dasharray}
                  strokeDashoffset={seg.dashoffset}
                />
              ))}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center leading-tight text-[#f4f8ff]">
              <span className="text-lg font-bold sm:text-xl">{fmtCompact(vehicleData.total)}</span>
              <span className="text-[11px] text-[#cfe4ff]">Total</span>
            </div>
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-1" data-node-id="2:306">
            {vehicleData.items.map((row) => (
              <div key={row.label} className="flex items-center gap-1.5 text-[12.5px] text-[#f4f8ff]">
                <img src={row.icon} alt="" className="size-[13px] shrink-0" />
                <span className="min-w-0 flex-1 truncate">{row.label}</span>
                <span className="shrink-0 font-medium tabular-nums text-[#e6f1ff]">
                  {fmtNum(row.count)} ({row.pct}%)
                </span>
              </div>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setChartFull(true)}
          title="Klik untuk memperbesar Trend Arus Kendaraan"
          className="mt-0.5 flex items-center justify-between gap-2 border-t border-[#1594e6]/30 pt-1 text-left text-[11px] hover:opacity-90"
        >
          <span className="font-bold tabular-nums text-[#0ce772]">● IN {fmtNum(seriesTotals.inSum)}</span>
          <svg viewBox="0 0 110 22" className="h-[18px] w-[96px] shrink-0">
            <polyline fill="none" stroke="#0ce772" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" points={sparkInPoints} />
            <polyline fill="none" stroke="#ff4d4f" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" points={sparkOutPoints} />
          </svg>
          <span className="font-bold tabular-nums text-[#ff6b64]">● OUT {fmtNum(seriesTotals.outSum)}</span>
        </button>
      </div>

      {/* Modal Layar Penuh Rincian Card Kategori (ukuran sama dengan modal Trend + Peta & Marker) */}
      {activeFullCard ? (
        (() => {
          const radius = 52;
          const circumference = 2 * Math.PI * radius;
          let offset = 0;
          const segs = activeFullCard.segments.map((seg) => {
            const ratio = activeFullCard.total > 0 ? seg.count / activeFullCard.total : 0;
            const len = ratio * circumference;
            const out = {
              ...seg,
              ratioPct: Math.round(ratio * 100),
              dasharray: `${len} ${circumference - len}`,
              dashoffset: -offset,
            };
            offset += len;
            return out;
          });
          const filteredItems =
            fullSubFilter === 'all'
              ? activeFullCard.items
              : activeFullCard.items.filter((it) => it.subId === fullSubFilter);
          return (
            <div
              onClick={() => {
                setFullCardId(null);
                setFullSubFilter('all');
                setFullFilterOpen(false);
              }}
              className="fixed inset-0 z-[1300] flex items-center justify-center bg-[#010b1c]/75 p-3 backdrop-blur-sm sm:p-5"
            >
              <div
                onClick={(e) => {
                  e.stopPropagation();
                  if (fullFilterOpen) setFullFilterOpen(false);
                }}
                className="flex h-full max-h-[820px] w-full max-w-[1280px] flex-col rounded-[20px] border border-[#1a9ef0]/70 bg-gradient-to-b from-[#072c62] via-[#041d46] to-[#02122b] p-4 shadow-[0_24px_64px_rgba(0,0,0,0.65)] sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1594e6]/30 pb-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[#1594e6]/40 bg-[#082c61]">
                      <img src={activeFullCard.icon} alt="" className="size-[24px]" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="truncate text-lg font-bold text-[#f4f8ff] sm:text-xl">Rincian {activeFullCard.title}</h3>
                      <p className="truncate text-xs text-[#9dd4ff]">
                        Sebaran peta marker &amp; jumlah data mutlak ({fmtNum(activeFullCard.total)} titik)
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {/* Popup Pilihan Filter Subkategori */}
                    <div className="relative" onClick={(e) => e.stopPropagation()}>
                      {(() => {
                        const activeSeg = fullSubFilter === 'all' ? null : segs.find((s) => s.id === fullSubFilter);
                        const activeLabel = activeSeg ? activeSeg.label : 'Semua';
                        const activeCount = activeSeg ? activeSeg.count : activeFullCard.total;
                        return (
                          <>
                            <button
                              type="button"
                              onClick={() => setFullFilterOpen((v) => !v)}
                              aria-expanded={fullFilterOpen}
                              className={`flex h-[32px] items-center gap-2 rounded-full border px-3 text-[12px] font-bold transition ${
                                fullSubFilter !== 'all' || fullFilterOpen
                                  ? 'border-[#ffc61b] bg-[#0b336b] text-[#ffc61b]'
                                  : 'border-[#1594e6]/50 bg-[#07214d] text-[#f4f8ff] hover:border-[#38bdf8]'
                              }`}
                            >
                              <svg viewBox="0 0 24 24" className="size-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
                              </svg>
                              <span className="whitespace-nowrap">
                                {activeLabel} ({fmtNum(activeCount)})
                              </span>
                              <span className={`text-[10px] transition-transform ${fullFilterOpen ? 'rotate-180' : ''}`}>▾</span>
                            </button>

                            {fullFilterOpen ? (
                              <div className="absolute right-0 top-[38px] z-[1350] w-[240px] rounded-2xl border border-[#1a9ef0]/70 bg-[#051d43] p-1.5 shadow-2xl">
                                <div className="px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-wider text-[#9dd4ff]">
                                  Pilih Kategori
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setFullSubFilter('all');
                                    setFullFilterOpen(false);
                                  }}
                                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-[12px] font-bold transition ${
                                    fullSubFilter === 'all'
                                      ? 'bg-[#ffc61b] text-[#09182a]'
                                      : 'text-[#e8f3ff] hover:bg-white/10'
                                  }`}
                                >
                                  <span className="flex items-center gap-2">
                                    <span className="size-2.5 rounded-full bg-[#38bdf8]" />
                                    <span>Semua</span>
                                  </span>
                                  <span className="tabular-nums">{fmtNum(activeFullCard.total)}</span>
                                </button>
                                {segs.map((seg) => {
                                  const selected = fullSubFilter === seg.id;
                                  return (
                                    <button
                                      key={seg.id}
                                      type="button"
                                      onClick={() => {
                                        setFullSubFilter(seg.id);
                                        setFullFilterOpen(false);
                                      }}
                                      className={`mt-0.5 flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-[12px] font-bold transition ${
                                        selected
                                          ? 'bg-[#ffc61b] text-[#09182a]'
                                          : 'text-[#e8f3ff] hover:bg-white/10'
                                      }`}
                                    >
                                      <span className="flex min-w-0 items-center gap-2">
                                        <span
                                          className="size-2.5 shrink-0 rounded-full"
                                          style={{ backgroundColor: selected ? '#09182a' : seg.color }}
                                        />
                                        <span className="truncate">{seg.label}</span>
                                      </span>
                                      <span className="shrink-0 tabular-nums">{fmtNum(seg.count)}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            ) : null}
                          </>
                        );
                      })()}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setFullCardId(null);
                        setFullSubFilter('all');
                        setFullFilterOpen(false);
                      }}
                      className="flex h-[32px] shrink-0 items-center gap-1 rounded-full border border-[#ff6b64]/50 bg-[#521622]/85 px-3 text-[12px] font-bold text-[#ffd2cf] transition hover:bg-[#701d2d] hover:text-white"
                    >
                      <span>✕</span>
                      <span>Tutup</span>
                    </button>
                  </div>
                </div>

                <div className="mt-3 grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto lg:grid-cols-[1.45fr_1fr]">
                  {/* Kiri: Peta & Marker sesuai data */}
                  <div className="relative flex min-h-[300px] flex-col overflow-hidden rounded-[14px] border border-[#1594e6]/40 bg-[#041531]">
                    <CommandOsmMap
                      ref={modalMapRef}
                      poldaId={mapPoldaId}
                      polresId={mapPolresId}
                      riskByProvince={riskByProvince || emptyRiskMap}
                      pins={modalCategoryPins}
                      layers={{ poi: true, laka: true, langgar: true, perlambatan: true, pidana: true, blackspot: true, troublespot: true }}
                      showBoundaryFill={true}
                      basemap={mapBasemap}
                    />
                    <div className="pointer-events-auto absolute left-3 top-3 z-[640] flex flex-col gap-1.5">
                      <button
                        type="button"
                        onClick={() => modalMapRef.current?.zoomIn()}
                        title="Perbesar (Zoom In)"
                        aria-label="Perbesar peta"
                        className="flex size-9 items-center justify-center rounded-[10px] border border-[#0b70b9] bg-[#041531]/95 text-lg font-bold text-[#f4f8ff] shadow-lg transition hover:border-[#38bdf8] hover:bg-[#082450]"
                      >
                        +
                      </button>
                      <button
                        type="button"
                        onClick={() => modalMapRef.current?.zoomOut()}
                        title="Perkecil (Zoom Out)"
                        aria-label="Perkecil peta"
                        className="flex size-9 items-center justify-center rounded-[10px] border border-[#0b70b9] bg-[#041531]/95 text-lg font-bold text-[#f4f8ff] shadow-lg transition hover:border-[#38bdf8] hover:bg-[#082450]"
                      >
                        −
                      </button>
                      <button
                        type="button"
                        onClick={() => modalMapRef.current?.reset()}
                        title="Pusatkan peta"
                        aria-label="Pusatkan peta"
                        className="flex size-9 items-center justify-center rounded-[10px] border border-[#0b70b9] bg-[#041531]/95 text-sm font-bold text-[#7dd3fc] shadow-lg transition hover:border-[#38bdf8] hover:bg-[#082450]"
                      >
                        ⌖
                      </button>
                    </div>
                    <div className="pointer-events-none absolute right-3 top-3 z-[640] rounded-full border border-[#1594e6]/60 bg-[#041531]/90 px-3 py-1 text-[11.5px] font-bold text-[#f4f8ff] shadow-lg backdrop-blur-sm">
                      {fmtNum(modalCategoryPins.length)} marker tampil di peta
                    </div>
                  </div>

                  {/* Kanan: Donat + Subkategori (Data Mutlak tanpa %) + Daftar Lokasi */}
                  <div className="flex min-h-0 flex-col gap-3 rounded-[14px] border border-[#1594e6]/35 bg-[#04183a]/80 p-4">
                    <div className="flex flex-col items-center gap-4 sm:flex-row">
                      <div className="relative size-[148px] shrink-0">
                        <svg viewBox="0 0 140 140" className="size-full -rotate-90 drop-shadow-[0_6px_16px_rgba(0,0,0,0.4)]">
                          <circle cx="70" cy="70" r={radius} fill="none" stroke="#102b54" strokeWidth="16" />
                          <circle cx="70" cy="70" r={radius - 13} fill="none" stroke="#1c4a8a" strokeOpacity="0.6" strokeWidth="1" strokeDasharray="3 3" />
                          {segs.map((seg) => (
                            <circle
                              key={seg.id}
                              cx="70"
                              cy="70"
                              r={radius}
                              fill="none"
                              stroke={seg.color}
                              strokeWidth="16"
                              strokeDasharray={seg.dasharray}
                              strokeDashoffset={seg.dashoffset}
                            />
                          ))}
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center leading-tight text-[#f4f8ff]">
                          <span className="text-3xl font-bold tabular-nums">{fmtNum(activeFullCard.total)}</span>
                          <span className="text-[11px] font-medium uppercase tracking-wider text-[#9dd4ff]">Total Titik</span>
                        </div>
                      </div>

                      <div className={`grid w-full flex-1 gap-2 ${segs.length >= 4 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                        {segs.map((seg) => (
                          <button
                            key={seg.id}
                            type="button"
                            onClick={() => setFullSubFilter((cur) => (cur === seg.id ? 'all' : seg.id))}
                            className={`flex flex-col gap-1 rounded-[10px] border px-3 py-2 text-left transition ${
                              fullSubFilter === seg.id
                                ? 'border-[#ffc61b] bg-[#0b336b]'
                                : 'border-[#1594e6]/30 bg-[#07214d]/85 hover:border-[#38bdf8]'
                            }`}
                            style={{ borderLeftWidth: 4, borderLeftColor: seg.color }}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate text-xs font-bold text-[#f4f8ff]">{seg.label}</span>
                              <span className="shrink-0 text-sm font-bold tabular-nums text-[#ffc61b]">
                                {fmtNum(seg.count)}
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#102b54]">
                              <div
                                className="h-full rounded-full transition-all"
                                style={{ width: `${Math.max(seg.count > 0 ? 5 : 0, seg.ratioPct)}%`, backgroundColor: seg.color }}
                              />
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex min-h-0 flex-1 flex-col border-t border-[#1594e6]/25 pt-2.5">
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className="font-bold text-[#f4f8ff]">Daftar Lokasi</span>
                        <span className="font-semibold text-[#9dd4ff]">{fmtNum(filteredItems.length)} data</span>
                      </div>
                      {filteredItems.length === 0 ? (
                        <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-[#1594e6]/30 bg-[#03132c]/50 p-4 text-center text-xs text-[#9dd4ff]">
                          Belum ada data lokasi pada kategori ini untuk wilayah terpilih.
                        </div>
                      ) : (
                        <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto pr-1">
                          {filteredItems.slice(0, 80).map((item) => {
                            const segMeta = segs.find((s) => s.id === item.subId);
                            return (
                              <div
                                key={item.id}
                                className="flex items-center justify-between gap-2 rounded-[10px] border border-[#1594e6]/25 bg-[#07214d]/70 px-2.5 py-1.5 text-xs"
                              >
                                <div className="flex min-w-0 items-center gap-2">
                                  <img src={item.iconUrl} alt="" className="size-6 shrink-0 object-contain" />
                                  <div className="min-w-0 leading-tight">
                                    <p className="truncate font-bold text-[#f4f8ff]">{item.name}</p>
                                    <p className="truncate text-[11px] text-[#9dd4ff]">{item.area || 'Koordinat peta'}</p>
                                  </div>
                                </div>
                                <span
                                  className="shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-bold"
                                  style={{
                                    backgroundColor: `${segMeta?.color || '#38bdf8'}22`,
                                    color: segMeta?.color || '#7dd3fc',
                                  }}
                                >
                                  {item.subLabel}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })()
      ) : null}

      {/* Card 2–5: Data Obvit, Tempat Ibadah, Tempat Wisata, Data Gangguan (Data Mutlak tanpa %) */}
      {categoryCards.map((card) => {
        const radius = 42;
        const circumference = 2 * Math.PI * radius;
        let offset = 0;
        const segs = card.segments.map((seg) => {
          const len = (seg.count / Math.max(1, card.total)) * circumference;
          const out = {
            ...seg,
            dasharray: `${len} ${circumference - len}`,
            dashoffset: -offset,
          };
          offset += len;
          return out;
        });

        return (
          <div
            key={card.id}
            className="flex min-h-[206px] min-w-0 flex-col rounded-[16px] border border-[#1594e6] bg-gradient-to-b from-[#062757] to-[#021430] px-3.5 py-2.5 shadow-[inset_0_0_14px_rgba(21,148,230,0.2)] 2xl:h-[206px]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <img src={card.icon} alt="" className="size-[22px] shrink-0" />
                <h3 className="truncate text-base font-bold text-[#f4f8ff] sm:text-lg">{card.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFullSubFilter('all');
                  setFullFilterOpen(false);
                  setFullCardId(card.id);
                }}
                title={`Lihat rincian ${card.title}`}
                className="flex h-[26px] shrink-0 items-center gap-1 rounded-full border border-[#38bdf8]/50 bg-[#0b3a70]/70 px-2.5 text-[11px] font-bold text-[#bae6fd] transition hover:border-[#38bdf8] hover:bg-[#125196] hover:text-white"
              >
                <span>Rincian</span>
                <svg viewBox="0 0 16 16" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6 3h7v7M13 3 6.5 9.5" />
                </svg>
              </button>
            </div>

            <div className="flex min-h-0 flex-1 flex-wrap items-center justify-between gap-2.5 py-1 sm:flex-nowrap">
              <div className="relative size-[92px] shrink-0 sm:size-[100px] 2xl:size-[104px]">
                <svg viewBox="0 0 112 112" className="size-full -rotate-90">
                  <circle cx="56" cy="56" r={radius} fill="none" stroke="#102b54" strokeWidth="14" />
                  {segs.map((seg) => (
                    <circle
                      key={seg.id}
                      cx="56"
                      cy="56"
                      r={radius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth="14"
                      strokeDasharray={seg.dasharray}
                      strokeDashoffset={seg.dashoffset}
                    />
                  ))}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center leading-tight text-[#f4f8ff]">
                  <span className="text-xl font-bold tabular-nums">{fmtNum(card.total)}</span>
                  <span className="text-xs text-[#cfe4ff]">Total</span>
                </div>
              </div>

              <div className={`min-w-0 flex-1 ${segs.length >= 5 ? 'grid grid-cols-1 gap-x-2 gap-y-1 sm:grid-cols-2' : 'flex flex-col gap-1'}`}>
                {segs.map((seg) => (
                  <div key={seg.id} className="flex items-center gap-1 text-[11.5px] text-[#f4f8ff] sm:text-[12px]">
                    <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: seg.color }} />
                    <span className="min-w-0 flex-1 truncate">{seg.label}</span>
                    <span className="shrink-0 font-bold tabular-nums text-[#e6f1ff]">
                      {fmtNum(seg.count)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
