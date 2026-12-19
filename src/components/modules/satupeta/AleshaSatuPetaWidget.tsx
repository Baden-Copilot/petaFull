import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { AnalyticsCategoryId, CategoryLocationItem } from '../../../utils/poiCategory';

export type SatuPetaSelectedPoint = {
  id: string;
  name: string;
  category: string;
  subLabel?: string;
  road?: string;
  area?: string;
  lat: number | null;
  lng: number | null;
  status?: string;
  detail?: string;
  metaLines?: Array<{ label: string; value: string }>;
  traffic_summary?: {
    total: number;
    in_total: number;
    out_total: number;
    motor: number;
    mobil: number;
    truk: number;
    bus: number;
  };
};

export type SatuPetaCctvLite = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  area?: string;
  status?: string;
  total?: number;
};

export interface AleshaSatuPetaWidgetProps {
  mode: 'dual' | 'chat-only';
  viewMode:
    | 'main_map'
    | 'rincian_traffic'
    | 'rincian_obvit'
    | 'rincian_ibadah'
    | 'rincian_wisata'
    | 'rincian_gangguan';
  selectedPoint?: SatuPetaSelectedPoint | null;
  categoryItems: Record<AnalyticsCategoryId, CategoryLocationItem[]>;
  cctvPoints?: SatuPetaCctvLite[];
  filters: {
    provinsi: string;
    kab_kota: string;
    time_window: string;
    start_date: string;
    end_date: string;
  };
  dashboardTotals: {
    traffic_total: number;
    traffic_in: number;
    traffic_out: number;
    motor?: number;
    mobil?: number;
    truk?: number;
    bus?: number;
    obvit: number;
    ibadah: number;
    wisata: number;
    gangguan: number;
  };
  user: {
    id?: string | number;
    name?: string;
    role?: string;
    level?: string;
    polda?: string;
    polres?: string;
  };
}

type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  time: string;
  latencyMs?: number;
};

const ALESHA_API_BASE = String(
  (import.meta.env.VITE_ALESHA_API_URL as string | undefined) || 'https://alesha-be.djalu.co.id',
).replace(/\/+$/, '');

const ALESHA_KIOSK_URL = String(
  (import.meta.env.VITE_ALESHA_KIOSK_URL as string | undefined) || 'https://alesha.djalu.co.id/kiosk-public',
).replace(/\/+$/, '');

