import React, { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../../../api/client';
import { AleshaSatuPetaWidget, type SatuPetaSelectedPoint } from './AleshaSatuPetaWidget';
import { bpsDaerahFor, bpsWilayahFor } from '../../../data/regionMaster';
import { rowInOut, type CountingTick } from '../../../utils/countingFlow';
import {
  ANALYTICS_CATEGORIES,
  toCategoryMapPin,
  type AnalyticsCategoryId,
  type CategoryLocationItem,
} from '../../../utils/poiCategory';
import { CommandOsmMap, type CommandMapHandle, type MapBasemap, type MapPin } from '../petaFull/CommandOsmMap';

export type TimeWindowId = 'daily' | 'monthly' | 'yearly';

export const TIME_WINDOWS: Array<{ id: TimeWindowId; label: string }> = [
  { id: 'daily', label: 'Harian' },
  { id: 'monthly', label: 'Bulanan' },
  { id: 'yearly', label: 'Tahunan' },
];

export function timeWindowMinutes(window: TimeWindowId): number {
  if (window === 'daily') return 1440;
  if (window === 'monthly') return 1440 * 30;
  return 1440 * 365;
}

export function timeWindowDateSpan(window: TimeWindowId, start: string, end: string): { from: string; to: string } {
  const from = start && end && end < start ? end : start;
  const to = start && end && end < start ? start : (end || start);
  if (from && to && from !== to) return { from, to };
  const toIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const base = to ? new Date(`${to}T00:00:00`) : new Date();
  if (Number.isNaN(base.getTime())) return { from, to };
  // Harian: persis tanggal yang difilter (1 hari)
  if (window === 'daily') {
    const day = to || from || toIso(base);
    return { from: day, to: day };
  }
  // Bulanan: rentang tanggal dalam 1 bulan kalender (tanggal 1 s.d. akhir bulan)
  if (window === 'monthly') {
    const firstDay = new Date(base.getFullYear(), base.getMonth(), 1);
    const lastDay = new Date(base.getFullYear(), base.getMonth() + 1, 0);
    return { from: toIso(firstDay), to: toIso(lastDay) };
  }
  // Tahunan: rentang dalam 1 tahun kalender (Jan s.d. Des)
  const firstOfYear = new Date(base.getFullYear(), 0, 1);
  const lastOfYear = new Date(base.getFullYear(), 11, 31);
  return { from: toIso(firstOfYear), to: toIso(lastOfYear) };
}

const TRAFFIC_MODAL_LAYERS: Record<string, boolean> = {
  streaming: true,
  traffic: true,
  poi: false,
  laka: false,
  langgar: false,
  perlambatan: false,
  pidana: false,
  blackspot: false,
  troublespot: false,
  bencana: false,
};

const CATEGORY_MODAL_LAYERS: Record<string, boolean> = {
  poi: true,
  obvit: true,
  ibadah: true,
  wisata: true,
  laka: true,
  langgar: true,
  perlambatan: true,
  pidana: true,
  blackspot: true,
  troublespot: true,
  bencana: true,
};

type SeriesPoint = {
  label: string;
  inVal: number;
  outVal: number;
  startMs: number;
  endMs: number;
  mobil?: number;
  motor?: number;
  truk?: number;
  bus?: number;
};

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function buildTimeSlots(window: TimeWindowId, now = new Date()): SeriesPoint[] {
  if (window === 'daily' || window === 'monthly') {
    const days = window === 'daily' ? 7 : 30;
    const endDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Array.from({ length: days }, (_, i) => {
      const start = new Date(endDay.getTime() - (days - 1 - i) * 24 * 60 * 60 * 1000);
      return {
        label: `${start.getDate()} ${SHORT_MONTHS[start.getMonth()] || ''}`,
        inVal: 0,
        outVal: 0,
        startMs: start.getTime(),
        endMs: start.getTime() + 24 * 60 * 60 * 1000,
      };
    });
  }
  return Array.from({ length: 12 }, (_, i) => {
    const offset = 11 - i;
    const start = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
    return {
      label: `${SHORT_MONTHS[start.getMonth()] || ''} ${String(start.getFullYear()).slice(-2)}`,
      inVal: 0,
      outVal: 0,
      startMs: start.getTime(),
      endMs: end.getTime(),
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

function buildSmoothPath(points: Array<{ x: number; y: number }>, minY: number, maxY: number): string {
  const n = points.length;
  if (n === 0) return '';
  if (n === 1) return `M ${points[0].x.toFixed(2)},${points[0].y.toFixed(2)}`;
  if (n === 2) {
    return `M ${points[0].x.toFixed(2)},${points[0].y.toFixed(2)} L ${points[1].x.toFixed(2)},${points[1].y.toFixed(2)}`;
  }

  const d: number[] = new Array(n - 1);
  for (let i = 0; i < n - 1; i++) {
    const dx = points[i + 1].x - points[i].x;
    d[i] = dx !== 0 ? (points[i + 1].y - points[i].y) / dx : 0;
  }

  const m: number[] = new Array(n);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) {
      m[i] = 0;
    } else {
      m[i] = (d[i - 1] + d[i]) / 2;
    }
  }

  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(d[i]) < 1e-9) {
      m[i] = 0;
      m[i + 1] = 0;
    } else {
      const a = m[i] / d[i];
      const b = m[i + 1] / d[i];
      const sq = a * a + b * b;
      if (sq > 9) {
        const tau = 3 / Math.sqrt(sq);
        m[i] = tau * a * d[i];
        m[i + 1] = tau * b * d[i];
      }
    }
  }

  const clampY = (v: number) => Math.max(minY, Math.min(maxY, v));
  let path = `M ${points[0].x.toFixed(2)},${points[0].y.toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const dx3 = (p1.x - p0.x) / 3;
    const cp1x = p0.x + dx3;
    const cp1y = clampY(p0.y + m[i] * dx3);
    const cp2x = p1.x - dx3;
    const cp2y = clampY(p1.y - m[i + 1] * dx3);
    path += ` C ${cp1x.toFixed(2)},${cp1y.toFixed(2)} ${cp2x.toFixed(2)},${cp2y.toFixed(2)} ${p1.x.toFixed(2)},${p1.y.toFixed(2)}`;
  }
  return path;
}

function fmtNum(n: number): string {
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Math.round(n));
}

function fmtCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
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
  bencana?: number;
};

export const TrafficAnalyticsRow: React.FC<{
  timeWindow: TimeWindowId;
  onChangeTimeWindow: (w: TimeWindowId) => void;
  activeCctvCount?: number;
  trafficPins?: MapPin[];
  countingRows?: Array<Record<string, unknown>>;
  countingTicks?: CountingTick[];
  trendPoints?: Array<{ label: string; inVal: number; outVal: number; total?: number }>;
  smClassification?: {
    total: number;
    motor: number;
    minibus: number;
    mobil: number;
    truck: number;
    truk: number;
    bus: number;
  };
  smSummary?: {
    total: number;
    in_total: number;
    out_total: number;
  };
  comparisonBadges?: {
    label?: string;
    traffic?: { current?: number; previous?: number; delta?: number; pct: number; up: boolean; text: string };
    obvit?: { current?: number; previous?: number; delta?: number; pct: number; up: boolean; text: string };
    ibadah?: { current?: number; previous?: number; delta?: number; pct: number; up: boolean; text: string };
    wisata?: { current?: number; previous?: number; delta?: number; pct: number; up: boolean; text: string };
    gangguan?: { current?: number; previous?: number; delta?: number; pct: number; up: boolean; text: string };
  };
  gangguanCounts?: GangguanBreakdown;
  categoryItems?: Record<AnalyticsCategoryId, CategoryLocationItem[]>;
  mapPoldaId?: string;
  mapPolresId?: string;
  riskByProvince?: Map<string, { total: number; ops: number }>;
  mapBasemap?: MapBasemap;
  rangeStart?: string;
  rangeEnd?: string;
  aleshaUser?: {
    id?: string | number;
    name?: string;
    role?: string;
    level?: string;
    polda?: string;
    polres?: string;
  };
  aleshaFilters?: {
    provinsi: string;
    kab_kota: string;
    time_window: string;
    start_date: string;
    end_date: string;
  };
}> = ({
  timeWindow,
  onChangeTimeWindow,
  trafficPins = [],
  countingRows = [],
  countingTicks = [],
  trendPoints,
  smClassification,
  smSummary,
  comparisonBadges,
  gangguanCounts = { laka: 0, langgar: 0, perlambatan: 0, pidana: 0, blackspot: 0, troublespot: 0, bencana: 0 },
  categoryItems,
  mapPoldaId = '',
  mapPolresId = '',
  riskByProvince,
  mapBasemap = 'satelit',
  rangeStart = '',
  rangeEnd = '',
  aleshaUser,
  aleshaFilters,
}) => {
  const [selectedSlot, setSelectedSlot] = useState<number>(-1);
  const [hoveredSlot, setHoveredSlot] = useState<number | null>(null);
  const [selectedCategoryPin, setSelectedCategoryPin] = useState<MapPin | null>(null);
  const [showInLine, setShowInLine] = useState(true);
  const [showOutLine, setShowOutLine] = useState(true);
  const [chartFull, setChartFull] = useState(false);
  const [selectedTrafficPin, setSelectedTrafficPin] = useState<MapPin | null>(null);
  const [selectedTrafficCluster, setSelectedTrafficCluster] = useState<MapPin[] | null>(null);
  const [selectedCctvTraffic, setSelectedCctvTraffic] = useState<Awaited<ReturnType<typeof api.smConnectTraffic>>>(null);
  const [selectedCctvLoading, setSelectedCctvLoading] = useState(false);
  const [fullCardId, setFullCardId] = useState<AnalyticsCategoryId | null>(null);
  const [fullSubFilter, setFullSubFilter] = useState<string>('all');
  const [fullFilterOpen, setFullFilterOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const chartMapRef = useRef<CommandMapHandle>(null);
  const modalMapRef = useRef<CommandMapHandle>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!chartFull && !fullCardId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (fullFilterOpen) {
        setFullFilterOpen(false);
        return;
      }
      if (chartFull) {
        setChartFull(false);
        setSelectedTrafficPin(null);
        setSelectedTrafficCluster(null);
      }
      if (fullCardId) {
        setFullCardId(null);
        setFullSubFilter('all');
        setFullFilterOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [chartFull, fullCardId, fullFilterOpen]);

  useEffect(() => {
    if (!chartFull || !selectedTrafficPin) {
      setSelectedCctvTraffic(null);
      setSelectedCctvLoading(false);
      return;
    }
    const namaCctv = selectedTrafficPin.title.trim();
    if (!namaCctv) return;
    let cancelled = false;
    setSelectedCctvLoading(true);
    const { from, to } = timeWindowDateSpan(timeWindow, rangeStart, rangeEnd);
    const provParam = mapPoldaId ? (bpsDaerahFor(mapPoldaId) || mapPoldaId) : undefined;
    const kabParam = mapPolresId ? (bpsWilayahFor(mapPolresId) || mapPolresId) : undefined;
    void api
      .smConnectTraffic({
        nama_cctv: namaCctv,
        provinsi: provParam,
        kab_kota: kabParam,
        time_window: timeWindow,
        start_date: from || undefined,
        end_date: to || undefined,
      })
      .then((res) => {
        if (!cancelled) {
          setSelectedCctvTraffic(res);
          setSelectedCctvLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSelectedCctvTraffic(null);
          setSelectedCctvLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [chartFull, selectedTrafficPin, timeWindow, rangeStart, rangeEnd, mapPoldaId, mapPolresId]);

  const handleSelectTrafficPin = useMemo(
    () => (pin: MapPin) => {
      if (pin.kind === 'cctv') {
        setSelectedTrafficCluster(null);
        setSelectedTrafficPin(pin);
        setSelectedSlot(-1);
      }
    },
    [],
  );

  // Klik klaster hanya zoom-in memecah marker; data baru ditampilkan saat salah satu marker CCTV diklik
  const handleSelectTrafficCluster = useMemo(
    () => () => {
      setSelectedTrafficCluster(null);
    },
    [],
  );

  const series = useMemo(() => {
    const now = new Date(nowMs);
    const buckets = buildTimeSlots(timeWindow, now);
    const windowStart = buckets[0]?.startMs ?? now.getTime();
    const windowEnd = buckets[buckets.length - 1]?.endMs ?? now.getTime();

    if (Array.isArray(trendPoints) && trendPoints.length > 0) {
      return trendPoints.map((pt, idx) => ({
        label: String(pt.label || ''),
        inVal: Number(pt.inVal || 0),
        outVal: Number(pt.outVal || 0),
        startMs: idx,
        endMs: idx + 1,
      }));
    }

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

  const inLinePath = useMemo(
    () => buildSmoothPath(coords.map((c) => ({ x: c.x, y: c.yIn })), 0, chartH),
    [coords, chartH],
  );
  const inAreaPath = useMemo(() => {
    if (!inLinePath || coords.length === 0) return '';
    return `${inLinePath} L ${coords[coords.length - 1].x.toFixed(2)},${chartH} L ${coords[0].x.toFixed(2)},${chartH} Z`;
  }, [inLinePath, coords, chartH]);

  const outLinePath = useMemo(
    () => buildSmoothPath(coords.map((c) => ({ x: c.x, y: c.yOut })), 0, chartH),
    [coords, chartH],
  );
  const outAreaPath = useMemo(() => {
    if (!outLinePath || coords.length === 0) return '';
    return `${outLinePath} L ${coords[coords.length - 1].x.toFixed(2)},${chartH} L ${coords[0].x.toFixed(2)},${chartH} Z`;
  }, [outLinePath, coords, chartH]);

  const xTickIndices = useMemo(() => {
    const n = coords.length;
    if (n <= 1) return new Set([0]);
    const maxLabels = 6;
    const step = Math.max(1, Math.ceil((n - 1) / (maxLabels - 1)));
    const indices: number[] = [];
    for (let i = 0; i < n; i += step) {
      indices.push(i);
    }
    const last = n - 1;
    const prev = indices[indices.length - 1];
    if (prev !== last) {
      if (last - prev < Math.max(1, step * 0.6) && indices.length > 1) {
        indices[indices.length - 1] = last;
      } else {
        indices.push(last);
      }
    }
    return new Set(indices);
  }, [coords.length]);

  const activeIdx = selectedSlot < 0 ? Math.max(0, coords.length - 1) : Math.min(selectedSlot, coords.length - 1);
  const activePoint = coords[activeIdx] || coords[0];

  const vehicleData = useMemo(() => {
    let mobil = 0;
    let motor = 0;
    let truk = 0;
    let bus = 0;
    if (smClassification) {
      mobil = Number(smClassification.minibus ?? smClassification.mobil ?? 0) || 0;
      motor = Number(smClassification.motor ?? 0) || 0;
      truk = Number(smClassification.truck ?? smClassification.truk ?? 0) || 0;
      bus = Number(smClassification.bus ?? 0) || 0;
    } else {
      for (const row of countingRows) {
        mobil += Number(row.minibus || row.mobil || 0) || 0;
        motor += Number(row.motor || 0) || 0;
        truk += Number(row.truck || row.truk || 0) || 0;
        bus += Number(row.bus || 0) || 0;
      }
    }
    const partsSum = mobil + motor + truk + bus;
    const sum = smClassification
      ? Number(smClassification.total || smSummary?.total || partsSum)
      : partsSum;
    const total = Math.max(1, partsSum || sum);
    return {
      total: sum,
      items: [
        { label: 'Mobil', count: mobil, pct: total > 0 ? Math.round((mobil / total) * 100) : 0, color: '#2b6cb0', icon: '/figma-tmc/vehicles/mobil.png' },
        { label: 'Motor', count: motor, pct: total > 0 ? Math.round((motor / total) * 100) : 0, color: '#ffc61b', icon: '/figma-tmc/vehicles/motor.png' },
        { label: 'Truk', count: truk, pct: total > 0 ? Math.round((truk / total) * 100) : 0, color: '#22c55e', icon: '/figma-tmc/vehicles/truk.png' },
        { label: 'Bus', count: bus, pct: total > 0 ? Math.round((bus / total) * 100) : 0, color: '#a855f7', icon: '/figma-tmc/vehicles/bus.png' },
      ],
    };
  }, [smClassification, smSummary, countingRows]);

  const cctvCategoryData = useMemo(() => {
    let monitoring = 0;
    let analitik = 0;
    for (const pin of trafficPins) {
      if (pin.layer === 'traffic') {
        analitik += 1;
      } else {
        monitoring += 1;
      }
    }
    const total = monitoring + analitik;
    const denom = Math.max(1, total);
    return {
      total,
      items: [
        {
          label: 'CCTV Monitoring',
          count: monitoring,
          pct: total > 0 ? Math.round((monitoring / denom) * 100) : 0,
          color: '#38bdf8',
        },
        {
          label: 'CCTV Analitik',
          count: analitik,
          pct: total > 0 ? Math.round((analitik / denom) * 100) : 0,
          color: '#ffc61b',
        },
      ],
    };
  }, [trafficPins]);

  const donutSegments = useMemo(() => {
    const radius = 54;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;
    const denom = Math.max(1, cctvCategoryData.total);
    return cctvCategoryData.items.map((item) => {
      const length = cctvCategoryData.total > 0 ? (item.count / denom) * circumference : 0;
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
  }, [cctvCategoryData]);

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
          icon: sub.defaultIcon,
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

  const sparkInPath = useMemo(() => {
    const step = 110 / Math.max(1, series.length - 1);
    return buildSmoothPath(
      series.map((pt, idx) => ({
        x: idx * step,
        y: 20 - Math.min(1, pt.inVal / maxY) * 18,
      })),
      1,
      21,
    );
  }, [series, maxY]);

  const sparkOutPath = useMemo(() => {
    const step = 110 / Math.max(1, series.length - 1);
    return buildSmoothPath(
      series.map((pt, idx) => ({
        x: idx * step,
        y: 20 - Math.min(1, pt.outVal / maxY) * 18,
      })),
      1,
      21,
    );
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

  // Per-CCTV data for Rincian Peta Traffic & Trend Arus Kendaraan modal (hanya saat salah satu CCTV diklik)
  const hasModalSelection = Boolean(selectedTrafficPin);

  const selectedCctvRows = useMemo(() => {
    if (!hasModalSelection) return [] as Array<Record<string, unknown>>;
    if (Array.isArray(selectedCctvTraffic?.counting_rows)) {
      return selectedCctvTraffic.counting_rows;
    }
    const targetPins = selectedTrafficPin ? [selectedTrafficPin] : (selectedTrafficCluster || []);
    const targetIds = new Set(
      targetPins
        .map((p) => (p.id.startsWith('cctv-') ? p.id.slice(5) : p.id).trim().toLowerCase())
        .filter(Boolean),
    );
    const targetNames = targetPins.map((p) => p.title.trim().toLowerCase()).filter(Boolean);
    return countingRows.filter((row) => {
      const rId = String(row.id_datacctv || row.streamId || row.stream_id || '').trim().toLowerCase();
      const rName = String(row.nama_cctv || row.namaCctv || row.nama_titik || '').trim().toLowerCase();
      if (rId && targetIds.has(rId)) return true;
      return Boolean(rName && targetNames.some((t) => rName === t || rName.includes(t) || t.includes(rName)));
    });
  }, [hasModalSelection, selectedTrafficPin, selectedTrafficCluster, selectedCctvTraffic, countingRows]);

  const isPeopleMode = selectedCctvTraffic?.counting_mode === 'people';

  const modalVehicleData = useMemo(() => {
    if (!hasModalSelection) {
      return { total: 0, items: vehicleData.items.map((it) => ({ ...it, count: 0, pct: 0 })) };
    }
    const cls = selectedCctvTraffic?.classification;
    if (isPeopleMode) {
      const pria = Number(cls?.pria ?? selectedCctvTraffic?.summary?.pria ?? 0) || 0;
      const wanita = Number(cls?.wanita ?? selectedCctvTraffic?.summary?.wanita ?? 0) || 0;
      const partsSum = pria + wanita;
      const sum = Number(cls?.total || selectedCctvTraffic?.summary?.total || partsSum);
      const total = Math.max(1, partsSum || sum);
      return {
        total: sum,
        items: [
          { label: 'Pria', count: pria, pct: sum > 0 ? Math.round((pria / total) * 100) : 0, color: '#38bdf8', icon: '' },
          { label: 'Wanita', count: wanita, pct: sum > 0 ? Math.round((wanita / total) * 100) : 0, color: '#ec4899', icon: '' },
        ],
      };
    }
    let mobil = 0;
    let motor = 0;
    let truk = 0;
    let bus = 0;
    if (cls) {
      mobil = Number(cls.minibus ?? cls.mobil ?? 0) || 0;
      motor = Number(cls.motor ?? 0) || 0;
      truk = Number(cls.truck ?? cls.truk ?? 0) || 0;
      bus = Number(cls.bus ?? 0) || 0;
    } else {
      for (const row of selectedCctvRows) {
        mobil += Number(row.minibus || row.mobil || 0) || 0;
        motor += Number(row.motor || 0) || 0;
        truk += Number(row.truck || row.truk || 0) || 0;
        bus += Number(row.bus || 0) || 0;
      }
    }
    const partsSum = mobil + motor + truk + bus;
    const sum = cls
      ? Number(cls.total || selectedCctvTraffic?.summary?.total || partsSum)
      : Number(selectedCctvTraffic?.summary?.total || partsSum);
    const total = Math.max(1, partsSum || sum);
    return {
      total: sum,
      items: [
        { label: 'Mobil', count: mobil, pct: total > 0 ? Math.round((mobil / total) * 100) : 0, color: '#2b6cb0', icon: '/figma-tmc/vehicles/mobil.png' },
        { label: 'Motor', count: motor, pct: total > 0 ? Math.round((motor / total) * 100) : 0, color: '#ffc61b', icon: '/figma-tmc/vehicles/motor.png' },
        { label: 'Truk', count: truk, pct: total > 0 ? Math.round((truk / total) * 100) : 0, color: '#22c55e', icon: '/figma-tmc/vehicles/truk.png' },
        { label: 'Bus', count: bus, pct: total > 0 ? Math.round((bus / total) * 100) : 0, color: '#a855f7', icon: '/figma-tmc/vehicles/bus.png' },
      ],
    };
  }, [hasModalSelection, selectedCctvTraffic, selectedCctvRows, vehicleData.items]);

  const modalDonutSegments = useMemo(() => {
    const radius = 54;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;
    const denom = Math.max(1, modalVehicleData.total);
    return modalVehicleData.items.map((item) => {
      const length = modalVehicleData.total > 0 ? (item.count / denom) * circumference : 0;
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
  }, [modalVehicleData]);

  const modalSeries = useMemo(() => {
    const now = new Date(nowMs);
    const buckets = buildTimeSlots(timeWindow, now);
    if (!hasModalSelection) return buckets;
    const apiTrend = selectedCctvTraffic?.trend;
    if (Array.isArray(apiTrend) && apiTrend.length > 0) {
      return apiTrend.map((pt, idx) => {
        const raw = pt as Record<string, unknown>;
        const hasVehicle =
          'motor' in raw || 'minibus' in raw || 'mobil' in raw || 'truck' in raw || 'truk' in raw || 'bus' in raw;
        return {
          label: String(pt.label || ''),
          inVal: Number(pt.inVal || 0),
          outVal: Number(pt.outVal || 0),
          startMs: idx,
          endMs: idx + 1,
          ...(hasVehicle
            ? {
                mobil: Number(raw.minibus ?? raw.mobil ?? 0) || 0,
                motor: Number(raw.motor ?? 0) || 0,
                truk: Number(raw.truck ?? raw.truk ?? 0) || 0,
                bus: Number(raw.bus ?? 0) || 0,
              }
            : {}),
        };
      });
    }
    const windowStart = buckets[0]?.startMs ?? now.getTime();
    const windowEnd = buckets[buckets.length - 1]?.endMs ?? now.getTime();
    const last = buckets[buckets.length - 1];
    for (const row of selectedCctvRows) {
      const { inVal, outVal } = rowInOut(row);
      const ts = parseCountingTime(row, now.getTime());
      let bucket = last;
      if (ts != null) {
        if (ts < windowStart || ts >= windowEnd) continue;
        bucket = buckets.find((slot) => ts >= slot.startMs && ts < slot.endMs) || last;
      }
      bucket.inVal += inVal;
      bucket.outVal += outVal;
      bucket.mobil = (bucket.mobil || 0) + (Number(row.minibus || row.mobil || 0) || 0);
      bucket.motor = (bucket.motor || 0) + (Number(row.motor || 0) || 0);
      bucket.truk = (bucket.truk || 0) + (Number(row.truck || row.truk || 0) || 0);
      bucket.bus = (bucket.bus || 0) + (Number(row.bus || 0) || 0);
    }
    return buckets;
  }, [hasModalSelection, selectedCctvTraffic, selectedCctvRows, timeWindow, nowMs]);

  const modalMaxY = useMemo(() => {
    const peak = Math.max(0, ...modalSeries.flatMap((p) => [p.inVal, p.outVal]));
    if (peak <= 0) return 100;
    return Math.ceil((peak * 1.15) / 4) * 4;
  }, [modalSeries]);

  const modalCoords = useMemo(() => {
    const step = chartW / Math.max(1, modalSeries.length - 1);
    return modalSeries.map((pt, idx) => {
      const x = idx * step;
      const yIn = chartH - Math.min(1, pt.inVal / modalMaxY) * chartH;
      const yOut = chartH - Math.min(1, pt.outVal / modalMaxY) * chartH;
      return { ...pt, x, yIn, yOut };
    });
  }, [modalSeries, modalMaxY]);

  const modalInLinePath = useMemo(
    () => buildSmoothPath(modalCoords.map((c) => ({ x: c.x, y: c.yIn })), 0, chartH),
    [modalCoords, chartH],
  );
  const modalInAreaPath = useMemo(() => {
    if (!modalInLinePath || modalCoords.length === 0) return '';
    return `${modalInLinePath} L ${modalCoords[modalCoords.length - 1].x.toFixed(2)},${chartH} L ${modalCoords[0].x.toFixed(2)},${chartH} Z`;
  }, [modalInLinePath, modalCoords, chartH]);

  const modalOutLinePath = useMemo(
    () => buildSmoothPath(modalCoords.map((c) => ({ x: c.x, y: c.yOut })), 0, chartH),
    [modalCoords, chartH],
  );
  const modalOutAreaPath = useMemo(() => {
    if (!modalOutLinePath || modalCoords.length === 0) return '';
    return `${modalOutLinePath} L ${modalCoords[modalCoords.length - 1].x.toFixed(2)},${chartH} L ${modalCoords[0].x.toFixed(2)},${chartH} Z`;
  }, [modalOutLinePath, modalCoords, chartH]);

  const modalXTickIndices = useMemo(() => {
    const n = modalCoords.length;
    if (n <= 1) return new Set([0]);
    const maxLabels = 6;
    const step = Math.max(1, Math.ceil((n - 1) / (maxLabels - 1)));
    const indices: number[] = [];
    for (let i = 0; i < n; i += step) {
      indices.push(i);
    }
    const last = n - 1;
    const prev = indices[indices.length - 1];
    if (prev !== last) {
      if (last - prev < Math.max(1, step * 0.6) && indices.length > 1) {
        indices[indices.length - 1] = last;
      } else {
        indices.push(last);
      }
    }
    return new Set(indices);
  }, [modalCoords.length]);

  const effectiveSlot = hoveredSlot !== null ? hoveredSlot : selectedSlot;
  const modalActiveIdx = effectiveSlot < 0 ? Math.max(0, modalCoords.length - 1) : Math.min(effectiveSlot, modalCoords.length - 1);
  const modalActivePoint = modalCoords[modalActiveIdx] || modalCoords[0];

  const modalSeriesTotals = useMemo(() => {
    if (selectedCctvTraffic?.summary) {
      return {
        inSum: Number(selectedCctvTraffic.summary.in_total || 0),
        outSum: Number(selectedCctvTraffic.summary.out_total || 0),
      };
    }
    let inSum = 0;
    let outSum = 0;
    for (const pt of modalSeries) {
      inSum += pt.inVal;
      outSum += pt.outVal;
    }
    if (inSum === 0 && outSum === 0 && modalVehicleData.total > 0) {
      inSum = Math.round(modalVehicleData.total * 0.51);
      outSum = Math.max(0, modalVehicleData.total - inSum);
    }
    return { inSum, outSum };
  }, [selectedCctvTraffic, modalSeries, modalVehicleData.total]);

  return (
    <div
      className="grid shrink-0 grid-cols-1 gap-2 px-3 pb-1.5 pt-0.5 font-['Roboto_Condensed',Roboto,sans-serif] sm:grid-cols-2 lg:grid-cols-5 2xl:gap-2.5 2xl:pb-2 2xl:pt-1"
      data-node-id="2:6"
    >
      {/* Modal Layar Penuh Rincian Peta Traffic (Peta + Trend + Klasifikasi per CCTV) */}
      {chartFull ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="traffic-chart-modal-title"
          onClick={() => {
            setChartFull(false);
            setSelectedTrafficPin(null);
            setSelectedTrafficCluster(null);
          }}
          className="fixed inset-0 z-[1300] flex items-center justify-center bg-[#010b1c]/80 p-2.5 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative flex h-full max-h-[820px] w-full max-w-[1280px] flex-col overflow-hidden rounded-xl border border-[#1b4b8a] bg-[#082450] p-3 shadow-[0_24px_64px_rgba(0,0,0,0.65)] sm:p-4"
            data-node-id="2:232"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1594e6]/30 pb-2.5" data-node-id="2:233">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[#1594e6]/40 bg-[#082c61]">
                  <img src="/figma-tmc/8bb01fc757a09692.svg" alt="" className="size-[24px]" />
                </div>
                <div className="min-w-0">
                  <h3 id="traffic-chart-modal-title" className="truncate text-lg font-bold text-[#f4f8ff] sm:text-xl">
                    Rincian Peta CCTV &amp; Trend Arus Kendaraan
                  </h3>
                  <p className="truncate text-xs text-[#9dd4ff]">
                    {selectedTrafficPin
                      ? `${selectedTrafficPin.title}${selectedTrafficPin.place ? ` · ${selectedTrafficPin.place}` : ''} (${fmtNum(modalVehicleData.total)} kendaraan)`
                      : 'Klik salah satu marker CCTV pada peta untuk menampilkan grafik arus & klasifikasi'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex items-center">
                  <svg
                    viewBox="0 0 24 24"
                    className="pointer-events-none absolute left-2.5 size-3.5 text-[#ffd86b]"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
                  </svg>
                  <select
                    value={timeWindow}
                    onChange={(e) => onChangeTimeWindow(e.target.value as TimeWindowId)}
                    aria-label="Filter periode waktu"
                    className="h-[32px] cursor-pointer appearance-none rounded-full border border-[#1b4b8a] bg-[#03122b] pl-8 pr-7 text-[12px] font-bold text-[#ffc61b] shadow-sm transition hover:border-[#2b6cb0] focus:border-[#ffc61b] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ffc61b]"
                  >
                    {TIME_WINDOWS.map((win) => (
                      <option key={win.id} value={win.id} className="bg-[#04183a] text-[#f4f8ff]">
                        {win.label}
                      </option>
                    ))}
                  </select>
                  <span className="pointer-events-none absolute right-2.5 text-[10px] text-[#9dd4ff]">▾</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setChartFull(false);
                    setSelectedTrafficPin(null);
                    setSelectedTrafficCluster(null);
                  }}
                  title="Tutup layar penuh"
                  aria-pressed={true}
                  className="flex h-[32px] shrink-0 items-center gap-1 rounded-full border border-[#ff6b64]/50 bg-[#521622]/85 px-3 text-[12px] font-bold text-[#ffd2cf] transition hover:bg-[#701d2d] hover:text-white"
                >
                  <span>✕</span>
                  <span>Tutup</span>
                </button>
              </div>
            </div>

            <div className="mt-2.5 grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto lg:grid-cols-[1.45fr_1fr] lg:overflow-hidden">
              {/* Kiri: Peta & Marker Titik Pantau Traffic (seragam dengan card kategori lain) */}
              <div className="relative flex min-h-[260px] flex-col overflow-hidden rounded-[14px] border border-[#1594e6]/40 bg-[#041531] lg:min-h-0">
                <CommandOsmMap
                  ref={chartMapRef}
                  poldaId={mapPoldaId}
                  polresId={mapPolresId}
                  riskByProvince={riskByProvince || emptyRiskMap}
                  pins={trafficPins}
                  layers={TRAFFIC_MODAL_LAYERS}
                  showBoundaryFill={true}
                  onSelectPin={handleSelectTrafficPin}
                  onSelectCluster={handleSelectTrafficCluster}
                  basemap={mapBasemap}
                />
                <div className="pointer-events-auto absolute left-3 top-3 z-[640] flex flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={() => chartMapRef.current?.zoomIn()}
                    title="Perbesar (Zoom In)"
                    aria-label="Perbesar peta"
                    className="flex size-9 items-center justify-center rounded-[10px] border border-[#0b70b9] bg-[#041531]/95 text-lg font-bold text-[#f4f8ff] shadow-lg transition hover:border-[#38bdf8] hover:bg-[#082450]"
                  >
                    +
                  </button>
                  <button
                    type="button"
                    onClick={() => chartMapRef.current?.zoomOut()}
                    title="Perkecil (Zoom Out)"
                    aria-label="Perkecil peta"
                    className="flex size-9 items-center justify-center rounded-[10px] border border-[#0b70b9] bg-[#041531]/95 text-lg font-bold text-[#f4f8ff] shadow-lg transition hover:border-[#38bdf8] hover:bg-[#082450]"
                  >
                    −
                  </button>
                  <button
                    type="button"
                    onClick={() => chartMapRef.current?.reset()}
                    title="Pusatkan peta"
                    aria-label="Pusatkan peta"
                    className="flex size-9 items-center justify-center rounded-[10px] border border-[#0b70b9] bg-[#041531]/95 text-sm font-bold text-[#7dd3fc] shadow-lg transition hover:border-[#38bdf8] hover:bg-[#082450]"
                  >
                    ⌖
                  </button>
                </div>
                <div className="pointer-events-none absolute right-3 top-3 z-[640] rounded-full border border-[#1594e6]/60 bg-[#041531]/90 px-3 py-1 text-[11.5px] font-bold text-[#f4f8ff] shadow-lg backdrop-blur-sm">
                  {fmtNum(trafficPins.length)} marker tampil di peta
                </div>
              </div>

              {/* Kanan: Trend Arus Kendaraan + Klasifikasi Kendaraan (per CCTV / klaster ketika marker diklik) */}
              <div className="flex min-h-0 flex-col gap-2.5 lg:h-full lg:overflow-hidden">
                {!hasModalSelection ? (
                  <div className="flex min-h-[260px] flex-1 flex-col items-center justify-center gap-3 rounded-[14px] border border-dashed border-[#1594e6]/50 bg-[#04183a]/75 p-6 text-center">
                    <div className="flex size-14 items-center justify-center rounded-2xl border border-[#38bdf8]/40 bg-[#082c61] shadow-lg">
                      <img src="/figma-tmc/10b0115c0d3e99ca.svg" alt="" className="size-8" />
                    </div>
                    <div className="max-w-[300px]">
                      <h4 className="text-base font-bold text-[#f4f8ff]">Pilih Salah Satu Marker CCTV di Peta</h4>
                      <p className="mt-1 text-xs leading-relaxed text-[#9dd4ff]">
                        Klik salah satu marker CCTV pada peta di sebelah kiri untuk menampilkan grafik{' '}
                        <strong className="text-[#f4f8ff]">Trend Arus Kendaraan</strong> dan{' '}
                        <strong className="text-[#f4f8ff]">Klasifikasi Kendaraan</strong> sesuai data gateway SM Connect.
                      </p>
                    </div>
                  </div>
                ) : (
                  <>
                {/* Panel Trend Arus Kendaraan */}
                <div className="flex min-h-[220px] flex-1 flex-col rounded-[14px] border border-[#1594e6]/35 bg-[#04183a]/80 p-2.5 lg:min-h-0 xl:p-3">
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 border-b border-[#1594e6]/25 pb-1.5">
                    <div className="flex min-w-0 items-center gap-2">
                      <img src="/figma-tmc/8bb01fc757a09692.svg" alt="" className="size-[18px] shrink-0" />
                      <div className="min-w-0 leading-tight">
                        <h4 className="truncate text-sm font-bold text-[#f4f8ff]">Trend Arus Kendaraan</h4>
                        <p className="truncate text-[10.5px] font-semibold text-[#ffd86b]">
                          {selectedTrafficPin
                            ? selectedTrafficPin.title
                            : `Klaster ${selectedTrafficCluster?.length || 0} CCTV`}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {selectedCctvLoading ? (
                        <span className="rounded-full bg-[#0b3a70] px-2 py-0.5 text-[10px] font-semibold text-[#7dd3fc]">
                          Memuat...
                        </span>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTrafficPin(null);
                          setSelectedTrafficCluster(null);
                        }}
                        className="rounded-full border border-[#38bdf8]/40 bg-[#07214d] px-2 py-0.5 text-[10.5px] font-semibold text-[#bae6fd] hover:border-[#38bdf8] hover:text-white"
                      >
                        ✕ Reset
                      </button>
                    </div>
                  </div>

                  {/* 3 Ringkasan Cepat Total / IN (Hijau) / OUT (Merah) — atau Pengunjung Pria / Wanita untuk OBJEK VITAL */}
                  <div className="mb-2 grid grid-cols-3 gap-2">
                    <div className="rounded-[10px] border border-[#1594e6]/35 bg-[#07214d]/75 px-2.5 py-1">
                      <p className="text-[10.5px] text-[#9dd4ff]">{isPeopleMode ? 'Total Pengunjung' : 'Total Arus'}</p>
                      <p className="text-sm font-bold tabular-nums text-[#f4f8ff]">{fmtNum(modalVehicleData.total)}</p>
                    </div>
                    <div className={`flex items-center gap-2 rounded-[10px] px-2.5 py-1 ${isPeopleMode ? 'border border-[#38bdf8]/50 bg-[#082f49]/75' : 'border border-[#22c55e]/50 bg-[#063d28]/70'}`}>
                      {isPeopleMode ? (
                        <span className="grid size-6 shrink-0 place-items-center rounded bg-[#0ea5e9]/25 text-xs font-bold text-[#38bdf8]">♂</span>
                      ) : (
                        <img src="/figma-tmc/icon-in.png" alt="Masuk (IN)" className="size-6 shrink-0 rounded object-contain" />
                      )}
                      <div className="min-w-0">
                        <p className={`truncate text-[10.5px] ${isPeopleMode ? 'text-[#bae6fd]' : 'text-[#bbf7d0]'}`}>{isPeopleMode ? 'Pria' : 'Masuk (IN)'}</p>
                        <p className={`text-sm font-bold tabular-nums ${isPeopleMode ? 'text-[#38bdf8]' : 'text-[#4ade80]'}`}>{fmtNum(modalSeriesTotals.inSum)}</p>
                      </div>
                    </div>
                    <div className={`flex items-center gap-2 rounded-[10px] px-2.5 py-1 ${isPeopleMode ? 'border border-[#ec4899]/50 bg-[#4a1030]/70' : 'border border-[#ef4444]/50 bg-[#3d1018]/70'}`}>
                      {isPeopleMode ? (
                        <span className="grid size-6 shrink-0 place-items-center rounded bg-[#ec4899]/25 text-xs font-bold text-[#f472b6]">♀</span>
                      ) : (
                        <img src="/figma-tmc/icon-out.png" alt="Keluar (OUT)" className="size-6 shrink-0 rounded object-contain" />
                      )}
                      <div className="min-w-0">
                        <p className={`truncate text-[10.5px] ${isPeopleMode ? 'text-[#fbcfe8]' : 'text-[#fecaca]'}`}>{isPeopleMode ? 'Wanita' : 'Keluar (OUT)'}</p>
                        <p className={`text-sm font-bold tabular-nums ${isPeopleMode ? 'text-[#f472b6]' : 'text-[#ff6b64]'}`}>{fmtNum(modalSeriesTotals.outSum)}</p>
                      </div>
                    </div>
                  </div>

                  {selectedCctvRows.length === 0 && !(Array.isArray(selectedCctvTraffic?.trend) && selectedCctvTraffic.trend.some((p) => (p.inVal || 0) + (p.outVal || 0) > 0)) ? (
                    <div className="flex min-h-0 flex-1 items-center justify-center text-center text-sm text-[#9ec5e8]">
                      {selectedCctvLoading ? 'Memuat data arus CCTV...' : 'Belum ada data arus kendaraan pada CCTV ini.'}
                    </div>
                  ) : (
                    <div className="flex min-h-[115px] flex-1 flex-col select-none lg:min-h-0" data-node-id="2:247">
                      <div className="flex min-h-0 flex-1 items-stretch gap-2 pt-2">
                        {/* Sumbu Y sejajar presisi dengan area grafik */}
                        <div className="flex w-9 shrink-0 flex-col justify-between py-[2px] text-right text-[10.5px] font-medium tabular-nums text-[#9dd4ff]">
                          <span>{fmtCompact(modalMaxY)}</span>
                          <span>{fmtCompact(modalMaxY * 0.75)}</span>
                          <span>{fmtCompact(modalMaxY * 0.5)}</span>
                          <span>{fmtCompact(modalMaxY * 0.25)}</span>
                          <span>0</span>
                        </div>

                        {/* Area Plot */}
                        <div
                          className="relative min-w-0 flex-1"
                          onMouseLeave={() => setHoveredSlot(null)}
                        >
                          {/* Garis Grid Horizontal & Vertikal Halus */}
                          <div className="pointer-events-none absolute inset-0 flex flex-col justify-between">
                            {[0, 1, 2, 3, 4].map((idx) => (
                              <div
                                key={idx}
                                className={`h-px w-full ${idx === 4 ? 'bg-[#3b66ad]/70' : 'bg-[#13346b]/45'}`}
                              />
                            ))}
                          </div>
                          <div className="pointer-events-none absolute inset-0">
                            {modalCoords.map((pt, idx) =>
                              modalXTickIndices.has(idx) ? (
                                <div
                                  key={`vg-${idx}`}
                                  className="absolute inset-y-0 w-px bg-[#13346b]/35"
                                  style={{ left: `${(pt.x / chartW) * 100}%` }}
                                />
                              ) : null,
                            )}
                          </div>

                          <svg viewBox={`0 0 ${chartW} ${chartH}`} preserveAspectRatio="none" className="relative z-10 h-full w-full overflow-visible">
                            <defs>
                              <linearGradient id="inStrokeGrad" x1="0" y1="0" x2="1" y2="0">
                                <stop offset="0%" stopColor="#16a34a" />
                                <stop offset="50%" stopColor="#22c55e" />
                                <stop offset="100%" stopColor="#4ade80" />
                              </linearGradient>
                              <linearGradient id="inFillGrad" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#22c55e" stopOpacity="0.34" />
                                <stop offset="65%" stopColor="#16a34a" stopOpacity="0.10" />
                                <stop offset="100%" stopColor="#16a34a" stopOpacity="0.0" />
                              </linearGradient>
                              <linearGradient id="outStrokeGrad" x1="0" y1="0" x2="1" y2="0">
                                <stop offset="0%" stopColor="#dc2626" />
                                <stop offset="50%" stopColor="#ef4444" />
                                <stop offset="100%" stopColor="#f87171" />
                              </linearGradient>
                              <linearGradient id="outFillGrad" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#ef4444" stopOpacity="0.32" />
                                <stop offset="65%" stopColor="#dc2626" stopOpacity="0.10" />
                                <stop offset="100%" stopColor="#dc2626" stopOpacity="0.0" />
                              </linearGradient>
                            </defs>

                            {showInLine ? (
                              <>
                                <path d={modalInAreaPath} fill="url(#inFillGrad)" />
                                <path
                                  d={modalInLinePath}
                                  fill="none"
                                  stroke="url(#inStrokeGrad)"
                                  strokeWidth="2.6"
                                  vectorEffect="non-scaling-stroke"
                                  strokeLinejoin="round"
                                  strokeLinecap="round"
                                />
                              </>
                            ) : null}

                            {showOutLine ? (
                              <>
                                <path d={modalOutAreaPath} fill="url(#outFillGrad)" />
                                <path
                                  d={modalOutLinePath}
                                  fill="none"
                                  stroke="url(#outStrokeGrad)"
                                  strokeWidth="2.4"
                                  vectorEffect="non-scaling-stroke"
                                  strokeLinejoin="round"
                                  strokeLinecap="round"
                                />
                              </>
                            ) : null}

                            {modalActivePoint ? (
                              <line
                                x1={modalActivePoint.x}
                                y1={0}
                                x2={modalActivePoint.x}
                                y2={chartH}
                                stroke="#38bdf8"
                                strokeOpacity="0.65"
                                strokeWidth="1.25"
                                strokeDasharray="3 3"
                                vectorEffect="non-scaling-stroke"
                              />
                            ) : null}
                          </svg>

                          {/* Titik Fokus Bulat Presisi dengan Halo */}
                          {modalActivePoint ? (
                            <>
                              {showInLine ? (
                                <span
                                  className="pointer-events-none absolute z-20 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#22c55e] shadow-[0_0_0_5px_rgba(34,197,94,0.28)] transition-all duration-150 ease-out"
                                  style={{
                                    left: `${(modalActivePoint.x / chartW) * 100}%`,
                                    top: `${(modalActivePoint.yIn / chartH) * 100}%`,
                                  }}
                                />
                              ) : null}
                              {showOutLine ? (
                                <span
                                  className="pointer-events-none absolute z-20 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#ef4444] shadow-[0_0_0_5px_rgba(239,68,68,0.28)] transition-all duration-150 ease-out"
                                  style={{
                                    left: `${(modalActivePoint.x / chartW) * 100}%`,
                                    top: `${(modalActivePoint.yOut / chartH) * 100}%`,
                                  }}
                                />
                              ) : null}

                              {/* Callout Tooltip Mengambang (Glassmorphism & Informatif) */}
                              <div
                                className="pointer-events-none absolute top-1.5 z-40 min-w-[148px] rounded-[12px] border border-[#38bdf8]/55 bg-gradient-to-b from-[#072658]/95 to-[#03132e]/95 px-3 py-2 shadow-[0_14px_32px_rgba(0,0,0,0.6),0_0_0_1px_rgba(56,189,248,0.18)] backdrop-blur-md transition-all duration-150 ease-out"
                                style={
                                  modalActivePoint.x / chartW < 0.24
                                    ? { left: '6px' }
                                    : modalActivePoint.x / chartW > 0.76
                                      ? { right: '6px' }
                                      : { left: `${(modalActivePoint.x / chartW) * 100}%`, transform: 'translateX(-50%)' }
                                }
                              >
                                <div className="mb-1.5 flex items-center justify-between gap-3 border-b border-[#38bdf8]/25 pb-1">
                                  <span className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-[#ffd86b]">
                                    <span className="size-1.5 rounded-full bg-[#38bdf8] shadow-[0_0_6px_#38bdf8]" />
                                    {modalActivePoint.label}
                                  </span>
                                  <span className="rounded bg-[#0d3570]/90 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-[#9dd4ff]">
                                    {TIME_WINDOWS.find((w) => w.id === timeWindow)?.label || 'Harian'}
                                  </span>
                                </div>
                                {(() => {
                                  const slotTotal = modalActivePoint.inVal + modalActivePoint.outVal;
                                  const seriesTotal = modalSeries.reduce((s, p) => s + p.inVal + p.outVal, 0);
                                  const hasExact =
                                    modalActivePoint.mobil != null ||
                                    modalActivePoint.motor != null ||
                                    modalActivePoint.truk != null ||
                                    modalActivePoint.bus != null;
                                  const ratio = seriesTotal > 0 ? slotTotal / seriesTotal : 0;
                                  const clsCounts = [
                                    {
                                      label: 'Mobil',
                                      icon: '/figma-tmc/vehicles/mobil.png',
                                      color: '#38bdf8',
                                      val: hasExact
                                        ? (modalActivePoint.mobil || 0)
                                        : Math.round((modalVehicleData.items[0]?.count || 0) * ratio),
                                    },
                                    {
                                      label: 'Motor',
                                      icon: '/figma-tmc/vehicles/motor.png',
                                      color: '#ffc61b',
                                      val: hasExact
                                        ? (modalActivePoint.motor || 0)
                                        : Math.round((modalVehicleData.items[1]?.count || 0) * ratio),
                                    },
                                    {
                                      label: 'Truk',
                                      icon: '/figma-tmc/vehicles/truk.png',
                                      color: '#4ade80',
                                      val: hasExact
                                        ? (modalActivePoint.truk || 0)
                                        : Math.round((modalVehicleData.items[2]?.count || 0) * ratio),
                                    },
                                    {
                                      label: 'Bus',
                                      icon: '/figma-tmc/vehicles/bus.png',
                                      color: '#c084fc',
                                      val: hasExact
                                        ? (modalActivePoint.bus || 0)
                                        : Math.round((modalVehicleData.items[3]?.count || 0) * ratio),
                                    },
                                  ];
                                  return (
                                    <div className="mb-1.5 grid grid-cols-2 gap-x-3 gap-y-1 border-b border-white/10 pb-1.5 text-[10.5px]">
                                      {clsCounts.map((c) => (
                                        <div key={c.label} className="flex items-center justify-between gap-1.5">
                                          <span className="flex items-center gap-1 text-[#d7e9ff]">
                                            <img src={c.icon} alt="" className="size-3.5 shrink-0 rounded-sm object-contain" />
                                            <span>{c.label}</span>
                                          </span>
                                          <span className="font-bold tabular-nums" style={{ color: c.color }}>
                                            {fmtNum(c.val)}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  );
                                })()}
                                <div className="space-y-1 text-[11.5px]">
                                  {showInLine ? (
                                    <div className="flex items-center justify-between gap-3">
                                      <span className="flex items-center gap-1.5 text-[#bbf7d0]">
                                        <img src="/figma-tmc/icon-in.png" alt="" className="size-3.5 shrink-0 rounded-sm object-contain" />
                                        Masuk (IN)
                                      </span>
                                      <span className="font-bold tabular-nums text-[#4ade80]">
                                        {fmtNum(modalActivePoint.inVal)}
                                      </span>
                                    </div>
                                  ) : null}
                                  {showOutLine ? (
                                    <div className="flex items-center justify-between gap-3">
                                      <span className="flex items-center gap-1.5 text-[#fecaca]">
                                        <img src="/figma-tmc/icon-out.png" alt="" className="size-3.5 shrink-0 rounded-sm object-contain" />
                                        Keluar (OUT)
                                      </span>
                                      <span className="font-bold tabular-nums text-[#ff6b64]">
                                        {fmtNum(modalActivePoint.outVal)}
                                      </span>
                                    </div>
                                  ) : null}
                                  <div className="mt-1 flex items-center justify-between gap-3 border-t border-white/10 pt-1 text-[11px]">
                                    <span className="font-semibold text-[#9dd4ff]">Total Arus</span>
                                    <span className="font-extrabold tabular-nums text-white">
                                      {fmtNum((showInLine ? modalActivePoint.inVal : 0) + (showOutLine ? modalActivePoint.outVal : 0))}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </>
                          ) : null}

                          {/* Layer Hover & Klik Interaktif per Slot Waktu */}
                          {modalCoords.map((pt, idx) => {
                            const leftPct = (pt.x / chartW) * 100;
                            const slotWidthPct = modalCoords.length > 1 ? 100 / (modalCoords.length - 1) : 100;
                            return (
                              <button
                                key={`${pt.startMs}-${pt.label}-${idx}`}
                                type="button"
                                onMouseEnter={() => setHoveredSlot(idx)}
                                onFocus={() => setHoveredSlot(idx)}
                                onClick={() => setSelectedSlot(idx)}
                                aria-label={`Fokus ${pt.label}`}
                                className="group absolute inset-y-0 z-30 -translate-x-1/2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f7ca17]"
                                style={{
                                  left: `${leftPct}%`,
                                  width: `${Math.max(3, Math.min(18, slotWidthPct))}%`,
                                }}
                              >
                                <span className="mx-auto block h-full w-px bg-transparent transition group-hover:bg-[#38bdf8]/40" />
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Sumbu X Rapi (maksimal 6 label merata, tanpa tumpang tindih) */}
                      <div className="relative mt-1.5 ml-11 h-4">
                        {modalCoords.map((pt, idx) => {
                          if (!modalXTickIndices.has(idx)) return null;
                          const leftPct = (pt.x / chartW) * 100;
                          const alignClass =
                            idx === 0
                              ? 'translate-x-0'
                              : idx === modalCoords.length - 1
                                ? '-translate-x-full'
                                : '-translate-x-1/2';
                          return (
                              <button
                                key={`x-${pt.startMs}-${idx}`}
                                type="button"
                                onMouseEnter={() => setHoveredSlot(idx)}
                                onMouseLeave={() => setHoveredSlot(null)}
                                onClick={() => setSelectedSlot(idx)}
                                className={`absolute top-0 cursor-pointer whitespace-nowrap text-[10.5px] tabular-nums transition ${alignClass} ${
                                  modalActiveIdx === idx ? 'font-bold text-[#ffc61b]' : 'font-medium text-[#b9d7f7] hover:text-white'
                                }`}
                                style={{ left: `${leftPct}%` }}
                              >
                              {pt.label}
                            </button>
                          );
                        })}
                      </div>

                      {/* Legend Toggle Garis di Bawah Grafik (IN Hijau / OUT Merah) */}
                      <div className="mt-1.5 flex flex-wrap items-center gap-4 rounded-[10px] border border-[#1594e6]/25 bg-[#03132c]/70 px-3 py-1">
                        <button
                          type="button"
                          onClick={() => setShowInLine((v) => (v && !showOutLine ? v : !v))}
                          className="flex items-center gap-2 text-[11.5px] font-bold text-[#e8f3ff] transition hover:text-white"
                        >
                          <span
                            className={`flex size-4 items-center justify-center rounded-[4px] border text-[10px] transition ${
                              showInLine
                                ? 'border-[#4ade80] bg-[#16a34a] text-white'
                                : 'border-[#3b66ad] bg-transparent text-transparent'
                            }`}
                          >
                            ✓
                          </span>
                          <img src="/figma-tmc/icon-in.png" alt="" className="size-3.5 shrink-0 rounded-sm object-contain" />
                          <span>{isPeopleMode ? 'Pria' : 'Arus Masuk (IN)'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowOutLine((v) => (v && !showInLine ? v : !v))}
                          className="flex items-center gap-2 text-[11.5px] font-bold text-[#e8f3ff] transition hover:text-white"
                        >
                          <span
                            className={`flex size-4 items-center justify-center rounded-[4px] border text-[10px] transition ${
                              showOutLine
                                ? 'border-[#f87171] bg-[#dc2626] text-white'
                                : 'border-[#3b66ad] bg-transparent text-transparent'
                            }`}
                          >
                            ✓
                          </span>
                          <img src="/figma-tmc/icon-out.png" alt="" className="size-3.5 shrink-0 rounded-sm object-contain" />
                          <span>{isPeopleMode ? 'Wanita' : 'Arus Keluar (OUT)'}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Panel Klasifikasi Kendaraan / Pengunjung Objek Vital */}
                <div className="flex shrink-0 flex-col gap-2 rounded-[14px] border border-[#1594e6]/35 bg-[#04183a]/80 p-2.5 xl:p-3">
                  <div className="flex items-center justify-between gap-2 border-b border-[#1594e6]/25 pb-1.5">
                    <div className="flex items-center gap-2">
                      <img src="/figma-tmc/4f62c979b9cfd2a8.svg" alt="" className="size-[18px] shrink-0" />
                      <h4 className="text-sm font-bold text-[#f4f8ff]">
                        {isPeopleMode ? 'Klasifikasi Pengunjung (Objek Vital)' : 'Klasifikasi Kendaraan'}
                      </h4>
                    </div>
                    {(() => {
                      const top = modalVehicleData.items.slice().sort((a, b) => b.count - a.count)[0];
                      return top && top.count > 0 ? (
                        <span className="rounded-full border border-[#ffc61b]/40 bg-[#ffc61b]/15 px-2.5 py-0.5 text-[10.5px] font-bold text-[#ffd86b]">
                          Dominan: {top.label} ({top.pct}%)
                        </span>
                      ) : null;
                    })()}
                  </div>

                  <div className="flex flex-col items-center gap-3 sm:flex-row">
                    <div className="relative size-[96px] shrink-0 xl:size-[110px]">
                      <svg viewBox="0 0 148 148" className="size-full -rotate-90 drop-shadow-[0_6px_16px_rgba(0,0,0,0.4)]">
                        <circle cx="74" cy="74" r="54" fill="none" stroke="#102b54" strokeWidth="16" />
                        <circle cx="74" cy="74" r="41" fill="none" stroke="#1c4a8a" strokeOpacity="0.6" strokeWidth="1" strokeDasharray="3 3" />
                        {modalDonutSegments.map((seg) => (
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
                      <div className="absolute inset-0 flex flex-col items-center justify-center px-2 text-center leading-tight text-[#f4f8ff]">
                        <span className="max-w-full truncate text-base font-bold tabular-nums xl:text-lg 2xl:text-xl">{fmtCompact(modalVehicleData.total)}</span>
                        <span className="text-[9px] font-medium uppercase tracking-wider text-[#9dd4ff] xl:text-[10px]">
                          {isPeopleMode ? 'Pengunjung' : 'Kendaraan'}
                        </span>
                      </div>
                    </div>

                    <div className="grid w-full flex-1 grid-cols-2 gap-1.5">
                      {modalVehicleData.items.map((row) => (
                        <div
                          key={row.label}
                          className="flex flex-col gap-0.5 rounded-[10px] border border-[#1594e6]/30 bg-[#07214d]/85 px-2.5 py-1.5"
                          style={{ borderLeftWidth: 3, borderLeftColor: row.color }}
                        >
                          <div className="flex items-center justify-between gap-1 text-xs">
                            <div className="flex min-w-0 items-center gap-1.5 font-bold text-[#f4f8ff]">
                              {row.icon ? (
                                <img src={row.icon} alt="" className="size-6 shrink-0 rounded object-contain" />
                              ) : (
                                <span
                                  className="grid size-5 shrink-0 place-items-center rounded text-[11px] font-bold"
                                  style={{ backgroundColor: `${row.color}28`, color: row.color }}
                                >
                                  {row.label === 'Pria' ? '♂' : '♀'}
                                </span>
                              )}
                              <span className="truncate">{row.label}</span>
                            </div>
                            <span
                              className="shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums"
                              style={{ backgroundColor: `${row.color}22`, color: row.color }}
                            >
                              {row.pct}%
                            </span>
                          </div>
                          <div className="text-sm font-bold leading-none tabular-nums text-[#f4f8ff] xl:text-base">{fmtNum(row.count)}</div>
                          <div className="h-1 w-full overflow-hidden rounded-full bg-[#102b54]">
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
                  </>
                )}
              </div>
            </div>
            {/* Alesha Chat Only di Modal Rincian Peta Traffic */}
            <AleshaSatuPetaWidget
              mode="chat-only"
              viewMode="rincian_traffic"
              selectedPoint={
                selectedTrafficPin
                  ? ({
                      id: selectedTrafficPin.id,
                      name: selectedTrafficPin.title,
                      category: 'traffic_cctv',
                      subLabel: selectedTrafficPin.kicker || 'CCTV Traffic',
                      road: selectedTrafficPin.place || selectedTrafficPin.title,
                      area: selectedTrafficPin.place || '',
                      lat: selectedTrafficPin.lat,
                      lng: selectedTrafficPin.lng,
                      status: selectedTrafficPin.status || 'Online',
                      detail: selectedTrafficPin.detail || '',
                      traffic_summary: selectedCctvTraffic?.summary
                        ? {
                            total: Number(selectedCctvTraffic.summary.total || 0),
                            in_total: Number(selectedCctvTraffic.summary.in_total || 0),
                            out_total: Number(selectedCctvTraffic.summary.out_total || 0),
                            motor: Number(selectedCctvTraffic.classification?.motor || 0),
                            mobil: Number(selectedCctvTraffic.classification?.mobil || selectedCctvTraffic.classification?.minibus || 0),
                            truk: Number(selectedCctvTraffic.classification?.truk || selectedCctvTraffic.classification?.truck || 0),
                            bus: Number(selectedCctvTraffic.classification?.bus || 0),
                          }
                        : undefined,
                    } as SatuPetaSelectedPoint)
                  : null
              }
              categoryItems={categoryItems || { obvit: [], ibadah: [], wisata: [], gangguan: [] }}
              cctvPoints={trafficPins.map((p) => ({
                id: p.id,
                name: p.title,
                lat: p.lat,
                lng: p.lng,
                area: p.place,
                status: p.status,
              }))}
              filters={
                aleshaFilters || {
                  provinsi: mapPoldaId || 'Nasional',
                  kab_kota: mapPolresId || 'Semua',
                  time_window: timeWindow,
                  start_date: rangeStart,
                  end_date: rangeEnd,
                }
              }
              dashboardTotals={{
                traffic_total: Number(smSummary?.total || 0),
                traffic_in: Number(smSummary?.in_total || 0),
                traffic_out: Number(smSummary?.out_total || 0),
                motor: Number(smClassification?.motor || 0),
                mobil: Number(smClassification?.mobil || smClassification?.minibus || 0),
                truk: Number(smClassification?.truk || smClassification?.truck || 0),
                bus: Number(smClassification?.bus || 0),
                obvit: categoryItems?.obvit?.length || 0,
                ibadah: categoryItems?.ibadah?.length || 0,
                wisata: categoryItems?.wisata?.length || 0,
                gangguan: categoryItems?.gangguan?.length || 0,
              }}
              user={aleshaUser || {}}
            />
          </div>
        </div>
      ) : null}

      {/* Card 1: Data Traffic (Klasifikasi + Mini Trend IN Hijau / OUT Merah) */}
      <div
        className="flex h-full min-h-[152px] min-w-0 flex-col rounded-xl border border-[#1b4b8a] bg-[#082450] px-2.5 py-1.5 xl:min-h-[164px] 2xl:min-h-[196px] 2xl:px-3.5 2xl:py-2.5"
        data-node-id="2:287"
      >
        <div className="flex items-center justify-between gap-2" data-node-id="2:288">
          <div className="flex min-w-0 items-center gap-1.5 2xl:gap-2">
            <img src="/figma-tmc/4f62c979b9cfd2a8.svg" alt="" className="size-[18px] shrink-0 2xl:size-[22px]" />
            <h3 className="truncate text-[14px] font-bold text-[#f4f8ff] xl:text-[15px] 2xl:text-lg">
              Peta CCTV
            </h3>
            {comparisonBadges?.traffic ? (
              <span
                title={`${comparisonBadges.label || 'vs Periode Sebelumnya'} (Sebelumnya: ${fmtNum(Number(comparisonBadges.traffic.previous || 0))})`}
                className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                  comparisonBadges.traffic.pct === 0
                    ? 'bg-[#64748b]/25 text-[#cbd5e1]'
                    : comparisonBadges.traffic.up
                      ? 'bg-[#10b981]/20 text-[#34d399]'
                      : 'bg-[#ef4444]/20 text-[#f87171]'
                }`}
              >
                {comparisonBadges.traffic.text}
              </span>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => setChartFull(true)}
            title="Buka rincian & grafik Trend Arus Kendaraan"
            className="flex h-[22px] shrink-0 items-center gap-1 rounded-full border border-[#1b4b8a] bg-[#0f3469] px-2 text-[10.5px] font-bold text-[#f4f8ff] transition hover:border-[#2b6cb0] hover:bg-[#14407d] 2xl:h-[26px] 2xl:px-2.5 2xl:text-[11px]"
          >
            <span>Rincian</span>
            <svg viewBox="0 0 16 16" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 3h7v7M13 3 6.5 9.5" />
            </svg>
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-wrap items-center justify-between gap-2 py-0.5 sm:flex-nowrap 2xl:gap-2.5 2xl:py-1" data-node-id="2:293">
          <div className="relative size-[70px] shrink-0 xl:size-[78px] 2xl:size-[90px]" data-node-id="2:294">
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
            <div className="absolute inset-0 flex flex-col items-center justify-center px-2 text-center leading-tight text-[#f4f8ff]">
              <span className="max-w-full truncate text-[13px] font-bold tabular-nums xl:text-[15px] 2xl:text-[17px]">{fmtNum(cctvCategoryData.total)}</span>
              <span className="text-[9px] text-[#cfe4ff] 2xl:text-[10.5px]">Total</span>
            </div>
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-1.5 2xl:gap-2" data-node-id="2:306">
            {cctvCategoryData.items.map((row) => (
              <div key={row.label} className="flex items-center gap-1.5 text-[10.5px] text-[#f4f8ff] xl:text-[11px] 2xl:gap-2 2xl:text-[12.5px]">
                <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: row.color }} aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate">{row.label}</span>
                <span className="shrink-0 font-medium tabular-nums text-[#e6f1ff]">
                  {fmtNum(row.count)} ({row.pct}%)
                </span>
              </div>
            ))}
          </div>
        </div>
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
              role="dialog"
              aria-modal="true"
              aria-labelledby="category-detail-modal-title"
              onClick={() => {
                setFullCardId(null);
                setFullSubFilter('all');
                setFullFilterOpen(false);
                setSelectedCategoryPin(null);
              }}
              className="fixed inset-0 z-[1300] flex items-center justify-center bg-[#010b1c]/80 p-2.5 sm:p-4"
            >
              <div
                onClick={(e) => {
                  e.stopPropagation();
                  if (fullFilterOpen) setFullFilterOpen(false);
                }}
                className="relative flex h-full max-h-[820px] w-full max-w-[1280px] flex-col overflow-hidden rounded-xl border border-[#1b4b8a] bg-[#082450] p-3 shadow-[0_24px_64px_rgba(0,0,0,0.65)] sm:p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1594e6]/30 pb-2.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[#1594e6]/40 bg-[#082c61]">
                      <img src={activeFullCard.icon} alt="" className="size-[24px]" />
                    </div>
                    <div className="min-w-0">
                      <h3 id="category-detail-modal-title" className="truncate text-lg font-bold text-[#f4f8ff] sm:text-xl">
                        Rincian {activeFullCard.title}
                      </h3>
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
                                        {seg.icon ? (
                                          <img src={seg.icon} alt="" className="size-4 shrink-0 object-contain" />
                                        ) : (
                                          <span
                                            className="size-2.5 shrink-0 rounded-full"
                                            style={{ backgroundColor: selected ? '#09182a' : seg.color }}
                                          />
                                        )}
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

                <div className="mt-2.5 grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto lg:grid-cols-[1.45fr_1fr] lg:overflow-hidden">
                  {/* Kiri: Peta & Marker sesuai data */}
                  <div className="relative flex min-h-[260px] flex-col overflow-hidden rounded-[14px] border border-[#1594e6]/40 bg-[#041531] lg:min-h-0">
                    <CommandOsmMap
                      ref={modalMapRef}
                      poldaId={mapPoldaId}
                      polresId={mapPolresId}
                      riskByProvince={riskByProvince || emptyRiskMap}
                      pins={modalCategoryPins}
                      layers={CATEGORY_MODAL_LAYERS}
                      showBoundaryFill={true}
                      basemap={mapBasemap}
                      onSelectPin={(pin) => setSelectedCategoryPin(pin)}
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
                  <div className="flex min-h-[260px] flex-col gap-2.5 rounded-[14px] border border-[#1594e6]/35 bg-[#04183a]/80 p-2.5 lg:h-full lg:min-h-0 lg:overflow-hidden xl:p-3.5">
                    <div className="flex shrink-0 flex-col items-center gap-3 sm:flex-row">
                      <div className="relative size-[104px] shrink-0 xl:size-[124px] 2xl:size-[140px]">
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
                        <div className="absolute inset-0 flex flex-col items-center justify-center px-2 text-center leading-tight text-[#f4f8ff]">
                          <span
                            className={`max-w-full truncate font-bold tabular-nums ${
                              fmtNum(activeFullCard.total).length >= 6
                                ? 'text-sm xl:text-base 2xl:text-lg'
                                : 'text-lg xl:text-xl 2xl:text-2xl'
                            }`}
                          >
                            {fmtNum(activeFullCard.total)}
                          </span>
                          <span className="text-[9.5px] font-medium uppercase tracking-wider text-[#9dd4ff] xl:text-[10.5px]">Total Titik</span>
                        </div>
                      </div>

                      <div className={`grid w-full flex-1 gap-1.5 ${segs.length >= 4 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                        {segs.map((seg) => (
                          <button
                            key={seg.id}
                            type="button"
                            onClick={() => setFullSubFilter((cur) => (cur === seg.id ? 'all' : seg.id))}
                            className={`flex flex-col gap-1 rounded-[10px] border px-2.5 py-1.5 text-left transition ${
                              fullSubFilter === seg.id
                                ? 'border-[#ffc61b] bg-[#0b336b]'
                                : 'border-[#1594e6]/30 bg-[#07214d]/85 hover:border-[#38bdf8]'
                            }`}
                            style={{ borderLeftWidth: 4, borderLeftColor: seg.color }}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="flex min-w-0 items-center gap-1.5">
                                {seg.icon ? (
                                  <img src={seg.icon} alt="" className="size-4 shrink-0 object-contain" />
                                ) : null}
                                <span className="truncate text-xs font-bold text-[#f4f8ff]">{seg.label}</span>
                              </span>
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
                {/* Alesha Chat Only di Modal Rincian Kategori (Obvit / Ibadah / Wisata / Gangguan) */}
                <AleshaSatuPetaWidget
                  mode="chat-only"
                  viewMode={`rincian_${activeFullCard.id}` as 'rincian_obvit' | 'rincian_ibadah' | 'rincian_wisata' | 'rincian_gangguan'}
                  selectedPoint={
                    selectedCategoryPin
                      ? ({
                          id: selectedCategoryPin.id,
                          name: selectedCategoryPin.title,
                          category: activeFullCard.id,
                          subLabel: selectedCategoryPin.kicker || activeFullCard.title,
                          road: selectedCategoryPin.place || selectedCategoryPin.title,
                          area: selectedCategoryPin.place || '',
                          lat: selectedCategoryPin.lat,
                          lng: selectedCategoryPin.lng,
                          status: selectedCategoryPin.status || 'Aktif',
                          detail: selectedCategoryPin.detail || '',
                          metaLines: selectedCategoryPin.metaLines,
                        } as SatuPetaSelectedPoint)
                      : null
                  }
                  categoryItems={categoryItems || { obvit: [], ibadah: [], wisata: [], gangguan: [] }}
                  cctvPoints={trafficPins.map((p) => ({
                    id: p.id,
                    name: p.title,
                    lat: p.lat,
                    lng: p.lng,
                    area: p.place,
                    status: p.status,
                  }))}
                  filters={
                    aleshaFilters || {
                      provinsi: mapPoldaId || 'Nasional',
                      kab_kota: mapPolresId || 'Semua',
                      time_window: timeWindow,
                      start_date: rangeStart,
                      end_date: rangeEnd,
                    }
                  }
                  dashboardTotals={{
                    traffic_total: Number(smSummary?.total || 0),
                    traffic_in: Number(smSummary?.in_total || 0),
                    traffic_out: Number(smSummary?.out_total || 0),
                    obvit: categoryItems?.obvit?.length || 0,
                    ibadah: categoryItems?.ibadah?.length || 0,
                    wisata: categoryItems?.wisata?.length || 0,
                    gangguan: categoryItems?.gangguan?.length || 0,
                  }}
                  user={aleshaUser || {}}
                />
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
            className="flex h-full min-h-[152px] min-w-0 flex-col rounded-xl border border-[#1b4b8a] bg-[#082450] px-2.5 py-1.5 xl:min-h-[164px] 2xl:min-h-[196px] 2xl:px-3.5 2xl:py-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5 2xl:gap-2">
                <img src={card.icon} alt="" className="size-[18px] shrink-0 2xl:size-[22px]" />
                <h3 className="truncate text-[14px] font-bold text-[#f4f8ff] xl:text-[15px] 2xl:text-lg">{card.title}</h3>
                {(() => {
                  const badge = comparisonBadges?.[card.id];
                  if (!badge) return null;
                  const isGangguan = card.id === 'gangguan';
                  const positiveTone = isGangguan ? !badge.up : badge.up;
                  return (
                    <span
                      title={`${comparisonBadges?.label || 'vs Periode Sebelumnya'} (Sebelumnya: ${fmtNum(Number(badge.previous || 0))})`}
                      className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                        badge.pct === 0
                          ? 'bg-[#64748b]/25 text-[#cbd5e1]'
                          : positiveTone
                            ? 'bg-[#10b981]/20 text-[#34d399]'
                            : 'bg-[#ef4444]/20 text-[#f87171]'
                      }`}
                    >
                      {badge.text}
                    </span>
                  );
                })()}
              </div>
              <button
                type="button"
                onClick={() => {
                  setFullSubFilter('all');
                  setFullFilterOpen(false);
                  setFullCardId(card.id);
                }}
                title={`Lihat rincian ${card.title}`}
                className="flex h-[22px] shrink-0 items-center gap-1 rounded-full border border-[#1b4b8a] bg-[#0f3469] px-2 text-[10.5px] font-bold text-[#f4f8ff] transition hover:border-[#2b6cb0] hover:bg-[#14407d] 2xl:h-[26px] 2xl:px-2.5 2xl:text-[11px]"
              >
                <span>Rincian</span>
                <svg viewBox="0 0 16 16" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6 3h7v7M13 3 6.5 9.5" />
                </svg>
              </button>
            </div>

            <div className="flex min-h-0 flex-1 flex-wrap items-center justify-between gap-2 py-0.5 sm:flex-nowrap 2xl:gap-2.5 2xl:py-1">
              <div className="relative size-[70px] shrink-0 xl:size-[76px] 2xl:size-[84px]">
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
                <div className="absolute inset-0 flex flex-col items-center justify-center px-2 text-center leading-tight text-[#f4f8ff]">
                  <span
                    className={`max-w-full truncate font-bold tabular-nums ${
                      fmtNum(card.total).length >= 6
                        ? 'text-[10.5px] xl:text-[11.5px] 2xl:text-[13px]'
                        : fmtNum(card.total).length >= 4
                          ? 'text-[12px] xl:text-[13.5px] 2xl:text-[15px]'
                          : 'text-[14px] xl:text-[16px] 2xl:text-[18px]'
                    }`}
                  >
                    {fmtNum(card.total)}
                  </span>
                  <span className="text-[10px] text-[#cfe4ff] 2xl:text-[10.5px]">Total</span>
                </div>
              </div>

              <div className="flex min-w-0 flex-1 flex-col gap-0.5 2xl:gap-1">
                {[...segs]
                  .sort((a, b) => b.count - a.count)
                  .slice(0, 4)
                  .map((seg) => (
                    <div key={seg.id} className="flex items-center gap-1.5 text-[10.5px] text-[#f4f8ff] xl:text-[11px] 2xl:text-[12px]">
                      {seg.icon ? (
                        <img src={seg.icon} alt="" className="size-3.5 shrink-0 object-contain 2xl:size-4" />
                      ) : null}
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