const CHART_COLORS = ['#38bdf8', '#f59e0b', '#10b981', '#f43f5e', '#a78bfa', '#14b8a6', '#fb923c'];

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function extractRoadTokens(text: string): string[] {
  const cleaned = text
    .toLowerCase()
    .replace(/\b(ctv\d+|smct|sp\d*|sp|jl|jalan|simpang|exit|tol|polda|polres|kota|kabupaten|kab|kecamatan|batas|dalam)\b/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim();
  return cleaned
    .split(/\s+/)
    .filter((w) => w.length >= 4);
}

type NearbySummaryItem = {
  name: string;
  subLabel: string;
  area: string;
  status: string;
  detail?: string;
  distance_km: number | null;
};

function computeNearbyLayers(
  selected: SatuPetaSelectedPoint | null | undefined,
  categoryItems: Record<AnalyticsCategoryId, CategoryLocationItem[]>,
  cctvPoints: SatuPetaCctvLite[],
): Record<'gangguan' | 'obvit' | 'ibadah' | 'wisata' | 'cctv', NearbySummaryItem[]> {
  const empty = { gangguan: [], obvit: [], ibadah: [], wisata: [], cctv: [] };
  if (!selected) return empty;
  const hasCoord =
    selected.lat != null &&
    selected.lng != null &&
    Number.isFinite(selected.lat) &&
    Number.isFinite(selected.lng);
  const tokens = extractRoadTokens(`${selected.name || ''} ${selected.road || ''}`);
  const radiusKm = 3.5;

  const pickFrom = (list: CategoryLocationItem[]): NearbySummaryItem[] => {
    const scored: Array<NearbySummaryItem & { sortScore: number }> = [];
    for (const item of list) {
      if (item.name.trim().toLowerCase() === (selected.name || '').trim().toLowerCase()) continue;
      let dist: number | null = null;
      if (hasCoord && item.lat != null && item.lng != null && Number.isFinite(item.lat) && Number.isFinite(item.lng)) {
        dist = Math.round(haversineKm(selected.lat as number, selected.lng as number, item.lat, item.lng) * 100) / 100;
      }
      const hay = `${item.name} ${item.area} ${item.detail || ''}`.toLowerCase();
      const tokenHit = tokens.some((t) => hay.includes(t));
      if ((dist !== null && dist <= radiusKm) || tokenHit) {
        scored.push({
          name: item.name,
          subLabel: item.subLabel,
          area: item.area,
          status: item.status,
          detail: item.detail ? item.detail.slice(0, 120) : undefined,
          distance_km: dist,
          sortScore: dist !== null ? dist : 99,
        });
      }
    }
    scored.sort((a, b) => a.sortScore - b.sortScore);
    return scored.slice(0, 6).map(({ sortScore: _s, ...rest }) => rest);
  };

  const cctvNearby: NearbySummaryItem[] = [];
  if (hasCoord) {
    const scoredCctv: Array<NearbySummaryItem & { sortScore: number }> = [];
    for (const c of cctvPoints) {
      if (c.name.trim().toLowerCase() === (selected.name || '').trim().toLowerCase()) continue;
      if (!Number.isFinite(c.lat) || !Number.isFinite(c.lng)) continue;
      const dist = Math.round(haversineKm(selected.lat as number, selected.lng as number, c.lat, c.lng) * 100) / 100;
      if (dist <= radiusKm) {
        scoredCctv.push({
          name: c.name,
          subLabel: c.total != null ? `${c.total.toLocaleString('id-ID')} kendaraan` : 'CCTV Live',
          area: c.area || '',
          status: c.status || 'Online',
          distance_km: dist,
          sortScore: dist,
        });
      }
    }
    scoredCctv.sort((a, b) => a.sortScore - b.sortScore);
    cctvNearby.push(...scoredCctv.slice(0, 5).map(({ sortScore: _s, ...rest }) => rest));
  }

  return {
    gangguan: pickFrom(categoryItems.gangguan || []),
    obvit: pickFrom(categoryItems.obvit || []),
    ibadah: pickFrom(categoryItems.ibadah || []),
    wisata: pickFrom(categoryItems.wisata || []),
    cctv: cctvNearby,
  };
}

function nowHm(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

type InlineChartSpec = {
  title: string;
  kind: 'bar' | 'pie';
  data: Array<{ name: string; value: number; color: string }>;
};

function parseReplySegments(rawText: string): Array<{ type: 'text'; text: string } | { type: 'chart'; spec: InlineChartSpec }> {
  const segments: Array<{ type: 'text'; text: string } | { type: 'chart'; spec: InlineChartSpec }> = [];
  const regex = /```chart(?::([a-zA-Z0-9_-]+))?\s*([\s\S]*?)```/gi;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(rawText)) !== null) {
    if (match.index > lastIdx) {
      const before = rawText.slice(lastIdx, match.index).trim();
      if (before) segments.push({ type: 'text', text: before });
    }
    const kindRaw = (match[1] || 'bar').toLowerCase();
    const body = (match[2] || '').trim();
    try {
      const parsed = JSON.parse(body) as {
        title?: string;
        type?: string;
        data?: Array<{ name?: string; label?: string; value?: number; color?: string }>;
      };
      const rows = (parsed.data || [])
        .map((r, idx) => ({
          name: String(r.name || r.label || `Item ${idx + 1}`),
          value: Number(r.value || 0),
          color: r.color || CHART_COLORS[idx % CHART_COLORS.length],
        }))
        .filter((r) => Number.isFinite(r.value));
      if (rows.length > 0) {
        segments.push({
          type: 'chart',
          spec: {
            title: String(parsed.title || 'Ringkasan Grafik'),
            kind: kindRaw.includes('pie') || kindRaw.includes('donut') ? 'pie' : 'bar',
            data: rows.slice(0, 8),
          },
        });
      }
    } catch {
      // Abaikan blok JSON chart yang tidak valid
    }
    lastIdx = regex.lastIndex;
  }
  const rest = rawText.slice(lastIdx).trim();
  if (rest) segments.push({ type: 'text', text: rest });
  return segments.length > 0 ? segments : [{ type: 'text', text: rawText }];
}

function MiniInlineChart({ spec }: { spec: InlineChartSpec }) {
  const total = spec.data.reduce((s, d) => s + Math.max(0, d.value), 0) || 1;
  const maxVal = Math.max(...spec.data.map((d) => Math.max(0, d.value)), 1);
  return (
    <div className="my-2 rounded-xl border border-[#2a4b7c] bg-[#07152a]/90 p-2.5">
      <div className="mb-2 text-[11px] font-bold text-[#9dd4ff]">{spec.title}</div>
      <div className="space-y-1.5">
        {spec.data.map((row, idx) => {
          const pct = Math.round((Math.max(0, row.value) / total) * 100);
          const barW = Math.max(4, Math.round((Math.max(0, row.value) / maxVal) * 100));
          return (
            <div key={`${row.name}-${idx}`} className="space-y-0.5">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="truncate text-[#dcebff]">{row.name}</span>
                <span className="shrink-0 font-semibold text-white">
                  {row.value.toLocaleString('id-ID')} <span className="text-[#8ab4e8]">({pct}%)</span>
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#13294b]">
                <div className="h-full rounded-full" style={{ width: `${barW}%`, backgroundColor: row.color }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function renderFormattedLine(line: string, key: string) {
  const parts = line.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g);
  return (
    <span key={key}>
      {parts.map((part, idx) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return (
            <strong key={idx} className="font-semibold text-white">
              {part.slice(2, -2)}
            </strong>
          );
        }
        const linkM = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
        if (linkM) {
          const href = linkM[2].startsWith('/static/') ? `${ALESHA_API_BASE}${linkM[2]}` : linkM[2];
          return (
            <a
              key={idx}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#38bdf8] underline hover:text-[#7dd3fc]"
            >
              {linkM[1]}
            </a>
          );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </span>
  );
}

function normalizeInlinePoints(raw: string): string {
  // Pecah poin bernomor/bullet yang tertumpuk dalam 1 baris (kecuali di dalam baris tabel pipe)
  return raw
    .split('\n')
    .map((line) => {
      const t = line.trim();
      if (!t || t.includes('|')) return line;
      return t
        .replace(/([.:;!?\)])\s+(\d{1,2}\.\s+)/g, '$1\n$2')
        .replace(/\s+(?=(?:\d{1,2}\.\s+\*\*))/g, '\n')
        .replace(/([.:;!?\)])\s+(-\s+\*\*)/g, '$1\n$2');
    })
    .join('\n');
}

function FormattedTextBlock({
  text,
  onActionClick,
}: {
  text: string;
  onActionClick?: (prompt: string) => void;
}) {
  const rawLines = normalizeInlinePoints(text).split('\n');
  const blocks: React.ReactNode[] = [];
  const actions: Array<{ label: string; prompt: string }> = [];
  let i = 0;

  while (i < rawLines.length) {
    const trimmed = rawLines[i].trim();
    if (!trimmed) {
      i += 1;
      continue;
    }

    // Parse [action:Label|Prompt] buttons
    const actM = /^\[action:([^|\]]+)\|([^\]]+)\]$/i.exec(trimmed);
    if (actM) {
      actions.push({ label: actM[1].trim(), prompt: actM[2].trim() });
      i += 1;
      continue;
    }

    // Parse Markdown Pipe Table
    if (
      trimmed.includes('|') &&
      i + 1 < rawLines.length &&
      /^\s*\|?[\s:\-|]+\|?\s*$/.test(rawLines[i + 1])
    ) {
      const headers = trimmed
        .replace(/^\|/, '')
        .replace(/\|$/, '')
        .split('|')
        .map((c) => c.trim());
      i += 2;
      const bodyRows: string[][] = [];
      while (i < rawLines.length && rawLines[i].includes('|') && rawLines[i].trim()) {
        bodyRows.push(
          rawLines[i]
            .trim()
            .replace(/^\|/, '')
            .replace(/\|$/, '')
            .split('|')
            .map((c) => c.trim()),
        );
        i += 1;
      }
      blocks.push(
        <div key={`tbl-${i}`} className="my-1.5 overflow-x-auto rounded-lg border border-[#234576] bg-[#07152a]/85">
          <table className="w-full border-collapse text-left text-[11px]">
            <thead>
              <tr className="border-b border-[#234576] bg-[#0c2345] text-[#9dd4ff]">
                {headers.map((h, hi) => (
                  <th key={hi} className="px-2 py-1.5 font-bold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bodyRows.map((row, ri) => (
                <tr key={ri} className="border-b border-[#173259]/70 last:border-b-0">
                  {row.map((cell, ci) => (
                    <td key={ci} className="px-2 py-1 text-[#e2eeff]">
                      {renderFormattedLine(cell, `c-${ri}-${ci}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    if (/^[-*•]\s+/.test(trimmed)) {
      blocks.push(
        <div key={`b-${i}`} className="flex items-start gap-1.5 pl-0.5">
          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#38bdf8]" />
          <span>{renderFormattedLine(trimmed.replace(/^[-*•]\s+/, ''), `b-${i}`)}</span>
        </div>,
      );
      i += 1;
      continue;
    }
    if (/^\d+\.\s+/.test(trimmed)) {
      const m = /^(\d+\.)\s+(.*)$/.exec(trimmed);
      blocks.push(
        <div key={`n-${i}`} className="flex items-start gap-1.5 pl-0.5">
          <span className="shrink-0 font-bold text-[#fbbf24]">{m?.[1]}</span>
          <span>{renderFormattedLine(m?.[2] || trimmed, `n-${i}`)}</span>
        </div>,
      );
      i += 1;
      continue;
    }
    if (/^#{1,3}\s+/.test(trimmed)) {
      blocks.push(
        <div key={`h-${i}`} className="pt-1 text-[12px] font-bold text-[#7dd3fc]">
          {trimmed.replace(/^#{1,3}\s+/, '')}
        </div>,
      );
      i += 1;
      continue;
    }
    blocks.push(<p key={`p-${i}`}>{renderFormattedLine(trimmed, `p-${i}`)}</p>);
    i += 1;
  }

  return (
    <div className="space-y-1 text-[12px] leading-relaxed text-[#e2eeff]">
      {blocks}
      {actions.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1.5">
          {actions.map((act, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => onActionClick?.(act.prompt)}
              className="rounded-full border border-[#2d62a8] bg-[#0e2a54] px-2.5 py-1 text-[10px] font-semibold text-[#9dd4ff] transition hover:border-[#38bdf8] hover:bg-[#143a73] hover:text-white"
            >
              {act.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export const AleshaSatuPetaWidget: React.FC<AleshaSatuPetaWidgetProps> = ({
  mode,
  viewMode,
  selectedPoint,
  categoryItems,
  cctvPoints = [],
  filters,
  dashboardTotals,
  user,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [kioskOpen, setKioskOpen] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [sessionId, setSessionId] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text:
        'Halo! Saya **Alesha Satu Peta**. Pilih titik di peta atau tanyakan langsung kondisi lalu lintas, titik gangguan/laka, dan lokasi terdekat — saya jawab singkat & to the point.',
      time: nowHm(),
    },
  ]);

  const scrollRef = useRef<HTMLDivElement>(null);

  const nearby = useMemo(
    () => computeNearbyLayers(selectedPoint, categoryItems, cctvPoints),
    [selectedPoint, categoryItems, cctvPoints],
  );

  const nearbySummaryText = useMemo(() => {
    if (!selectedPoint) return '';
    const parts: string[] = [];
    if (nearby.gangguan.length > 0) parts.push(`${nearby.gangguan.length} gangguan`);
    if (nearby.obvit.length > 0) parts.push(`${nearby.obvit.length} obvit`);
    if (nearby.wisata.length > 0) parts.push(`${nearby.wisata.length} wisata`);
    if (nearby.ibadah.length > 0) parts.push(`${nearby.ibadah.length} ibadah`);
    return parts.length > 0 ? parts.join(' · ') + ' sekitar' : 'Belum ada titik layer lain dalam radius 3,5 km';
  }, [selectedPoint, nearby]);

  const quickPrompts = useMemo(() => {
    if (selectedPoint && viewMode === 'rincian_traffic') {
      return [
        'Ada kejadian laka atau gangguan di ruas jalan ini?',
        'Hubungan kepadatan CCTV ini dengan titik rawan sekitar?',
        'Objek vital & wisata terdekat dari titik ini?',
      ];
    }
    if (selectedPoint) {
      return [
        'Analisa titik ini & risiko gangguan di sekitarnya',
        'Ada CCTV traffic terdekat dari lokasi ini?',
        'Saran cepat pengamanan untuk titik ini',
      ];
    }
    return [
      'Ringkasan cepat kondisi wilayah aktif saat ini',
      'Titik gangguan prioritas di wilayah ini?',
      'Hubungan traffic & titik rawan wilayah ini',
    ];
  }, [selectedPoint, viewMode]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, busy, chatOpen]);

  useEffect(() => {
    if (!kioskOpen && !chatOpen && !menuOpen) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        if (kioskOpen) setKioskOpen(false);
        else if (chatOpen) setChatOpen(false);
        else if (menuOpen) setMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [kioskOpen, chatOpen, menuOpen]);

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || busy) return;
    setInput('');
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text,
      time: nowHm(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setBusy(true);
    try {
      const res = await fetch(`${ALESHA_API_BASE}/api/chat/satupeta`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          session_id: sessionId || undefined,
          context_app: 'satupeta',
          user_category: 'satupeta',
          user_role: user.role || 'Operator',
          user_fullname: user.name || 'Petugas Satu Peta',
          login_user_id: user.id ? String(user.id) : '',
          organization_level: user.level || 'Nasional',
          user_polda: user.polda || '',
          user_polres: user.polres || '',
          map_context: {
            view_mode: viewMode,
            filters,
            dashboard_totals: dashboardTotals,
            selected_point: selectedPoint || null,
            nearby,
          },
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        reply?: string;
        session_id?: string;
        message?: string;
        source?: { latency_ms?: number };
      };
      if (data.session_id) setSessionId(data.session_id);
      const replyText =
        data.reply || data.message || 'Maaf, Alesha belum bisa merespons saat ini. Coba ulangi sebentar lagi.';
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: replyText,
          time: nowHm(),
          latencyMs: data.source?.latency_ms,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: 'Koneksi ke layanan Alesha terganggu. Silakan coba lagi.',
          time: nowHm(),
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const kioskIframeSrc = useMemo(() => {
    const qs = new URLSearchParams();
    qs.set('category', 'satupeta');
    qs.set('app', 'satupeta');
    if (user.name) qs.set('name', user.name);
    if (user.role) qs.set('role', user.role);
    if (user.polda) qs.set('polda', user.polda);
    if (user.polres) qs.set('polres', user.polres);
    return `${ALESHA_KIOSK_URL}?${qs.toString()}`;
  }, [user]);

  const positionClass =
    mode === 'dual'
      ? 'fixed bottom-5 right-5 z-[1100] flex flex-col items-end'
      : 'absolute bottom-4 right-4 z-[1350] flex flex-col items-end';

  return (
    <>
      {/* Floating Launcher & Dual Menu */}
      <div className={positionClass} onClick={(e) => e.stopPropagation()}>
        {mode === 'dual' && menuOpen && !chatOpen && (
          <div className="mb-2.5 w-56 overflow-hidden rounded-2xl border border-[#2f5b99] bg-[#07152a]/95 p-2 shadow-[0_14px_40px_rgba(0,0,0,0.65)] backdrop-blur-md">
            <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#7dd3fc]">
              Pilih Mode Alesha Satu Peta
            </div>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setChatOpen(true);
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-white transition hover:bg-[#12305c]"
            >
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-[#0ea5e9]/20 text-[#38bdf8]">💬</span>
              <div>
                <div>Mode Chat</div>
                <div className="text-[10px] font-normal text-[#8ab4e8]">Analisa cepat &amp; to the point</div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setKioskOpen(true);
              }}
              className="mt-1 flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-white transition hover:bg-[#12305c]"
            >
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-[#f59e0b]/20 text-[#fbbf24]">🎙️</span>
              <div>
                <div>Mode Kiosk</div>
                <div className="text-[10px] font-normal text-[#8ab4e8]">Avatar interaktif suara</div>
              </div>
            </button>
          </div>
        )}

        {!chatOpen && (
          <button
            type="button"
            onClick={() => {
              if (mode === 'chat-only') {
                setChatOpen(true);
              } else {
                setMenuOpen((v) => !v);
              }
            }}
            className="group flex items-center gap-2.5 rounded-full border border-[#38bdf8]/70 bg-gradient-to-r from-[#0b2956] via-[#0e4280] to-[#0284c7] px-4 py-2.5 text-xs font-bold text-white shadow-[0_8px_28px_rgba(2,132,199,0.45)] transition hover:scale-[1.03] hover:border-[#7dd3fc]"
            title="Tanya Alesha AI Satu Peta"
          >
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#34d399] opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#10b981]" />
            </span>
            <span>{mode === 'chat-only' ? 'Tanya Alesha' : 'Alesha AI'}</span>
          </button>
        )}
      </div>

      {/* Chat Drawer */}
      {chatOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          className={`${
            mode === 'dual' ? 'fixed bottom-5 right-5 z-[1150]' : 'absolute bottom-4 right-4 z-[1400]'
          } flex h-[500px] max-h-[78vh] w-[370px] max-w-[92vw] flex-col overflow-hidden rounded-2xl border border-[#2f5b99] bg-[#07152a]/96 shadow-[0_18px_50px_rgba(0,0,0,0.75)] backdrop-blur-md`}
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 border-b border-[#1d3c6a] bg-gradient-to-r from-[#091c3a] to-[#0f3460] px-3.5 py-2.5">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#10b981]" />
                <span className="text-xs font-bold text-white">Alesha — Analis Satu Peta</span>
              </div>
              <div className="truncate text-[10px] text-[#8ab4e8]">
                {selectedPoint ? `📍 ${selectedPoint.name}` : `Cakupan: ${filters.provinsi || 'Nasional'}`}
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setSessionId('');
                  setMessages([
                    {
                      id: `w-${Date.now()}`,
                      role: 'assistant',
                      text: selectedPoint
                        ? `Sesi baru dimulai. Fokus aktif: **${selectedPoint.name}**. Tanyakan keterhubungan data di titik ini.`
                        : 'Sesi baru dimulai. Silakan tanyakan kondisi lalu lintas, gangguan, atau titik lokasi di peta.',
                      time: nowHm(),
                    },
                  ]);
                }}
                className="rounded-lg border border-[#264b7e] bg-[#0d2446] px-2 py-1 text-[10px] font-semibold text-[#9dd4ff] hover:bg-[#153566]"
                title="Reset percakapan"
              >
                Baru
              </button>
              <button
                type="button"
                onClick={() => setChatOpen(false)}
                className="rounded-lg border border-[#264b7e] bg-[#0d2446] px-2 py-1 text-[11px] font-bold text-[#cde3ff] hover:bg-[#1e3a68]"
                title="Tutup chat"
              >
                ✕
              </button>
            </div>
          </div>

          {/* Active Point Spatial Pill */}
          {selectedPoint && (
            <div className="border-b border-[#1a355d] bg-[#0b1f3d] px-3.5 py-1.5 text-[10px] text-[#9dd4ff]">
              <span className="font-semibold text-[#38bdf8]">Fokus Titik:</span>{' '}
              <span className="text-white">{selectedPoint.name}</span>
              <span className="mx-1.5 text-[#4970a6]">•</span>
              <span>{nearbySummaryText}</span>
            </div>
          )}

          {/* Messages */}
          <div ref={scrollRef} className="flex-1 space-y-2.5 overflow-y-auto px-3.5 py-3">
            {messages.map((m) => (
              <div key={m.id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                <div
                  className={`max-w-[90%] rounded-2xl px-3 py-2 ${
                    m.role === 'user'
                      ? 'rounded-br-sm bg-gradient-to-r from-[#0284c7] to-[#2563eb] text-[12px] text-white'
                      : 'rounded-bl-sm border border-[#1f3d6c] bg-[#0c1f3d] text-[#e2eeff]'
                  }`}
                >
                  {m.role === 'user' ? (
                    <p className="leading-relaxed">{m.text}</p>
                  ) : (
                    parseReplySegments(m.text).map((seg, idx) =>
                      seg.type === 'chart' ? (
                        <MiniInlineChart key={idx} spec={seg.spec} />
                      ) : (
                        <FormattedTextBlock key={idx} text={seg.text} onActionClick={(p) => void sendMessage(p)} />
                      ),
                    )
                  )}
                </div>
                <span className="mt-0.5 px-1 text-[9px] text-[#6d92c2]">
                  {m.time}
                  {m.latencyMs ? ` · ${(m.latencyMs / 1000).toFixed(1)}d` : ''}
                </span>
              </div>
            ))}
            {busy && (
              <div className="flex items-center gap-2 rounded-xl border border-[#1f3d6c] bg-[#0c1f3d] px-3 py-2 text-[11px] text-[#8ab4e8]">
                <span className="h-2 w-2 animate-pulse rounded-full bg-[#38bdf8]" />
                <span>Alesha sedang menganalisa titik &amp; keterhubungan data...</span>
              </div>
            )}
          </div>

          {/* Quick Prompts */}
          <div className="flex gap-1.5 overflow-x-auto border-t border-[#163056] bg-[#081933] px-3 py-1.5">
            {quickPrompts.map((q) => (
              <button
                key={q}
                type="button"
                disabled={busy}
                onClick={() => void sendMessage(q)}
                className="shrink-0 rounded-full border border-[#274e85] bg-[#0d2446] px-2.5 py-1 text-[10px] font-medium text-[#b5d6ff] transition hover:border-[#38bdf8] hover:text-white disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="flex items-center gap-2 border-t border-[#1d3c6a] bg-[#091a34] p-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={selectedPoint ? `Tanya tentang ${selectedPoint.name}...` : 'Tanya kondisi peta / laka / gangguan...'}
              disabled={busy}
              className="flex-1 rounded-xl border border-[#284c82] bg-[#061224] px-3 py-2 text-xs text-white placeholder-[#668ab8] focus:border-[#38bdf8] focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              className="rounded-xl bg-gradient-to-r from-[#0284c7] to-[#2563eb] px-3.5 py-2 text-xs font-bold text-white transition hover:brightness-110 disabled:opacity-40"
            >
              Kirim
            </button>
          </form>
        </div>
      )}

      {/* Kiosk Modal (Main Map Dual Mode Only) */}
      {mode === 'dual' && kioskOpen && (
        <div
          onClick={() => setKioskOpen(false)}
          className="fixed inset-0 z-[2000] flex items-center justify-center bg-[#020814]/88 p-3 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative flex h-[90vh] w-[94vw] max-w-[1280px] flex-col overflow-hidden rounded-2xl border border-[#2c548e] bg-[#061225] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#1d3c6a] bg-[#091c3a] px-4 py-2.5">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <span className="h-2.5 w-2.5 rounded-full bg-[#fbbf24]" />
                <span>Alesha Kiosk — Satu Peta Korlantas POLRI</span>
              </div>
              <button
                type="button"
                onClick={() => setKioskOpen(false)}
                className="rounded-lg border border-[#2f5b99] bg-[#102950] px-3 py-1 text-xs font-bold text-white hover:bg-[#193b70]"
              >
                ✕ Tutup
              </button>
            </div>
            <iframe
              src={kioskIframeSrc}
              title="Alesha Kiosk Satu Peta"
              allow="microphone; autoplay; clipboard-write"
              className="h-full w-full border-0 bg-[#061225]"
            />
          </div>
        </div>
      )}
    </>
  );
};
