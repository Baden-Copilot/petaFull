import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getGeoLevel, hasPermission } from '../../../access/roleAccess';
import { api, subscribeApiError } from '../../../api/client';
import { useApp } from '../../../context/AppContext';
import { INDONESIA_PROVINCES, INDONESIA_REGENCIES } from '../../../data/indonesiaRegion';
import { bpsDaerahFor, bpsWilayahFor } from '../../../data/regionMaster';
import {
  INDONESIA_WEATHER_POINTS,
  WEATHER_LEGEND,
  WEATHER_OFFSETS,
  bmkgWeatherMeta,
  buildWeatherPopupHtml,
  fetchBatchWeatherForecast,
  getSlotForOffset,
  type WeatherPointForecast,
  type WeatherPointInput,
} from '../../../data/weatherForecast';
import type { CctvItem } from '../../../types';
import { placeRecordGps } from '../../../utils/gps';
import { GANGGUAN_LAYERS, cctvMapLayer, gangguanMapLayer, gangguanPinIcon } from '../../../utils/mapLayers';
import {
  ANALYTICS_CATEGORIES,
  classifyIbadahSub,
  classifyObvitSub,
  classifyWisataSub,
  toCategoryMapPin,
  type AnalyticsCategoryId,
  type CategoryLocationItem,
} from '../../../utils/poiCategory';
import { resolvePoiPinUrl } from '../../../utils/poiPins';
import { CctvCrudPanel } from '../satupeta/CctvCrudPanel';
import { ExecutiveReportPanel } from '../satupeta/ExecutiveReportPanel';
import { RoleManagementPanel } from '../satupeta/RoleManagementPanel';
import { SsoLoginScreen } from '../satupeta/SsoLoginScreen';
import {
  TIME_WINDOWS,
  TrafficAnalyticsRow,
  timeWindowDateSpan,
  timeWindowMinutes,
  type TimeWindowId,
} from '../satupeta/TrafficAnalyticsRow';
import { TrafficMonitorSidePanel } from '../satupeta/TrafficMonitorSidePanel';
import { AleshaSatuPetaWidget } from '../satupeta/AleshaSatuPetaWidget';
import { UserManagementPanel } from '../satupeta/UserManagementPanel';
import { CommandOsmMap, type CommandMapHandle, type MapBasemap, type MapPin } from './CommandOsmMap';

type SatuPetaTab = 'peta' | 'laporan' | 'cctv' | 'users' | 'roles';

const A = (file: string) => `/command-center/${file}`;
const DEFAULT_HEADER_LOGO = '/logo-korlantas.png';
const HEADER_TITLE = 'Satu Peta';
const HEADER_SUBTITLE = 'Sistem Informasi Geospasial';
const PANEL_BG = 'linear-gradient(180deg, rgba(6,39,87,0.92) 0%, rgba(2,20,48,0.95) 100%)';

type Risk = 'tinggi' | 'sedang' | 'rendah' | 'aman';
const RISK_COLOR: Record<Risk, string> = {
  tinggi: '#ff423a',
  sedang: '#ffaa12',
  rendah: '#ffe729',
  aman: '#16F174',
};

type LayerId = 'streaming' | 'traffic' | 'obvit' | 'ibadah' | 'wisata' | (typeof GANGGUAN_LAYERS)[number]['id'];
const MAP_MODES: { id: MapBasemap; label: string }[] = [
  { id: 'gelap', label: 'Gelap' },
  { id: 'terang', label: 'Terang' },
  { id: 'satelit', label: 'Satelit' },
];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function Icon({ file, className }: { file: string; className: string }) {
  return <img alt="" src={A(file)} className={`pointer-events-none block max-w-none ${className}`} />;
}

function LayerToggle({ on, mixed, label, nested, iconUrl, onClick }: { on: boolean; mixed?: boolean; label: string; nested?: boolean; iconUrl?: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={`flex min-h-[19px] items-center gap-2 text-left ${nested ? 'pl-5' : ''}`}>
      <span className={`flex size-4 shrink-0 items-center justify-center rounded-[3px] border border-[#a0c4e4] ${on || mixed ? 'bg-gradient-to-b from-[#13b5fc] to-[#0763ae]' : 'bg-[#092444]'}`}>
        {on ? <Icon file="check.svg" className="size-[13px]" /> : mixed ? <span className="block h-[2px] w-2 rounded-sm bg-white" /> : null}
      </span>
      {iconUrl ? <img src={iconUrl} alt="" className="size-4 shrink-0 object-contain" /> : null}
      <span className="text-[12px] font-medium leading-4 text-[#f3f8ff] sm:text-[13px]">{label}</span>
    </button>
  );
}

function isoOf(year: number, month: number, day: number) {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function todayIso() {
  const now = new Date();
  return isoOf(now.getFullYear(), now.getMonth(), now.getDate());
}

function orderedSpan(start: string, end: string) {
  const from = start && end && end < start ? end : start;
  const to = start && end && end < start ? start : (end || start);
  return { from, to };
}

function inDateRange(value: unknown, start: string, end: string) {
  const day = String(value || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const { from, to } = orderedSpan(start, end);
  return day >= from && day <= to;
}

function shortDate(value?: string) {
  const match = String(value || '').match(/(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return '';
  return `${Number(match[3])} ${MONTHS[Number(match[2]) - 1] || ''} ${match[1]}`;
}

function weatherMeta(code: number): { icon: string; label: string } {
  if (code === 0) return { icon: '☀️', label: 'Cerah' };
  if (code <= 3) return { icon: '⛅', label: 'Cerah Berawan' };
  if (code === 45 || code === 48) return { icon: '🌫️', label: 'Kabut' };
  if (code >= 51 && code <= 57) return { icon: '🌦️', label: 'Gerimis' };
  if (code >= 61 && code <= 67) return { icon: '🌧️', label: 'Hujan' };
  if (code >= 71 && code <= 77) return { icon: '🌨️', label: 'Salju' };
  if (code >= 80 && code <= 82) return { icon: '🌧️', label: 'Hujan Deras' };
  if (code >= 95) return { icon: '⛈️', label: 'Badai Petir' };
  return { icon: '☁️', label: 'Berawan' };
}

function currentWibTime() {
  return `${new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Jakarta',
  })
    .format(new Date())
    .replace('.', ':')} WIB`;
}

function rangeDateLabel(start: string, end: string) {
  const { from, to } = orderedSpan(start, end);
  const text = (iso: string, withYear: boolean) => {
    const [year, month, day] = iso.split('-').map(Number);
    const body = `${day} ${MONTHS[month - 1] || ''}`;
    return withYear ? `${body} ${year}` : body;
  };
  if (from === to) return text(from, true);
  const sameYear = from.slice(0, 4) === to.slice(0, 4);
  return `${text(from, !sameYear)} – ${text(to, true)}`;
}

function rangeLabel(start: string, end: string, timeLabel = currentWibTime()) {
  const { from, to } = orderedSpan(start, end);
  if (from === to) return `${rangeDateLabel(start, end)}, ${timeLabel}`;
  return rangeDateLabel(start, end);
}

function sameTerritoryToken(rowId: string, selectedId: string, toBps: (value?: string) => string) {
  if (rowId === selectedId) return true;
  const left = toBps(rowId);
  const right = toBps(selectedId);
  return Boolean(left && right && left === right);
}

function inDashboardTerritory(row: { id_daerah?: string; id_wilayah?: string }, poldaId: string, polresId: string) {
  const daerah = String(row.id_daerah || '');
  const wilayah = String(row.id_wilayah || '');
  if (!daerah && !wilayah) return true;
  if (poldaId !== 'semua' && daerah && !sameTerritoryToken(daerah, poldaId, bpsDaerahFor)) return false;
  if (polresId !== 'semua' && wilayah && !sameTerritoryToken(wilayah, polresId, bpsWilayahFor)) return false;
  return true;
}

/** Traffic Monitoring Center — Satu Peta (redesigned sesuai layout Figma dengan peta CommandOsmMap tetap utuh). */
export const PetaFullModule: React.FC = () => {
  const {
    authStatus,
    logout,
    currentUser,
    userList,
    roleList,
    poldaList,
    polresList,
    cctvList,
    contigencyList,
    patroliCctvList,
    gangguanJalanList,
    poiSourceRows,
    countingRows,
    countingTicks,
    updateCctvPoint,
    switchCurrentUser,
  } = useApp();

  const [activeTab, setActiveTab] = useState<SatuPetaTab>('peta');
  const [timeWindow, setTimeWindow] = useState<TimeWindowId>('daily');
  const [filterMode, setFilterMode] = useState<'periode' | 'tanggal'>('periode');
  const [layers, setLayers] = useState<Record<LayerId, boolean>>({
    streaming: true,
    traffic: true,
    laka: true,
    langgar: true,
    perlambatan: true,
    pidana: true,
    blackspot: true,
    troublespot: true,
    bencana: true,
    obvit: true,
    ibadah: true,
    wisata: true,
  });
  const [showLayers, setShowLayers] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const [fontMenuOpen, setFontMenuOpen] = useState(false);
  const [headerSaved, setHeaderSaved] = useState(false);
  const [headerError, setHeaderError] = useState('');
  const [apiError, setApiError] = useState<string | null>(null);
  const [fontScale, setFontScale] = useState<'100' | '112' | '125'>(() => {
    const saved = localStorage.getItem('satupeta_font_scale');
    return saved === '112' || saved === '125' ? saved : '100';
  });
  const [fontFamily, setFontFamily] = useState<string>(() => {
    return localStorage.getItem('satupeta_font_family') || "'Roboto Condensed', Roboto, sans-serif";
  });
  const [headerLogo, setHeaderLogo] = useState<string>(() => {
    const saved = localStorage.getItem('satupeta_header_logo');
    return saved && saved.trim() ? saved : DEFAULT_HEADER_LOGO;
  });
  const mapHandle = useRef<CommandMapHandle>(null);
  const rootFrameRef = useRef<HTMLDivElement>(null);
  const [mapBasemap, setMapBasemap] = useState<MapBasemap>('satelit');
  const [mapFull, setMapFull] = useState(false);
  const [openFilter, setOpenFilter] = useState<'polda' | 'polres' | null>(null);
  const [weather, setWeather] = useState<{ temp: number; code: number } | null>(null);
  const [weatherMode, setWeatherMode] = useState(false);
  const [weatherOffsetIdx, setWeatherOffsetIdx] = useState(0);
  const [weatherPlaying, setWeatherPlaying] = useState(false);
  const [weatherForecasts, setWeatherForecasts] = useState<WeatherPointForecast[]>([]);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [selectedCctvId, setSelectedCctvId] = useState<string | null>(null);
  const [showBoundaryFill, setShowBoundaryFill] = useState(true);
  const [poldaId, setPoldaId] = useState('semua');
  const [polresId, setPolresId] = useState('semua');
  const [networkStatus, setNetworkStatus] = useState<'stabil' | 'lambat' | 'terputus'>(() => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return 'terputus';
    return 'stabil';
  });

  useEffect(() => {
    const checkNetwork = () => {
      if (!navigator.onLine) {
        setNetworkStatus('terputus');
        return;
      }
      const conn = (navigator as Navigator & { connection?: { effectiveType?: string; rtt?: number } }).connection;
      if (conn && ((conn.rtt && conn.rtt > 800) || conn.effectiveType === '2g' || conn.effectiveType === 'slow-2g')) {
        setNetworkStatus('lambat');
        return;
      }
      setNetworkStatus('stabil');
    };

    checkNetwork();
    window.addEventListener('online', checkNetwork);
    window.addEventListener('offline', checkNetwork);
    const conn = (navigator as Navigator & { connection?: EventTarget }).connection;
    conn?.addEventListener?.('change', checkNetwork);
    return () => {
      window.removeEventListener('online', checkNetwork);
      window.removeEventListener('offline', checkNetwork);
      conn?.removeEventListener?.('change', checkNetwork);
    };
  }, []);

  const geo = getGeoLevel(currentUser, roleList);
  const lockProvince = geo !== 'nasional';
  const lockRegency = geo === 'kab_kota';

  const derivedDaerah = useMemo(() => {
    const rawDaerah = (currentUser.daerah || '').trim();
    if (rawDaerah && !/^(semua|all|0|00|null|-)$/i.test(rawDaerah)) return rawDaerah;
    const rawWilayah = (currentUser.wilayah || '').trim();
    if (rawWilayah && !/^(semua|all|0|00|null|-)$/i.test(rawWilayah)) {
      const regBps = bpsWilayahFor(rawWilayah);
      if (regBps.length >= 2) return regBps.slice(0, 2);
      const polres = polresList.find((r) => sameTerritoryToken(r.id_polres, rawWilayah, bpsWilayahFor));
      if (polres?.id_polda) return polres.id_polda;
    }
    return '';
  }, [currentUser.daerah, currentUser.wilayah, polresList]);

  const activePoldaId = lockProvince && derivedDaerah ? derivedDaerah : poldaId;
  const activePolresId = lockRegency && currentUser.wilayah ? currentUser.wilayah : polresId;

  const isSuperAdmin = /super\s*admin/i.test(String(currentUser.role || ''));
  const canCreateCctv = hasPermission(currentUser, roleList, 'cctv:create');
  const canEditCctv = hasPermission(currentUser, roleList, 'cctv:edit');
  const canDeleteCctv = hasPermission(currentUser, roleList, 'cctv:delete');
  const canAccessCctvCrud = canCreateCctv || canEditCctv || canDeleteCctv;
  const canManageUsers = hasPermission(currentUser, roleList, 'user:manage');
  const canManageRoles = hasPermission(currentUser, roleList, 'role:manage');
  const adminUser = userList.find(
    (u) => hasPermission(u, roleList, 'user:manage') && hasPermission(u, roleList, 'role:manage'),
  );
  const [rangeStart, setRangeStart] = useState(todayIso);
  const [rangeEnd, setRangeEnd] = useState(todayIso);
  const [selectedMapCctvName, setSelectedMapCctvName] = useState('');
  const [smTraffic, setSmTraffic] = useState<Awaited<ReturnType<typeof api.smConnectTraffic>>>(null);
  const [smGangguan, setSmGangguan] = useState<Awaited<ReturnType<typeof api.smConnectGangguan>>>(null);
  const [smObjekStrategis, setSmObjekStrategis] = useState<Awaited<ReturnType<typeof api.smConnectObjekStrategis>>>(null);
  const [smFetchedAt, setSmFetchedAt] = useState(0);
  const [filterLoading, setFilterLoading] = useState(true);

  const apiProvinsiParam = useMemo(() => {
    if (!activePoldaId || activePoldaId === 'semua') return undefined;
    const raw = activePoldaId.trim();
    const bps = bpsDaerahFor(raw);
    if (bps && /^\d{2}$/.test(bps)) return bps;
    const matched = poldaList.find(
      (p) =>
        String(p.id_polda || '').trim().toLowerCase() === raw.toLowerCase()
        || sameTerritoryToken(p.id_polda, raw, bpsDaerahFor),
    );
    if (matched) {
      const mBps = bpsDaerahFor(matched.provinsi || matched.nama_polda);
      if (mBps && /^\d{2}$/.test(mBps)) return mBps;
      return matched.provinsi || matched.nama_polda || raw;
    }
    return raw;
  }, [activePoldaId, poldaList]);

  const apiKabKotaParam = useMemo(() => {
    if (!activePolresId || activePolresId === 'semua') return undefined;
    const raw = activePolresId.trim();
    const matched = polresList.find(
      (r) =>
        String(r.id_polres || '').trim().toLowerCase() === raw.toLowerCase()
        || sameTerritoryToken(r.id_polres, raw, bpsWilayahFor),
    );
    const name = matched?.kabupaten_kota || matched?.nama_polres || '';
    if (name) {
      return name.replace(/^(polrestabes|polresta|polres\s+metro|polres|kabupaten|kab\.?|kota)\s+/i, '').trim();
    }
    const bps = bpsWilayahFor(raw);
    return bps || raw;
  }, [activePolresId, polresList]);

  useEffect(() => {
    setSelectedMapCctvName('');
  }, [activePoldaId, activePolresId]);

  // Default traffic view: tanpa filter nama_cctv (ikut wilayah/sesi); bila salah satu titik CCTV diklik di peta utama, kirim nama_cctv
  useEffect(() => {
    let cancelled = false;
    let inFlight = false;
    const fetchTraffic = async (showLoader: boolean) => {
      if (inFlight) return;
      inFlight = true;
      if (showLoader && !cancelled) setFilterLoading(true);
      try {
        const { from, to } =
          filterMode === 'tanggal'
            ? orderedSpan(rangeStart, rangeEnd)
            : timeWindowDateSpan(timeWindow, todayIso(), todayIso());
        const requestTs = Date.now();
        const data = await api.smConnectTraffic({
          start_date: from,
          end_date: to,
          time_window: filterMode === 'periode' ? timeWindow : undefined,
          provinsi: apiProvinsiParam,
          kab_kota: apiKabKotaParam,
          nama_cctv: selectedMapCctvName || undefined,
        });
        if (!cancelled && data) {
          setSmTraffic(data);
          setSmFetchedAt(requestTs);
        }
      } finally {
        inFlight = false;
        if (showLoader && !cancelled) setFilterLoading(false);
      }
    };
    void fetchTraffic(true);
    const pollMs = filterMode === 'periode' && (timeWindow === 'yearly' || timeWindow === 'monthly') ? 60000 : 15000;
    const timer = window.setInterval(() => {
      void fetchTraffic(false);
    }, pollMs);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [filterMode, rangeStart, rangeEnd, timeWindow, apiProvinsiParam, apiKabKotaParam, selectedMapCctvName]);

  // Data Gangguan dari SM-Connect Gateway (ARSY v2 DB reports + report_photos) sesuai filter periode/tanggal & wilayah / sesi user
  useEffect(() => {
    let cancelled = false;
    const fetchGangguan = async () => {
      const { from, to } =
        filterMode === 'tanggal'
          ? orderedSpan(rangeStart, rangeEnd)
          : timeWindowDateSpan(timeWindow, todayIso(), todayIso());
      const data = await api.smConnectGangguan({
        time_window: filterMode === 'periode' ? timeWindow : undefined,
        start_date: from || undefined,
        end_date: to || undefined,
        provinsi: apiProvinsiParam,
        kab_kota: apiKabKotaParam,
      });
      if (!cancelled && data) {
        setSmGangguan(data);
      }
    };
    void fetchGangguan();
    const timer = window.setInterval(() => {
      void fetchGangguan();
    }, 60000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [filterMode, rangeStart, rangeEnd, timeWindow, apiProvinsiParam, apiKabKotaParam]);

  // Data Objek Strategis (Obvit, Tempat Ibadah, Tempat Wisata) dari SM-Connect Gateway (ARSY v2 DB strategic_objects)
  useEffect(() => {
    let cancelled = false;
    const fetchObjekStrategis = async () => {
      const { from, to } =
        filterMode === 'tanggal'
          ? orderedSpan(rangeStart, rangeEnd)
          : timeWindowDateSpan(timeWindow, todayIso(), todayIso());
      const data = await api.smConnectObjekStrategis({
        provinsi: apiProvinsiParam,
        kab_kota: apiKabKotaParam,
        time_window: filterMode === 'periode' ? timeWindow : undefined,
        start_date: from || undefined,
        end_date: to || undefined,
      });
      if (!cancelled && data) {
        setSmObjekStrategis(data);
      }
    };
    void fetchObjekStrategis();
    const timer = window.setInterval(() => {
      void fetchObjekStrategis();
    }, 60000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [filterMode, rangeStart, rangeEnd, timeWindow, apiProvinsiParam, apiKabKotaParam]);

  useEffect(() => {
    if (lockProvince && derivedDaerah) {
      setPoldaId(derivedDaerah);
    } else if (!lockProvince) {
      setPoldaId('semua');
    }
    if (lockRegency && currentUser.wilayah) {
      setPolresId(currentUser.wilayah);
    } else if (!lockRegency) {
      setPolresId('semua');
    }
  }, [lockProvince, lockRegency, currentUser.id, derivedDaerah, currentUser.wilayah]);

  useEffect(() => {
    if (activeTab === 'cctv' && !canAccessCctvCrud) setActiveTab('peta');
    if (activeTab === 'users' && !canManageUsers) setActiveTab('peta');
    if (activeTab === 'roles' && !canManageRoles) setActiveTab('peta');
  }, [activeTab, canAccessCctvCrud, canManageUsers, canManageRoles]);

  useEffect(() => {
    const fit = () => {
      window.requestAnimationFrame(() => mapHandle.current?.resize());
      window.setTimeout(() => mapHandle.current?.resize(), 180);
    };
    const sync = () => {
      setMapFull(document.fullscreenElement === rootFrameRef.current);
      fit();
    };
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  useEffect(() => {
    return subscribeApiError((msg) => setApiError(msg));
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (openFilter) setOpenFilter(null);
      if (profileMenuOpen) setProfileMenuOpen(false);
      if (fontMenuOpen) setFontMenuOpen(false);
      if (showLayers) setShowLayers(false);
      if (mapFull && !document.fullscreenElement) setMapFull(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openFilter, profileMenuOpen, fontMenuOpen, showLayers, mapFull]);

  useEffect(() => {
    localStorage.setItem('satupeta_font_scale', fontScale);
    document.documentElement.style.fontSize = `${fontScale}%`;
    return () => {
      document.documentElement.style.fontSize = '';
    };
  }, [fontScale]);

  useEffect(() => {
    localStorage.setItem('satupeta_font_family', fontFamily);
  }, [fontFamily]);

  useEffect(() => {
    localStorage.setItem('satupeta_header_logo', headerLogo);
    const iconLink = document.querySelector("link[rel='icon']") as HTMLLinkElement | null;
    if (iconLink && headerLogo) {
      iconLink.href = headerLogo;
    }
  }, [headerLogo]);

  useEffect(() => {
    let cancelled = false;
    void api.getHeaderSettings().then((data) => {
      if (cancelled || !data) return;
      if (typeof data.logoUrl === 'string' && data.logoUrl.trim()) setHeaderLogo(data.logoUrl);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'satupeta_header_logo' && e.newValue !== null) setHeaderLogo(e.newValue);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const matchedPolresRow = activePolresId !== 'semua'
      ? polresList.find((r) => sameTerritoryToken(r.id_polres, activePolresId, bpsWilayahFor))
      : undefined;
    const matchedPoldaRow = activePoldaId !== 'semua'
      ? poldaList.find((r) => sameTerritoryToken(r.id_polda, activePoldaId, bpsDaerahFor))
      : undefined;
    const lat = Number(matchedPolresRow?.lat ?? matchedPoldaRow?.lat) || -6.2088;
    const lng = Number(matchedPolresRow?.lng ?? matchedPoldaRow?.lng) || 106.8456;
    fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,weather_code`,
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { current?: { temperature_2m?: number; weather_code?: number } } | null) => {
        if (cancelled || !json?.current) return;
        const temp = Number(json.current.temperature_2m);
        const code = Number(json.current.weather_code);
        if (Number.isFinite(temp) && Number.isFinite(code)) {
          setWeather({ temp: Math.round(temp), code });
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [activePoldaId, activePolresId, poldaList, polresList]);

  useEffect(() => {
    if (!weatherMode) {
      setWeatherPlaying(false);
      return;
    }
    setWeatherOffsetIdx(0);
    setWeatherPlaying(false);
    let cancelled = false;
    const points: WeatherPointInput[] = [];
    if (activePolresId !== 'semua') {
      const target = polresList.find((r) => sameTerritoryToken(r.id_polres, activePolresId, bpsWilayahFor));
      const lat = Number(target?.lat);
      const lng = Number(target?.lng);
      if (Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0) {
        points.push({ id: target!.id_polres, name: target!.kabupaten_kota || target!.nama_polres, lat, lng });
      }
    } else if (activePoldaId !== 'semua') {
      polresList
        .filter((r) => sameTerritoryToken(r.id_polda, activePoldaId, bpsDaerahFor))
        .forEach((r) => {
          const lat = Number(r.lat);
          const lng = Number(r.lng);
          if (Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0) {
            points.push({ id: r.id_polres, name: r.kabupaten_kota || r.nama_polres, lat, lng });
          }
        });
      if (points.length === 0) {
        const prov = poldaList.find((p) => sameTerritoryToken(p.id_polda, activePoldaId, bpsDaerahFor));
        const lat = Number(prov?.lat);
        const lng = Number(prov?.lng);
        if (Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0) {
          points.push({ id: prov!.id_polda, name: prov!.provinsi || prov!.nama_polda, lat, lng });
        }
      }
    } else {
      poldaList.forEach((p) => {
        const lat = Number(p.lat);
        const lng = Number(p.lng);
        if (Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0) {
          points.push({ id: p.id_polda, name: p.provinsi || p.nama_polda, lat, lng });
        }
      });
    }
    const targetPoints = points.length >= 3 || activePoldaId !== 'semua' ? points : INDONESIA_WEATHER_POINTS;
    setWeatherLoading(true);
    void fetchBatchWeatherForecast(targetPoints.length > 0 ? targetPoints : INDONESIA_WEATHER_POINTS)
      .then((data) => {
        if (!cancelled) setWeatherForecasts(data);
      })
      .catch(() => {
        if (!cancelled) setWeatherForecasts([]);
      })
      .finally(() => {
        if (!cancelled) setWeatherLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [weatherMode, activePoldaId, activePolresId, poldaList, polresList]);

  useEffect(() => {
    if (!weatherMode || !weatherPlaying) return;
    const timer = window.setInterval(() => {
      setWeatherOffsetIdx((prev) => (prev + 1) % WEATHER_OFFSETS.length);
    }, 2200);
    return () => window.clearInterval(timer);
  }, [weatherMode, weatherPlaying]);

  const toggleMapFull = () => {
    setMapFull((prev) => {
      const next = !prev;
      window.setTimeout(() => mapHandle.current?.resize(), 120);
      return next;
    });
  };

  const locateCctvOnMap = (item: CctvItem) => {
    setSelectedCctvId(item.id_datacctv);
    const layer = cctvMapLayer(item.fungsicctv);
    setLayers((prev) => ({ ...prev, [layer]: true }));
    setActiveTab('peta');
    window.setTimeout(() => mapHandle.current?.resize(), 120);
  };

  const mapPins = useMemo(() => {
    const pins: MapPin[] = [];
    const inside = (daerah?: string, wilayah?: string) =>
      inDashboardTerritory(
        { id_daerah: daerah ? String(daerah) : '', id_wilayah: wilayah ? String(wilayah) : '' },
        activePoldaId,
        activePolresId,
      );

    const pushGangguan = (
      id: string,
      text: string,
      gps: { lat: number; lng: number } | null,
      title: string,
      detail: string,
      status: string,
      place: string,
    ) => {
      const layer = gangguanMapLayer(text);
      if (!layer || !gps) return;
      const label = GANGGUAN_LAYERS.find((item) => item.id === layer)?.label || 'Gangguan';
      pins.push({
        id,
        kind: 'opsdal',
        layer,
        asset: 'kejadian',
        iconUrl: gangguanPinIcon(layer),
        lat: gps.lat,
        lng: gps.lng,
        title,
        detail,
        kicker: label,
        status,
        place,
      });
    };

    cctvList.forEach((row) => {
      if (!inside(row.id_daerah, row.id_wilayah)) return;
      const gps = placeRecordGps(row, polresList, poldaList);
      if (!gps) return;
      const layer = cctvMapLayer(row.fungsicctv);
      pins.push({
        id: `cctv-${row.id_datacctv}`,
        kind: 'cctv',
        layer,
        asset: /offline/i.test(row.status_koneksi || '') ? 'cctv-offline' : 'cctv',
        lat: gps.lat,
        lng: gps.lng,
        title: row.nama_titik || 'CCTV',
        detail: row.fungsicctv || 'CCTV',
        kicker: layer === 'traffic' ? 'CCTV Data traffic' : 'CCTV Streaming',
        status: row.status_koneksi || 'Tidak diketahui',
        place: row.penempatan || `${gps.lat.toFixed(5)}, ${gps.lng.toFixed(5)}`,
        streamUrl: row.url_stream,
      });
    });

    // Data Gangguan utama dari SM-Connect Gateway (ARSY v2 DB reports + report_photos)
    const arsyGangguanItems = smGangguan?.items || [];
    if (arsyGangguanItems.length > 0) {
      arsyGangguanItems.forEach((row) => {
        if (row.lat == null || row.lng == null || !Number.isFinite(row.lat) || !Number.isFinite(row.lng)) return;
        const layer = (GANGGUAN_LAYERS.some((g) => g.id === row.sub_id)
          ? row.sub_id
          : gangguanMapLayer(`${row.rawan} ${row.faktor} ${row.penyebab}`)) || 'troublespot';
        const areaText = [row.polres, row.polda].filter(Boolean).join(' · ');
        const metaLines: Array<{ label: string; value: string }> = [
          { label: 'Wilayah', value: areaText || row.kota || 'Nasional' },
          { label: 'Tingkat', value: row.tingkat_label || row.tingkat || '-' },
          { label: 'Faktor', value: row.faktor || '-' },
          { label: 'Penyebab', value: row.penyebab || '-' },
        ];
        if (row.kegiatan_date) {
          metaLines.push({ label: 'Tanggal', value: row.kegiatan_date });
        }
        if (row.giat) {
          metaLines.push({ label: 'Giat', value: row.giat });
        }
        pins.push({
          id: `arsy-ggn-${row.id}`,
          kind: 'opsdal',
          layer: layer as MapPin['layer'],
          asset: 'kejadian',
          iconUrl: gangguanPinIcon(layer),
          lat: row.lat,
          lng: row.lng,
          title: row.road || row.rawan || row.sub_label || 'Titik Gangguan',
          detail: row.detail || [row.faktor, row.penyebab].filter(Boolean).join(', ') || row.sub_label,
          kicker: row.sub_label || row.rawan || 'Gangguan',
          status: row.tingkat_label || row.tingkat || 'Aktif',
          place: areaText || row.coord || `${row.lat.toFixed(5)}, ${row.lng.toFixed(5)}`,
          imageUrl: row.image_url || null,
          photos: row.photos || [],
          metaLines,
        });
      });
    } else {
      contigencyList.forEach((row) => {
        if (!inDateRange(row.tanggal, rangeStart, rangeEnd) || !inside(row.id_daerah, row.id_wilayah)) return;
        const gps = placeRecordGps(row, polresList, poldaList);
        pushGangguan(
          `ctg-${row.id_contigency}`,
          `${row.jeniscontigency || ''} ${row.uraian || ''}`,
          gps,
          row.jeniscontigency || 'Gangguan',
          row.lokasi || 'Tanpa lokasi',
          row.status_opsdal || 'Pending',
          shortDate(row.tanggal) || (gps ? `${gps.lat.toFixed(5)}, ${gps.lng.toFixed(5)}` : ''),
        );
      });

      patroliCctvList.forEach((row) => {
        if (!inDateRange(row.tanggal, rangeStart, rangeEnd) || !inside(row.id_daerah, row.id_wilayah)) return;
        const gps = placeRecordGps(row, polresList, poldaList);
        pushGangguan(
          `ptr-${row.id_patrolicctv}`,
          `${row.kategori_kejadian || ''} ${row.peristiwa || ''}`,
          gps,
          row.peristiwa || row.kategori_kejadian || 'Gangguan',
          row.lokasi || row.nama_titik || 'Tanpa lokasi',
          row.tindak_lanjut || 'Patroli',
          shortDate(row.tanggal) || (gps ? `${gps.lat.toFixed(5)}, ${gps.lng.toFixed(5)}` : ''),
        );
      });

      gangguanJalanList.forEach((row) => {
        if (row.tanggal_mulai && !inDateRange(row.tanggal_mulai, rangeStart, rangeEnd)) return;
        if (!inside(row.id_daerah, row.id_wilayah)) return;
        const gps = placeRecordGps(row, polresList, poldaList);
        pushGangguan(
          `ggn-${row.id_datagangguan}`,
          `${row.jenis_gangguan || ''} ${row.faktor || ''} ${row.penyebab || ''} ${row.dampak || ''}`,
          gps,
          row.jenis_gangguan || row.namajalan || 'Gangguan jalan',
          row.namajalan || row.dampak || 'Tanpa lokasi',
          row.status || 'Aktif',
          shortDate(row.tanggal_mulai) || (gps ? `${gps.lat.toFixed(5)}, ${gps.lng.toFixed(5)}` : ''),
        );
      });
    }

    return pins;
  }, [cctvList, smGangguan, contigencyList, patroliCctvList, gangguanJalanList, activePoldaId, activePolresId, poldaList, polresList, rangeStart, rangeEnd]);

  const weatherOffsetHours = WEATHER_OFFSETS[weatherOffsetIdx] ?? 0;

  const weatherPins = useMemo<MapPin[]>(() => {
    if (!weatherMode || weatherForecasts.length === 0) return [];
    return weatherForecasts.map((forecast) => {
      const slot = getSlotForOffset(forecast, weatherOffsetHours);
      const meta = bmkgWeatherMeta(slot.code);
      return {
        id: `cuaca-${forecast.id}`,
        kind: 'cuaca',
        asset: 'rutin',
        lat: forecast.lat,
        lng: forecast.lng,
        title: forecast.name,
        subtitle: `${meta.icon} ${slot.temp}°C`,
        detail: `${meta.label} · ${slot.temp}°C`,
        kicker: weatherOffsetHours === 0 ? 'Cuaca Saat Ini' : `Prakiraan +${weatherOffsetHours} Jam`,
        status: meta.label,
        place: `${slot.dateLabel} ${slot.labelHm} WIB`,
        weatherHtml: buildWeatherPopupHtml(forecast, weatherOffsetHours),
        weatherBadgeBg: meta.bg,
        weatherBadgeBorder: meta.border,
      };
    });
  }, [weatherMode, weatherForecasts, weatherOffsetHours]);

  const categoryItems = useMemo<Record<AnalyticsCategoryId, CategoryLocationItem[]>>(() => {
    const out: Record<AnalyticsCategoryId, CategoryLocationItem[]> = {
      obvit: [],
      ibadah: [],
      wisata: [],
      gangguan: [],
    };
    const seen = new Set<string>();
    const inside = (daerah?: string, wilayah?: string) =>
      inDashboardTerritory(
        { id_daerah: daerah ? String(daerah) : '', id_wilayah: wilayah ? String(wilayah) : '' },
        activePoldaId,
        activePolresId,
      );
    const subLabelOf = (cat: AnalyticsCategoryId, subId: string) =>
      ANALYTICS_CATEGORIES.find((c) => c.id === cat)?.subs.find((s) => s.id === subId)?.label || subId;

    // 1. Prioritas utama: Objek Strategis (Obvit, Tempat Ibadah, Tempat Wisata) dari ARSY v2 via SM-Connect
    if (smObjekStrategis && smObjekStrategis.success && Array.isArray(smObjekStrategis.items)) {
      smObjekStrategis.items.forEach((row) => {
        const category = row.kategori as AnalyticsCategoryId;
        if (category !== 'obvit' && category !== 'ibadah' && category !== 'wisata') return;
        const rowDaerah = String(row.id_daerah || row.polda_key || row.polda || '').trim();
        const rowWilayah = String(row.kota || row.polres || '').trim();
        if (
          (activePoldaId !== 'semua' && rowDaerah && !inside(rowDaerah, rowWilayah)) ||
          (activePolresId !== 'semua' && rowWilayah && !inside(rowDaerah, rowWilayah))
        ) {
          return;
        }
        const name = String(row.nama_objek || '').trim();
        if (!name) return;
        const dedupKey = `${category}:${name.toLowerCase()}`;
        if (seen.has(dedupKey)) return;
        seen.add(dedupKey);
        const validSubIds = ANALYTICS_CATEGORIES.find((c) => c.id === category)?.subs.map((s) => s.id) || [];
        const rawSubId = String(row.sub_id || '').trim();
        const subId = (rawSubId && validSubIds.includes(rawSubId))
          ? rawSubId
          : (
              category === 'ibadah'
                ? classifyIbadahSub(`${name} ${row.jenis_fasilitas} ${rawSubId}`)
                : category === 'wisata'
                  ? classifyWisataSub(`${name} ${row.jenis_fasilitas} ${rawSubId}`)
                  : classifyObvitSub(`${name} ${row.jenis_fasilitas} ${rawSubId}`)
            );
        const area = [row.kota || row.polres, row.polda].filter(Boolean).join(', ') || row.road || '';
        const metaLines: Array<{ label: string; value: string }> = [];
        if (row.jenis_fasilitas) metaLines.push({ label: 'Fasilitas', value: row.jenis_fasilitas });
        if (row.road) metaLines.push({ label: 'Ruas / Lokasi', value: row.road });
        if (area) metaLines.push({ label: 'Wilayah', value: area });
        if (row.jam_operasional) metaLines.push({ label: 'Jam Operasional', value: row.jam_operasional });
        if (row.kapasitas_orang != null) {
          metaLines.push({ label: 'Kapasitas Orang', value: `${Number(row.kapasitas_orang).toLocaleString('id-ID')} orang` });
        }
        if (row.kapasitas_parkir != null) {
          metaLines.push({ label: 'Kapasitas Parkir', value: `${Number(row.kapasitas_parkir).toLocaleString('id-ID')} kendaraan` });
        }
        if (row.pengelola) metaLines.push({ label: 'Pengelola', value: row.pengelola });
        if (row.kontak_pengelola) metaLines.push({ label: 'Kontak', value: row.kontak_pengelola });
        out[category].push({
          id: `arsy-obj-${row.id}`,
          category,
          subId,
          subLabel: row.sub_label || subLabelOf(category, subId),
          name,
          area,
          status: row.status_pantau || 'Aktif Normal',
          lat: row.lat ?? null,
          lng: row.lng ?? null,
          iconUrl: resolvePoiPinUrl(`${name} ${row.jenis_fasilitas} ${row.sub_label}`),
          detail: row.detail || row.jenis_fasilitas || '',
          imageUrl: row.image_url || null,
          photos: Array.isArray(row.photos) ? row.photos : [],
          metaLines,
        });
      });
    } else {
      // Fallback: Data POI dari SM-Lite (masterReferensi, objekWisata, tempatIbadah, terminal, faskes, posyan)
      poiSourceRows.forEach((raw, idx) => {
      const daerah = String(raw.id_daerah || raw.daerah || '');
      const wilayah = String(raw.id_wilayah || raw.wilayah || '');
      if (!inside(daerah, wilayah)) return;
      const source = String(raw._poi_source || '').toLowerCase();
      const name = String(
        raw.namaobjekwisata
        || raw.namaterminal
        || raw.namaposko
        || raw.nama_lokasi
        || raw.nama
        || raw.label
        || raw.kode
        || '',
      ).trim();
      if (!name) return;
      const extra = `${raw.kategori || ''} ${raw.jenis || ''} ${raw.keterangan || ''} ${raw.alamat || ''}`;
      const combinedText = `${name} ${extra}`;
      const gps = placeRecordGps(
        {
          lat: raw.lat as number | string | undefined,
          lng: raw.lng as number | string | undefined,
          la: raw.la as number | string | undefined,
          lo: raw.lo as number | string | undefined,
          koordinat: raw.koordinat as string | undefined,
          id_daerah: daerah,
          id_wilayah: wilayah,
        },
        polresList,
        poldaList,
      );
      const area = String(raw.wilayah_name || raw.daerah_name || raw.alamat || raw.lokasi || '').trim();
      let category: AnalyticsCategoryId = 'obvit';
      let subId = 'pemerintahan';
      if (source.includes('ibadah')) {
        category = 'ibadah';
        subId = classifyIbadahSub(combinedText);
      } else if (source.includes('wisata')) {
        category = 'wisata';
        subId = classifyWisataSub(combinedText);
      } else if (source.includes('terminal')) {
        category = 'obvit';
        subId = 'transport';
      } else {
        category = 'obvit';
        subId = classifyObvitSub(combinedText);
      }
      const dedupKey = `${category}:${name.toLowerCase()}`;
      if (seen.has(dedupKey)) return;
      seen.add(dedupKey);
      out[category].push({
        id: String(raw.id || raw.id_objekwisata || raw.id_tempatibadah || raw.id_dataterminal || `${source}-${idx}`),
        category,
        subId,
        subLabel: subLabelOf(category, subId),
        name,
        area,
        status: String(raw.status || 'Aktif'),
        lat: gps?.lat ?? null,
        lng: gps?.lng ?? null,
        iconUrl: resolvePoiPinUrl(combinedText),
      });
    });

    // 2. CCTV berkategori OBVIT / Ibadah / Wisata dari cctvList
    cctvList.forEach((row) => {
      if (!inside(row.id_daerah, row.id_wilayah)) return;
      const catText = String(row.category || '').toUpperCase();
      const fullText = `${row.nama_titik || ''} ${row.penempatan || ''} ${row.fungsicctv || ''} ${catText}`;
      const gps = placeRecordGps(row, polresList, poldaList);
      let category: AnalyticsCategoryId | null = null;
      let subId = '';
      if (/masjid|gereja|katedral|pura|vihara|klenteng/.test(fullText.toLowerCase())) {
        category = 'ibadah';
        subId = classifyIbadahSub(fullText);
      } else if (/pantai|candi|wisata|malioboro|taman|alun|keraton/.test(fullText.toLowerCase())) {
        category = 'wisata';
        subId = classifyWisataSub(fullText);
      } else if (catText.includes('OBVIT') || /obvit|objek vital|bandara|stasiun|pelabuhan|pln|spbu|kantor|pemerintah/.test(fullText.toLowerCase())) {
        category = 'obvit';
        subId = classifyObvitSub(fullText);
      }
      if (!category) return;
      const name = row.nama_titik || row.id_datacctv;
      const dedupKey = `${category}:${name.toLowerCase()}`;
      if (seen.has(dedupKey)) return;
      seen.add(dedupKey);
      out[category].push({
        id: `cctv-${row.id_datacctv}`,
        category,
        subId,
        subLabel: subLabelOf(category, subId),
        name,
        area: row.penempatan && !/^indstream$/i.test(row.penempatan.trim()) ? row.penempatan : '',
        status: row.status_koneksi || 'Online',
        lat: gps?.lat ?? null,
        lng: gps?.lng ?? null,
        iconUrl: resolvePoiPinUrl(fullText),
      });
    });
    }

    // 3. Data Gangguan dari mapPins opsdal (sudah terfilter wilayah dari ARSY SM-Connect / fallback)
    mapPins.forEach((pin) => {
      if (pin.kind !== 'opsdal' || !pin.layer) return;
      const subId = pin.layer;
      out.gangguan.push({
        id: pin.id,
        category: 'gangguan',
        subId,
        subLabel: subLabelOf('gangguan', subId),
        name: pin.title,
        area: pin.place || pin.detail,
        status: pin.status,
        lat: pin.lat,
        lng: pin.lng,
        iconUrl: pin.iconUrl || gangguanPinIcon(subId),
        detail: pin.detail,
        imageUrl: pin.imageUrl || null,
        photos: pin.photos,
        metaLines: pin.metaLines,
      });
    });

    return out;
  }, [smObjekStrategis, poiSourceRows, cctvList, mapPins, activePoldaId, activePolresId, polresList, poldaList]);

  const activeWeatherTimestamp = useMemo(() => {
    const first = weatherForecasts[0];
    if (!first) return '';
    const slot = getSlotForOffset(first, weatherOffsetHours);
    return slot.dateLabel ? `${slot.dateLabel} · ${slot.labelHm} WIB` : '';
  }, [weatherForecasts, weatherOffsetHours]);

  const riskByProvince = useMemo(() => {
    const score = new Map<string, { total: number; ops: number }>();
    const paint = (id: string, index: number) => {
      const total = [6, 3, 1, 0][index % 4];
      if (total) score.set(id, { total, ops: total >= 6 ? 1 : 0 });
    };
    INDONESIA_PROVINCES.forEach((province, index) => paint(province.id, index));
    INDONESIA_REGENCIES.forEach((regency, index) => paint(regency.id, index));
    return score;
  }, []);

  const matchedPolda = useMemo(() => {
    if (activePoldaId === 'semua' || !activePoldaId) return undefined;
    const token = activePoldaId.trim().toLowerCase();
    return poldaList.find(
      (row) =>
        sameTerritoryToken(row.id_polda, activePoldaId, bpsDaerahFor)
        || (row.provinsi || '').trim().toLowerCase() === token
        || (row.nama_polda || '').trim().toLowerCase() === token,
    );
  }, [activePoldaId, poldaList]);

  const matchedPolres = useMemo(() => {
    if (activePolresId === 'semua' || !activePolresId) return undefined;
    const token = activePolresId.trim().toLowerCase();
    return polresList.find(
      (row) =>
        sameTerritoryToken(row.id_polres, activePolresId, bpsWilayahFor)
        || (row.kabupaten_kota || '').trim().toLowerCase() === token
        || (row.nama_polres || '').trim().toLowerCase() === token,
    );
  }, [activePolresId, polresList]);

  const provinsiName = useMemo(() => {
    if (activePoldaId === 'semua' || !activePoldaId) return 'Nasional (Semua Provinsi)';
    if (matchedPolda) return matchedPolda.provinsi || matchedPolda.nama_polda;
    const bps = bpsDaerahFor(activePoldaId);
    const geoProv = INDONESIA_PROVINCES.find((p) => p.id === bps || p.id === activePoldaId);
    if (geoProv) return geoProv.name;
    if (lockProvince && currentUser.daerah_name) return currentUser.daerah_name;
    return activePoldaId;
  }, [activePoldaId, matchedPolda, lockProvince, currentUser.daerah_name]);

  const kabOptions = polresList
    .filter(
      (row) =>
        activePoldaId === 'semua'
        || !activePoldaId
        || sameTerritoryToken(row.id_polda, activePoldaId, bpsDaerahFor)
        || (matchedPolda && row.id_polda === matchedPolda.id_polda),
    )
    .slice()
    .sort((a, b) => (a.kabupaten_kota || a.nama_polres).localeCompare(b.kabupaten_kota || b.nama_polres, 'id'));

  const kabName = useMemo(() => {
    if (activePolresId === 'semua' || !activePolresId) return 'Semua Kab/Kota';
    if (matchedPolres) return matchedPolres.kabupaten_kota || matchedPolres.nama_polres;
    const bps = bpsWilayahFor(activePolresId);
    const geoReg = INDONESIA_REGENCIES.find((r) => r.id === bps || r.id === activePolresId);
    if (geoReg) return geoReg.name;
    if (lockRegency && currentUser.wilayah_name) return currentUser.wilayah_name;
    return activePolresId;
  }, [activePolresId, matchedPolres, lockRegency, currentUser.wilayah_name]);

  const provinsiOptions = poldaList
    .slice()
    .sort((a, b) => (a.provinsi || a.nama_polda).localeCompare(b.provinsi || b.nama_polda, 'id'));

  const effectiveCountingRows = useMemo(() => {
    if (smTraffic && Array.isArray(smTraffic.counting_rows)) {
      return smTraffic.counting_rows;
    }
    return countingRows;
  }, [smTraffic, countingRows]);

  const liveDelta = useMemo(() => {
    if (!countingTicks.length || smFetchedAt <= 0) return { inDelta: 0, outDelta: 0 };
    let inDelta = 0;
    let outDelta = 0;
    for (const tick of countingTicks) {
      if (tick.ts > smFetchedAt) {
        inDelta += tick.inVal;
        outDelta += tick.outVal;
      }
    }
    return { inDelta, outDelta };
  }, [countingTicks, smFetchedAt]);

  const categoryPoiPins = useMemo<MapPin[]>(() => {
    const items = [...categoryItems.obvit, ...categoryItems.ibadah, ...categoryItems.wisata];
    return items.map(toCategoryMapPin).filter((p): p is MapPin => p !== null);
  }, [categoryItems]);

  const combinedMapPins = useMemo(
    () => (weatherMode ? [...mapPins, ...categoryPoiPins, ...weatherPins] : [...mapPins, ...categoryPoiPins]),
    [weatherMode, mapPins, categoryPoiPins, weatherPins],
  );

  const trafficCctvPins = useMemo(
    () => mapPins.filter((p) => p.kind === 'cctv'),
    [mapPins],
  );

  const gangguanPicked = GANGGUAN_LAYERS.filter((item) => layers[item.id]).length;
  const trafficPicked = (layers.streaming ? 1 : 0) + (layers.traffic ? 1 : 0);
  const kpi = useMemo(() => {
    const fmt = (n: number) => new Intl.NumberFormat('id-ID').format(Math.round(n));
    const minutes = timeWindowMinutes(timeWindow);
    if (smTraffic && smTraffic.summary) {
      const s = smTraffic.summary;
      const pc = s.pct_change || {};
      const zeroPct = { text: '0.0%', up: true };
      const inTotal = Number(s.in_total || 0) + liveDelta.inDelta;
      const outTotal = Number(s.out_total || 0) + liveDelta.outDelta;
      const total = Number(s.total || 0) + liveDelta.inDelta + liveDelta.outDelta;
      const perMinVal =
        liveDelta.inDelta + liveDelta.outDelta > 0
          ? total / minutes
          : Number(s.per_minute || 0);
      return {
        total: fmt(total),
        inVal: fmt(inTotal),
        outVal: fmt(outTotal),
        perMin: perMinVal.toFixed(1),
        totalPct: pc.total ? { text: pc.total.text, up: pc.total.up } : zeroPct,
        inPct: pc.in ? { text: pc.in.text, up: pc.in.up } : zeroPct,
        outPct: pc.out ? { text: pc.out.text, up: pc.out.up } : zeroPct,
        perMinPct: pc.per_minute ? { text: pc.per_minute.text, up: pc.per_minute.up } : zeroPct,
      };
    }
    let total = 0;
    for (const row of effectiveCountingRows) {
      total += Number(row.total ?? (Number(row.motor || 0) + Number(row.minibus || 0) + Number(row.bus || 0) + Number(row.truck || 0))) || 0;
    }
    const inVal = Math.round(total * 0.51);
    const outVal = Math.max(0, total - inVal);
    const perMin = total > 0 ? (total / minutes).toFixed(1) : '0.0';
    const mid = Math.floor(effectiveCountingRows.length / 2);
    const rowVal = (row: Record<string, unknown>) =>
      Number(row.total ?? (Number(row.motor || 0) + Number(row.minibus || 0) + Number(row.bus || 0) + Number(row.truck || 0))) || 0;
    const prevSum = mid > 0 ? effectiveCountingRows.slice(0, mid).reduce((s, r) => s + rowVal(r), 0) : 0;
    const currSum = mid > 0 ? effectiveCountingRows.slice(mid).reduce((s, r) => s + rowVal(r), 0) : 0;
    const prevAvg = mid > 0 ? prevSum / mid : 0;
    const currAvg = effectiveCountingRows.length - mid > 0 ? currSum / (effectiveCountingRows.length - mid) : 0;
    const calcPct = (curr: number, prev: number) => {
      if (total === 0 || (prev === 0 && curr === 0)) return { text: '0.0%', up: true };
      if (prev === 0) return { text: '↑ 100.0%', up: true };
      const pct = ((curr - prev) / prev) * 100;
      const abs = Math.abs(pct).toFixed(1);
      return { text: `${pct >= 0 ? '↑' : '↓'} ${abs}%`, up: pct >= 0 };
    };
    return {
      total: fmt(total),
      inVal: fmt(inVal),
      outVal: fmt(outVal),
      perMin,
      totalPct: calcPct(currAvg, prevAvg),
      inPct: calcPct(currAvg * 0.51, prevAvg * 0.51),
      outPct: calcPct(currAvg * 0.49, prevAvg * 0.49),
      perMinPct: calcPct(currAvg / minutes, prevAvg / minutes),
    };
  }, [smTraffic, effectiveCountingRows, timeWindow, liveDelta]);
  const areaShort = activePoldaId === 'semua' ? 'Nasional' : provinsiName;

  const navTabs = (
    [
      { id: 'peta', label: 'Peta', show: false },
      { id: 'laporan', label: 'Laporan', show: false },
      { id: 'cctv', label: 'Input CCTV', show: canAccessCctvCrud },
      { id: 'users', label: 'User', show: canManageUsers },
      { id: 'roles', label: 'Role', show: canManageRoles },
    ] as const
  ).filter((t) => t.show);

  if (authStatus === 'checking') {
    return (
      <div
        className="flex h-screen w-screen items-center justify-center font-['Roboto_Condensed',Roboto,sans-serif] text-[15px] font-semibold text-[#9dd4ff]"
        style={{
          backgroundImage:
            'linear-gradient(172deg, rgb(3, 17, 47) 8%, rgb(4, 33, 75) 52%, rgb(5, 44, 101) 88%)',
        }}
      >
        Memeriksa sesi SSO SM-Lite...
      </div>
    );
  }

  if (authStatus === 'unauthenticated') {
    return <SsoLoginScreen />;
  }

  return (
    <div
      ref={rootFrameRef}
      className="fixed inset-0 flex flex-col overflow-hidden font-['Roboto_Condensed',Roboto,sans-serif] text-[#f5f8ff]"
      style={{
        fontFamily,
        backgroundImage:
          'linear-gradient(172deg, rgb(3, 17, 47) 8%, rgb(4, 33, 75) 52%, rgb(5, 44, 101) 88%)',
      }}
      data-node-id="2:2"
    >
      <style>{`
        .command-osm-map.leaflet-container { background: #041531; }
        .command-osm-map path.leaflet-interactive:focus,
        .command-osm-map path.leaflet-interactive:focus-visible { outline: none; }
        .command-osm-map .leaflet-marker-icon.leaflet-interactive:focus-visible { outline: 2px solid #f7ca17; outline-offset: 2px; }
        .command-osm-map .leaflet-control-attribution { font-size: 10px; background: rgba(4, 20, 40, 0.72); color: #d7e9ff; }
        .command-osm-map .leaflet-control-attribution a { color: #7af0ff; }
        .command-risk-tip { font-weight: 700; }
      `}</style>

      {/* Popup Loading Tengah saat refresh & ganti filter */}
      {filterLoading ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-[2000] flex items-center justify-center bg-[#010b1c]/65 p-4 backdrop-blur-[3px]"
        >
          <div className="flex min-w-[280px] flex-col items-center gap-4 rounded-3xl border border-[#198cda]/75 bg-gradient-to-b from-[#072c62]/95 to-[#02122b]/95 px-10 py-8 text-center shadow-[0_24px_70px_rgba(0,0,0,0.7)] sm:min-w-[340px] sm:px-12 sm:py-10">
            <div className="relative flex size-[116px] items-center justify-center sm:size-[128px]">
              <span className="absolute inset-0 animate-spin rounded-full border-[4.5px] border-[#1594e6]/25 border-t-[#ffc61b] border-r-[#38bdf8]" />
              <img
                src={headerLogo || DEFAULT_HEADER_LOGO}
                alt="Logo"
                className="relative z-10 size-[68px] rounded-lg object-contain drop-shadow-[0_3px_8px_rgba(0,0,0,0.5)] sm:size-[76px]"
              />
            </div>
            <div className="leading-tight">
              <p className="text-[17px] font-bold tracking-wide text-[#f5f8ff] sm:text-[19px]">Memuat data...</p>
              <p className="mt-1 text-[12.5px] font-medium text-[#9dd4ff] sm:text-[13.5px]">
                {HEADER_TITLE} · {HEADER_SUBTITLE}
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {/* Header — identitas, navigasi Satu Peta, status, waktu, profil (2:3) */}
      <header
        className="relative z-[1100] flex min-h-[56px] shrink-0 flex-wrap items-center gap-2 bg-gradient-to-b from-[#041330] to-[#061b40] px-3 py-1.5 xl:px-4 2xl:min-h-[68px] 2xl:gap-3 2xl:px-5 2xl:py-2"
        data-node-id="2:3"
      >
        <img
          src="/figma-tmc/b1f333680887691a.svg"
          alt=""
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-90"
        />

          <div className="relative z-10 flex min-w-0 flex-wrap items-center gap-2.5 2xl:gap-4">
            <div className="flex min-w-0 items-center gap-2 2xl:gap-3">
              {headerLogo ? (
                <img
                  src={headerLogo}
                  alt="Logo"
                  className="h-[38px] w-auto max-w-[120px] shrink-0 rounded-md object-contain xl:h-[44px] 2xl:h-[52px] 2xl:max-w-[160px]"
                />
              ) : null}
              <div className="min-w-0 leading-tight">
                <h1 className="truncate text-base font-bold tracking-wide text-[#f5f8ff] xl:text-lg 2xl:text-2xl">
                  {HEADER_TITLE}
                </h1>
                <p className="truncate text-[11px] font-medium text-[#9dd4ff] xl:text-xs 2xl:text-sm">
                  {HEADER_SUBTITLE}
                </p>
              </div>
            </div>

            {/* Filter Provinsi & Kab/Kota */}
            <FilterBar
              poldaName={provinsiName}
              polresName={kabName}
              openFilter={openFilter}
              daerahList={
                lockProvince
                  ? [{ id_daerah: activePoldaId, namadaerah: provinsiName }]
                  : provinsiOptions.map((row) => ({
                    id_daerah: row.id_polda,
                    namadaerah: row.provinsi || row.nama_polda,
                  }))
              }
              polresOptions={
                lockRegency
                  ? [{ id_wilayah: activePolresId, namawilayah: kabName }]
                  : kabOptions.map((row) => ({
                    id_wilayah: row.id_polres,
                    namawilayah: row.kabupaten_kota || row.nama_polres,
                  }))
              }
              onToggle={(which) => setOpenFilter((current) => (current === which ? null : which))}
              onPolda={(id) => {
                if (lockProvince) return;
                setPoldaId(id);
                setPolresId('semua');
                setOpenFilter(null);
              }}
              onPolres={(id) => {
                if (lockRegency) return;
                setPolresId(id);
                setOpenFilter(null);
              }}
              lockProvince={lockProvince}
              lockRegency={lockRegency}
            />
          </div>

        <div className="relative z-10 ml-auto flex flex-wrap items-center justify-end gap-1.5 2xl:gap-2">
          {/* Tab Navigasi (hanya tampil bila user punya lebih dari 1 tab) */}
          {navTabs.length > 1 ? (
            <nav
              aria-label="Navigasi utama"
              className="flex max-w-full flex-wrap items-center justify-center gap-0.5 rounded-xl border border-[#0c4892] bg-[#041531] p-0.5 sm:min-h-[36px] sm:flex-nowrap sm:rounded-full 2xl:min-h-[40px]"
            >
              {navTabs.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setActiveTab(tab.id)}
                    className={`min-h-[44px] whitespace-nowrap rounded-full px-2.5 text-[12px] transition lg:min-h-[32px] 2xl:min-h-[36px] 2xl:px-3.5 2xl:text-[13.5px] ${active
                      ? 'bg-gradient-to-b from-[#ffe270] to-[#ffb800] font-bold text-[#111920]'
                      : 'font-medium text-[#e8f2ff] hover:bg-white/10'
                      }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </nav>
          ) : null}

          {/* Cuaca Wilayah + Toggle Mode Prediksi Cuaca BMKG (tergabung 1 pill agar header ringkas) */}
          <button
            type="button"
            onClick={() => {
              setWeatherMode((v) => !v);
              if (activeTab !== 'peta') setActiveTab('peta');
            }}
            aria-pressed={weatherMode}
            title={
              weather
                ? `Cuaca ${areaShort}: ${weatherMeta(weather.code).label} (${weather.temp}°C), klik untuk mode prediksi cuaca BMKG`
                : 'Aktifkan/nonaktifkan mode prediksi cuaca seperti BMKG'
            }
            className={`flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[11.5px] transition lg:min-h-[36px] 2xl:min-h-[40px] 2xl:gap-2 2xl:px-3 2xl:text-[12.5px] ${weatherMode
              ? 'border-[#38bdf8] bg-[#0369a1] text-white'
              : 'border-[#0c4892] bg-[#041531] text-[#f5f8ff] hover:border-[#38bdf8]'
              }`}
          >
            <span className="text-[15px] leading-none 2xl:text-[16px]">{weather ? weatherMeta(weather.code).icon : '🌦️'}</span>
            <div className="leading-tight text-left">
              <p className={`whitespace-nowrap font-bold ${weatherMode ? 'text-white' : 'text-[#ffc61b]'}`}>
                {weather ? `${weather.temp}°C · ${weatherMeta(weather.code).label}` : 'Cuaca BMKG'}
              </p>
              <p className={`hidden max-w-[125px] truncate text-[10px] 2xl:block ${weatherMode ? 'text-sky-100' : 'text-[#9dd4ff]'}`}>
                {weatherMode ? 'Klik pin untuk detail' : `BMKG · ${areaShort}`}
              </p>
            </div>
          </button>

          {/* Jam Real-Time WIB */}
          <WibClockPill />

            {isSuperAdmin ? (
              <div className="relative z-[1150] flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setFontMenuOpen((v) => !v);
                    setProfileMenuOpen(false);
                  }}
                  aria-label="Pengaturan Header & Logo (SuperAdmin)"
                  aria-expanded={fontMenuOpen}
                  title="Pengaturan Header & Logo (SuperAdmin)"
                  className={`flex min-h-[44px] items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-bold transition lg:min-h-[36px] 2xl:min-h-[40px] 2xl:px-3 2xl:text-[12.5px] ${fontMenuOpen
                    ? 'border-[#ffc61b] bg-[#ffc61b]/20 text-[#ffc61b]'
                    : 'border-[#0c4892] bg-[#041531] text-[#f5f8ff] hover:border-[#ffc61b]'
                    }`}
                >
                  <svg viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="3" />
                    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                  </svg>
                  <span className="hidden 2xl:inline">Header</span>
                </button>
                {fontMenuOpen ? (
                  <div className="absolute right-0 top-[46px] z-[1200] max-h-[calc(100dvh-90px)] w-[min(256px,calc(100vw-24px))] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-3 text-slate-900 shadow-2xl">
                    <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Logo Header (SuperAdmin)
                    </p>
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center gap-1.5">
                        <label className="flex-1 cursor-pointer rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-center text-[11.5px] font-semibold text-slate-700 hover:bg-slate-100">
                          Upload Logo
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              const reader = new FileReader();
                              reader.onload = () => {
                                if (typeof reader.result === 'string') {
                                  const dataUrl = reader.result;
                                  setHeaderLogo(dataUrl);
                                  setHeaderError('');
                                  void api
                                    .saveHeaderSettings({
                                      title: HEADER_TITLE,
                                      subtitle: HEADER_SUBTITLE,
                                      logo: dataUrl,
                                    })
                                    .catch((err) => {
                                      setHeaderError(err instanceof Error ? err.message : 'Gagal menyimpan logo.');
                                    });
                                }
                              };
                              reader.readAsDataURL(file);
                            }}
                          />
                        </label>
                        {headerLogo && headerLogo !== DEFAULT_HEADER_LOGO ? (
                          <button
                            type="button"
                            onClick={() => {
                              setHeaderLogo(DEFAULT_HEADER_LOGO);
                              void api.saveHeaderSettings({
                                title: HEADER_TITLE,
                                subtitle: HEADER_SUBTITLE,
                                logo: '',
                              });
                            }}
                            className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11.5px] font-semibold text-red-600 hover:bg-red-100"
                          >
                            Reset
                          </button>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setHeaderError('');
                          void api
                            .saveHeaderSettings({
                              title: HEADER_TITLE,
                              subtitle: HEADER_SUBTITLE,
                              logo: headerLogo,
                            })
                            .then(() => {
                              setHeaderSaved(true);
                              window.setTimeout(() => setHeaderSaved(false), 2000);
                            })
                            .catch((err) => {
                              setHeaderError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan header.');
                            });
                        }}
                        className="mt-0.5 w-full rounded-lg bg-[#1594e6] px-2.5 py-1.5 text-[12px] font-bold text-white transition hover:bg-[#0d7ec9]"
                      >
                        {headerSaved ? 'Tersimpan ✓' : 'Simpan Logo'}
                      </button>
                      {headerError ? (
                        <p role="alert" className="mt-1 text-[11px] font-semibold text-red-600">
                          {headerError}
                        </p>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

          {/* Profil Operator */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setProfileMenuOpen((v) => !v);
                setStatusMenuOpen(false);
              }}
              aria-expanded={profileMenuOpen}
              aria-label={`Menu profil ${currentUser.nama}`}
              className="flex min-h-[44px] items-center gap-2 rounded-full border border-[#0c4892] bg-[#041531] pl-1.5 pr-2.5 hover:border-[#198cda] lg:min-h-[38px] 2xl:min-h-[48px] 2xl:gap-2.5 2xl:pl-2 2xl:pr-3"
              data-node-id="2:35"
            >
              <div
                aria-hidden="true"
                className="flex size-[30px] shrink-0 items-center justify-center rounded-full border border-[#ffc61b]/60 bg-[#0b3b75] text-[12px] font-bold text-[#ffe270] 2xl:size-[38px] 2xl:text-[13.5px]"
              >
                {(currentUser.nama || 'OP')
                  .trim()
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((p) => p[0] || '')
                  .join('')
                  .toUpperCase() || 'OP'}
              </div>
              <div className="hidden text-left leading-tight xl:block">
                <p className="max-w-[95px] truncate text-[13px] font-bold text-[#f5f8ff] 2xl:max-w-[115px] 2xl:text-[15px]">{currentUser.nama}</p>
                <p className="text-[10.5px] text-[#bfd6f7] 2xl:text-[12px]">{currentUser.role}</p>
              </div>
              <img src="/figma-tmc/68114cd056608c62.svg" alt="" className="size-[14px]" />
            </button>

            {profileMenuOpen ? (
              <div
                className="absolute right-0 top-[56px] z-50 max-h-[calc(100dvh-90px)] w-[min(264px,calc(100vw-24px))] overflow-y-auto rounded-xl border border-[#1594e6] p-3 shadow-2xl"
                style={{ backgroundImage: PANEL_BG }}
              >
                <p className="text-[13px] font-bold text-white">{currentUser.nama}</p>
                <p className="text-[11px] text-[#9dd4ff]">
                  Role: {currentUser.role} · Level: {geo}
                </p>
                <div className="my-2 h-px bg-[#1594e6]/30" />
                <p className="mb-1.5 text-[10.5px] font-bold uppercase tracking-wider text-[#9dd4ff]">
                  Ukuran Font (Aa)
                </p>
                <div className="mb-2.5 grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: '100', label: 'Normal' },
                      { id: '112', label: 'Besar' },
                      { id: '125', label: 'Ekstra' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFontScale(opt.id)}
                      className={`rounded-lg px-2 py-1 text-[11.5px] font-semibold transition ${fontScale === opt.id
                        ? 'bg-[#1594e6] text-white'
                        : 'bg-white/10 text-[#e8f3ff] hover:bg-white/20'
                        }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <p className="mb-1.5 text-[10.5px] font-bold uppercase tracking-wider text-[#9dd4ff]">
                  Jenis Font
                </p>
                <div className="flex flex-col gap-1">
                  {[
                    { label: 'Roboto Condensed', value: "'Roboto Condensed', Roboto, sans-serif" },
                    { label: 'Inter / Modern', value: "'Inter', system-ui, sans-serif" },
                    { label: 'System Sans', value: 'system-ui, -apple-system, sans-serif' },
                    { label: 'Monospace', value: 'ui-monospace, SFMono-Regular, monospace' },
                  ].map((f) => (
                    <button
                      key={f.label}
                      type="button"
                      onClick={() => setFontFamily(f.value)}
                      style={{ fontFamily: f.value }}
                      className={`flex items-center justify-between rounded-lg px-2.5 py-1 text-left text-[12px] transition ${fontFamily === f.value
                        ? 'bg-[#1594e6] font-bold text-white'
                        : 'text-[#e8f3ff] hover:bg-white/10'
                        }`}
                    >
                      <span>{f.label}</span>
                      {fontFamily === f.value ? <span>✓</span> : null}
                    </button>
                  ))}
                </div>
                <div className="my-2 h-px bg-[#1594e6]/30" />
                <div className="flex flex-col gap-1">
                  {canManageUsers ? (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('users');
                        setProfileMenuOpen(false);
                      }}
                      className="rounded-lg px-2.5 py-1.5 text-left text-[12.5px] text-[#e8f3ff] hover:bg-white/10"
                    >
                      Buka User Management
                    </button>
                  ) : null}
                  {canManageRoles ? (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('roles');
                        setProfileMenuOpen(false);
                      }}
                      className="rounded-lg px-2.5 py-1.5 text-left text-[12.5px] text-[#e8f3ff] hover:bg-white/10"
                    >
                      Buka Manajemen Role
                    </button>
                  ) : null}
                  {!canManageUsers && adminUser ? (
                    <button
                      type="button"
                      onClick={() => {
                        switchCurrentUser(adminUser.id);
                        setProfileMenuOpen(false);
                      }}
                      className="rounded-lg bg-[#ffc61b] px-2.5 py-1.5 text-left text-[12.5px] font-bold text-[#09182a]"
                    >
                      Reset ke Super Admin
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      logout();
                    }}
                    className="rounded-lg border border-[#ff6b64]/50 bg-[#521622] px-2.5 py-1.5 text-left text-[12.5px] font-semibold text-[#ffb3af] hover:bg-[#701d2d]"
                  >
                    Keluar (Logout SSO)
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      <main className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {apiError ? (
        <div
          role="alert"
          className="mx-3 mt-1.5 flex items-center justify-between gap-2 rounded-lg border border-[#ff6b64]/70 bg-[#521622] px-3 py-1.5 text-[12px] text-[#ffd1ce]"
        >
          <span>{apiError}</span>
          <button
            type="button"
            onClick={() => setApiError(null)}
            className="min-h-[32px] shrink-0 rounded-md px-2 text-[11.5px] font-semibold text-[#ffe270] hover:bg-white/10"
          >
            Tutup
          </button>
        </div>
      ) : null}
      {activeTab === 'laporan' ? (
        <ExecutiveReportPanel
          areaLabel={areaShort}
          periodLabel={rangeLabel(rangeStart, rangeEnd)}
          timeWindow={timeWindow}
          cctvList={cctvList}
          countingRows={effectiveCountingRows}
          mapPins={mapPins}
          poldaList={poldaList}
          polresList={polresList}
          kpi={kpi}
        />
      ) : activeTab === 'cctv' ? (
        <CctvCrudPanel onLocateOnMap={locateCctvOnMap} />
      ) : activeTab === 'users' ? (
        <UserManagementPanel />
      ) : activeTab === 'roles' ? (
        <RoleManagementPanel />
      ) : (
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:overflow-hidden">
          {/* Row 2: Ringkasan Kendaraan + Rentang Waktu + Layar Penuh (2:4) */}
          <div
            className="grid shrink-0 grid-cols-1 gap-1.5 px-3 py-1.5 sm:grid-cols-2 lg:grid-cols-[repeat(4,minmax(0,1fr))_auto] 2xl:gap-2 2xl:py-2"
            data-node-id="2:4"
          >
            {/* Total Kendaraan */}
            <div className="flex min-h-[52px] min-w-0 items-center gap-2 rounded-[14px] border-[1.5px] border-[#169ce9] bg-gradient-to-b from-[#063675] to-[#031534] px-2.5 py-1 2xl:min-h-[62px] 2xl:gap-2.5 2xl:px-3 2xl:py-1.5">
              <div className="flex size-[36px] shrink-0 items-center justify-center rounded-[10px] bg-gradient-to-b from-[#1164c0] to-[#06234d] xl:size-[40px] 2xl:size-[46px]">
                <img src="/figma-tmc/d1c28761dff76186.svg" alt="" className="size-[22px] xl:size-[26px] 2xl:size-[32px]" />
              </div>
              <div className="min-w-0 flex-1 leading-tight">
                <p className="truncate text-[17px] font-bold tabular-nums text-[#f5f8ff] xl:text-[19px] 2xl:text-[23px]">{kpi.total}</p>
                <p className="truncate text-[11px] text-[#d7e8ff] xl:text-[12px] 2xl:text-[13.5px]">Total Kendaraan</p>
              </div>
              <span className={`shrink-0 whitespace-nowrap text-[12.5px] font-bold xl:text-[13.5px] 2xl:text-[16px] ${kpi.totalPct.up ? 'text-[#0ce772]' : 'text-[#ff6b64]'}`}>
                {kpi.totalPct.text}
              </span>
            </div>

            {/* Masuk (IN) */}
            <div className="flex min-h-[52px] min-w-0 items-center gap-2 rounded-[14px] border-[1.5px] border-[#0ce772] bg-gradient-to-b from-[#063d28] to-[#031534] px-2.5 py-1 2xl:min-h-[62px] 2xl:gap-2.5 2xl:px-3 2xl:py-1.5">
              <div className="flex size-[36px] shrink-0 items-center justify-center rounded-[10px] bg-gradient-to-b from-[#0c6b43] to-[#042419] xl:size-[40px] 2xl:size-[46px]">
                <img src="/figma-tmc/icon-in.png" alt="Masuk (IN)" className="size-[26px] rounded-md object-contain xl:size-[30px] 2xl:size-[36px]" />
              </div>
              <div className="min-w-0 flex-1 leading-tight">
                <p className="truncate text-[17px] font-bold tabular-nums text-[#f5f8ff] xl:text-[19px] 2xl:text-[23px]">{kpi.inVal}</p>
                <p className="truncate text-[11px] text-[#d7e8ff] xl:text-[12px] 2xl:text-[13.5px]">Masuk (IN)</p>
              </div>
              <span className={`shrink-0 whitespace-nowrap text-[12.5px] font-bold xl:text-[13.5px] 2xl:text-[16px] ${kpi.inPct.up ? 'text-[#0ce772]' : 'text-[#ff6b64]'}`}>
                {kpi.inPct.text}
              </span>
            </div>

            {/* Keluar (OUT) */}
            <div className="flex min-h-[52px] min-w-0 items-center gap-2 rounded-[14px] border-[1.5px] border-[#ff4d4f] bg-gradient-to-b from-[#3d1018] to-[#031534] px-2.5 py-1 2xl:min-h-[62px] 2xl:gap-2.5 2xl:px-3 2xl:py-1.5">
              <div className="flex size-[36px] shrink-0 items-center justify-center rounded-[10px] bg-gradient-to-b from-[#7a1c24] to-[#290b10] xl:size-[40px] 2xl:size-[46px]">
                <img src="/figma-tmc/icon-out.png" alt="Keluar (OUT)" className="size-[26px] rounded-md object-contain xl:size-[30px] 2xl:size-[36px]" />
              </div>
              <div className="min-w-0 flex-1 leading-tight">
                <p className="truncate text-[17px] font-bold tabular-nums text-[#f5f8ff] xl:text-[19px] 2xl:text-[23px]">{kpi.outVal}</p>
                <p className="truncate text-[11px] text-[#d7e8ff] xl:text-[12px] 2xl:text-[13.5px]">Keluar (OUT)</p>
              </div>
              <span className={`shrink-0 whitespace-nowrap text-[12.5px] font-bold xl:text-[13.5px] 2xl:text-[16px] ${kpi.outPct.up ? 'text-[#0ce772]' : 'text-[#ff6b64]'}`}>
                {kpi.outPct.text}
              </span>
            </div>

            {/* Kendaraan/Menit */}
            <div className="flex min-h-[52px] min-w-0 items-center gap-2 rounded-[14px] border-[1.5px] border-[#169ce9] bg-gradient-to-b from-[#063675] to-[#031534] px-2.5 py-1 2xl:min-h-[62px] 2xl:gap-2.5 2xl:px-3 2xl:py-1.5">
              <div className="flex size-[36px] shrink-0 items-center justify-center rounded-[10px] bg-gradient-to-b from-[#1164c0] to-[#06234d] xl:size-[40px] 2xl:size-[46px]">
                <img src="/figma-tmc/de0926b9252f8c66.svg" alt="" className="size-[22px] xl:size-[26px] 2xl:size-[32px]" />
              </div>
              <div className="min-w-0 flex-1 leading-tight">
                <p className="truncate text-[17px] font-bold tabular-nums text-[#f5f8ff] xl:text-[19px] 2xl:text-[23px]">{kpi.perMin}</p>
                <p className="truncate text-[11px] text-[#d7e8ff] xl:text-[12px] 2xl:text-[13.5px]">Kendaraan/Menit</p>
              </div>
              <span className={`shrink-0 whitespace-nowrap text-[12.5px] font-bold xl:text-[13.5px] 2xl:text-[16px] ${kpi.perMinPct.up ? 'text-[#0ce772]' : 'text-[#ff6b64]'}`}>
                {kpi.perMinPct.text}
              </span>
            </div>

            {/* Pilih salah satu: Tanggal ATAU Filter Periode (Harian / Bulanan / Tahunan) + Layar penuh */}
            <div className="flex flex-wrap items-center justify-end gap-1 sm:col-span-2 lg:col-span-1 lg:flex-nowrap">
              <DateRangeControl
                active={filterMode === 'tanggal'}
                start={rangeStart}
                end={rangeEnd}
                onChange={(start, end) => {
                  setRangeStart(start);
                  setRangeEnd(end);
                  setFilterMode('tanggal');
                }}
              />
              <div className="relative flex items-center">
                <svg
                  viewBox="0 0 24 24"
                  className={`pointer-events-none absolute left-2.5 size-3.5 ${filterMode === 'periode' ? 'text-[#111920]' : 'text-[#9dd4ff]'}`}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
                </svg>
                <select
                  value={filterMode === 'periode' ? timeWindow : ''}
                  onChange={(e) => {
                    const val = e.target.value as TimeWindowId | '';
                    if (!val) return;
                    setTimeWindow(val);
                    setFilterMode('periode');
                  }}
                  aria-label="Filter periode waktu"
                  className={`min-h-[44px] cursor-pointer appearance-none rounded-xl border pl-7 pr-6 text-[12px] font-bold shadow-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f7ca17] lg:min-h-[38px] 2xl:min-h-[44px] 2xl:pl-8 2xl:pr-7 2xl:text-[13px] ${
                    filterMode === 'periode'
                      ? 'border-[#ffd84d] bg-gradient-to-b from-[#ffe270] to-[#ffb800] text-[#111920] hover:brightness-105'
                      : 'border-[#0c4892] bg-[#041531] text-[#9dd4ff] hover:border-[#198cda]'
                  }`}
                >
                  {filterMode !== 'periode' ? (
                    <option value="" className="bg-[#04183a] text-[#9dd4ff]">
                      Periode
                    </option>
                  ) : null}
                  {TIME_WINDOWS.map((win) => (
                    <option key={win.id} value={win.id} className="bg-[#04183a] text-[#f4f8ff]">
                      {win.label}
                    </option>
                  ))}
                </select>
                <span className={`pointer-events-none absolute right-2 text-[10px] ${filterMode === 'periode' ? 'text-[#111920]' : 'text-[#9dd4ff]'}`}>▾</span>
              </div>
              <button
                type="button"
                onClick={toggleMapFull}
                title={mapFull ? 'Keluar layar penuh' : 'Layar penuh'}
                aria-label={mapFull ? 'Keluar layar penuh' : 'Layar penuh'}
                aria-pressed={mapFull}
                className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-[#198cda] bg-[#051d43] hover:bg-[#0b2c63] lg:size-[38px] lg:min-h-0 lg:min-w-0 2xl:size-[44px]"
              >
                <img src="/figma-tmc/ff0d4eaac47de269.svg" alt="" className="size-[19px] 2xl:size-[22px]" />
              </button>
            </div>
          </div>

          {/* Row 3: Peta Utama + Legenda + Panel Pantauan Langsung (2:5) */}
          <div className="flex min-h-0 shrink-0 flex-col gap-2 px-3 pb-1.5 lg:flex-1 lg:flex-row lg:overflow-hidden" data-node-id="2:5">
            {/* Map Container — tetap menggunakan CommandOsmMap */}
            <div
              className={
                mapFull
                  ? 'fixed inset-0 z-[1300] overflow-hidden bg-[#041531]'
                  : 'relative h-[340px] min-w-0 shrink-0 overflow-hidden rounded-[14px] border border-[#0a69b5]/80 bg-[#041531] sm:h-[400px] lg:h-auto lg:min-h-0 lg:flex-1 lg:shrink'
              }
            >
              {mapFull ? (
                <button
                  type="button"
                  onClick={toggleMapFull}
                  className="absolute right-3 top-3 z-[700] flex items-center gap-1.5 rounded-xl border border-[#198cda] bg-[#051d43]/95 px-3 py-2 text-[13px] font-bold text-[#f5f8ff] shadow-xl backdrop-blur-sm hover:bg-[#0b2c63]"
                >
                  ✕ Tutup Peta Penuh
                </button>
              ) : null}
              <CommandOsmMap
                ref={mapHandle}
                poldaId={activePoldaId === 'semua' ? '' : activePoldaId}
                polresId={activePolresId === 'semua' ? '' : activePolresId}
                riskByProvince={riskByProvince}
                pins={combinedMapPins}
                layers={layers}
                showBoundaryFill={showBoundaryFill}
                onMoveCctv={canEditCctv ? updateCctvPoint : undefined}
                onSelectPin={(pin) => {
                  if (pin.kind === 'cctv' && pin.title.trim()) {
                    setSelectedMapCctvName(pin.title.trim());
                  }
                }}
                basemap={mapBasemap}
              />

              {/* Toolbar Peta (Batas Wilayah & Basemap) */}
              <div
                className={`pointer-events-auto absolute left-[60px] right-3 top-3 z-[640] flex flex-wrap items-center justify-between gap-2 sm:left-[66px] ${mapFull ? 'pt-[48px] sm:pr-[165px] sm:pt-0' : ''
                  }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowBoundaryFill((v) => !v)}
                    className={`flex size-[38px] shrink-0 items-center justify-center rounded-[10px] border shadow-lg backdrop-blur-sm transition ${showBoundaryFill
                      ? 'border-[#198cda] bg-[#0b3a70]/95 text-[#0ce772]'
                      : 'border-[#0b70b9] bg-[#041531]/95 text-[#9dd4ff] hover:border-[#198cda]'
                      }`}
                    title={showBoundaryFill ? 'Sembunyikan warna batas wilayah' : 'Tampilkan warna batas wilayah'}
                    aria-label={showBoundaryFill ? 'Sembunyikan warna batas wilayah' : 'Tampilkan warna batas wilayah'}
                  >
                    <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polygon points="12 2 2 7 12 12 22 7 12 2" />
                      <polyline points="2 17 12 22 22 17" />
                      <polyline points="2 12 12 17 22 12" />
                    </svg>
                  </button>
                  {selectedMapCctvName ? (
                    <button
                      type="button"
                      onClick={() => setSelectedMapCctvName('')}
                      title="Reset filter CCTV ke seluruh wilayah"
                      className="flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#ffc61b]/70 bg-[#041531] px-2.5 text-[11.5px] font-bold text-[#ffd86b] shadow-lg hover:bg-[#0b2c63] lg:min-h-[38px]"
                    >
                      <span className="max-w-[200px] truncate">CCTV: {selectedMapCctvName}</span>
                      <span>✕</span>
                    </button>
                  ) : null}
                </div>

                <div className="flex min-h-[44px] items-center overflow-hidden rounded-lg border border-[#0b70b9] bg-[#041531] shadow-lg lg:min-h-[38px]">
                  {MAP_MODES.map((m, idx) => (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={mapBasemap === m.id}
                      onClick={() => setMapBasemap(m.id)}
                      className={`min-h-[44px] px-2.5 py-1.5 text-[12px] font-bold transition lg:min-h-[38px] ${idx ? 'border-l border-[#0b70b9]/50' : ''
                        } ${mapBasemap === m.id
                          ? 'bg-[#ffc61b] text-[#09182a]'
                          : 'text-[#d7e9ff] hover:bg-white/10'
                        }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Left vertical map buttons matching Figma (Zoom +, Zoom -, Recenter, Layers) */}
              <div className="pointer-events-auto absolute left-3 top-3 z-[640] flex flex-col gap-1.5">
                {[
                  { icon: '/figma-tmc/23eb002c86c6cf11.svg', label: 'Perbesar', onClick: () => mapHandle.current?.zoomIn() },
                  { icon: '/figma-tmc/da1d67ae687bad78.svg', label: 'Perkecil', onClick: () => mapHandle.current?.zoomOut() },
                  { icon: '/figma-tmc/cdb2a93156bcdc94.svg', label: 'Pusatkan peta', onClick: () => mapHandle.current?.reset() },
                  { icon: '/figma-tmc/39a27df88399f2a3.svg', label: 'Layer peta', onClick: () => setShowLayers((v) => !v), active: showLayers },
                ].map((btn) => (
                  <button
                    key={btn.label}
                    type="button"
                    aria-label={btn.label}
                    aria-pressed={btn.active}
                    title={btn.label}
                    onClick={btn.onClick}
                    className={`flex size-[44px] items-center justify-center rounded-xl border border-[#0b70b9] transition ${btn.active ? 'bg-[#0c3f7a]' : 'bg-[#041531]/95 hover:bg-[#082450]'
                      }`}
                  >
                    <img src={btn.icon} alt="" className="size-[24px]" />
                  </button>
                ))}
              </div>

              {/* Floating Layer Checklist Panel */}
              {showLayers ? (
                <div
                  className="pointer-events-auto absolute left-[60px] top-[64px] z-[650] max-h-[calc(100%-76px)] w-[min(230px,calc(100%-74px))] overflow-y-auto rounded-[13px] border border-[#1594e6] p-3 shadow-2xl sm:left-[66px]"
                  style={{ backgroundImage: PANEL_BG }}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <Icon file="layer.svg" className="size-[16px]" />
                      <p className="text-[14px] font-bold">Layer Peta</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowLayers(false)}
                      className="min-h-[44px] min-w-[44px] rounded-lg px-2 text-[12px] font-medium text-[#9ec5e8] hover:bg-white/10 hover:text-white lg:min-h-[28px] lg:min-w-0"
                    >
                      Tutup
                    </button>
                  </div>
                  <div className="my-1.5 h-px w-full bg-[#5784af]/60" />
                  <div className="flex flex-col gap-1">
                    <LayerToggle
                      label="Peta CCTV"
                      on={trafficPicked === 2}
                      mixed={trafficPicked === 1}
                      onClick={() => {
                        const next = trafficPicked !== 2;
                        setLayers((prev) => ({ ...prev, streaming: next, traffic: next }));
                      }}
                    />
                    <LayerToggle
                      nested
                      label="CCTV Streaming"
                      on={layers.streaming}
                      onClick={() => setLayers((prev) => ({ ...prev, streaming: !prev.streaming }))}
                    />
                    <LayerToggle
                      nested
                      label="CCTV Traffic"
                      on={layers.traffic}
                      onClick={() => setLayers((prev) => ({ ...prev, traffic: !prev.traffic }))}
                    />
                    <LayerToggle
                      label="Peta Obvit"
                      on={layers.obvit}
                      onClick={() => setLayers((prev) => ({ ...prev, obvit: !prev.obvit }))}
                    />
                    <LayerToggle
                      label="Peta Tempat Ibadah"
                      on={layers.ibadah}
                      onClick={() => setLayers((prev) => ({ ...prev, ibadah: !prev.ibadah }))}
                    />
                    <LayerToggle
                      label="Peta Tempat Wisata"
                      on={layers.wisata}
                      onClick={() => setLayers((prev) => ({ ...prev, wisata: !prev.wisata }))}
                    />
                    <LayerToggle
                      label="Peta Gangguan"
                      on={gangguanPicked === GANGGUAN_LAYERS.length}
                      mixed={gangguanPicked > 0 && gangguanPicked < GANGGUAN_LAYERS.length}
                      onClick={() => {
                        const next = gangguanPicked !== GANGGUAN_LAYERS.length;
                        setLayers((prev) => ({
                          ...prev,
                          laka: next,
                          langgar: next,
                          perlambatan: next,
                          pidana: next,
                          blackspot: next,
                          troublespot: next,
                          bencana: next,
                        }));
                      }}
                    />
                    {GANGGUAN_LAYERS.map((layer) => (
                      <LayerToggle
                        key={layer.id}
                        nested
                        iconUrl={gangguanPinIcon(layer.id)}
                        label={layer.label}
                        on={layers[layer.id]}
                        onClick={() => setLayers((prev) => ({ ...prev, [layer.id]: !prev[layer.id] }))}
                      />
                    ))}
                  </div>
                  <div className="my-1.5 h-px w-full bg-[#5784af]/60" />
                  <div className="grid grid-cols-2 gap-1 text-[11px]">
                    <span className="text-[#7ef3ff]">Traffic: {trafficCctvPins.length}</span>
                    <span className="text-[#f87171]">Obvit: {categoryItems.obvit.length}</span>
                    <span className="text-[#4ade80]">Ibadah: {categoryItems.ibadah.length}</span>
                    <span className="text-[#c084fc]">Wisata: {categoryItems.wisata.length}</span>
                    <span className="text-[#ffca45]">Gangguan: {mapPins.filter((p) => p.kind === 'opsdal').length}</span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {(['tinggi', 'sedang', 'rendah', 'aman'] as Risk[]).map((risk) => (
                      <div key={risk} className="flex items-center gap-1 text-[11px] capitalize">
                        <span className="h-2.5 w-3.5 rounded-sm" style={{ background: RISK_COLOR[risk] }} />
                        <span>{risk}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>

            {/* Panel Pantauan Langsung (CCTV Live & Top Volume) */}
            <TrafficMonitorSidePanel
              cctvList={cctvList}
              countingRows={effectiveCountingRows}
              smTopVolume={smTraffic?.top_volume}
              selectedCctvId={selectedCctvId}
              onSelectCctv={locateCctvOnMap}
            />
          </div>

          {/* Row 4: Analitik Lalu Lintas — Node 2:6 */}
          <TrafficAnalyticsRow
            timeWindow={timeWindow}
            onChangeTimeWindow={(w) => {
              setTimeWindow(w);
              setFilterMode('periode');
            }}
            activeCctvCount={trafficCctvPins.length}
            trafficPins={trafficCctvPins}
            countingRows={effectiveCountingRows}
            countingTicks={countingTicks}
            trendPoints={smTraffic?.trend}
            smClassification={smTraffic?.classification}
            smSummary={smTraffic?.summary}
            comparisonBadges={{
              label: smTraffic?.comparison?.label || smGangguan?.comparison?.label || smObjekStrategis?.comparison?.label || '',
              traffic: smTraffic?.summary?.pct_change?.total,
              obvit: smObjekStrategis?.summary?.pct_change?.obvit,
              ibadah: smObjekStrategis?.summary?.pct_change?.ibadah,
              wisata: smObjekStrategis?.summary?.pct_change?.wisata,
              gangguan: smGangguan?.summary?.pct_change?.total,
            }}
            categoryItems={categoryItems}
            mapPoldaId={activePoldaId === 'semua' ? '' : activePoldaId}
            mapPolresId={activePolresId === 'semua' ? '' : activePolresId}
            riskByProvince={riskByProvince}
            mapBasemap={mapBasemap}
            rangeStart={rangeStart}
            rangeEnd={rangeEnd}
            aleshaUser={{
              id: currentUser.id,
              name: currentUser.nama,
              role: currentUser.role,
              level: lockRegency ? 'Polres' : lockProvince ? 'Polda' : 'Nasional',
              polda: matchedPolda?.provinsi || matchedPolda?.nama_polda || (apiProvinsiParam || ''),
              polres: matchedPolres?.kabupaten_kota || matchedPolres?.nama_polres || (apiKabKotaParam || ''),
            }}
            aleshaFilters={{
              provinsi: matchedPolda?.provinsi || matchedPolda?.nama_polda || 'Nasional',
              kab_kota: matchedPolres?.kabupaten_kota || matchedPolres?.nama_polres || 'Semua',
              time_window: timeWindow,
              start_date: rangeStart,
              end_date: rangeEnd,
            }}
            gangguanCounts={{
              laka: smGangguan?.breakdown?.laka ?? mapPins.filter((p) => p.kind === 'opsdal' && p.layer === 'laka').length,
              langgar: smGangguan?.breakdown?.langgar ?? mapPins.filter((p) => p.kind === 'opsdal' && p.layer === 'langgar').length,
              perlambatan: smGangguan?.breakdown?.perlambatan ?? mapPins.filter((p) => p.kind === 'opsdal' && p.layer === 'perlambatan').length,
              pidana: smGangguan?.breakdown?.pidana ?? mapPins.filter((p) => p.kind === 'opsdal' && p.layer === 'pidana').length,
              blackspot: smGangguan?.breakdown?.blackspot ?? mapPins.filter((p) => p.kind === 'opsdal' && p.layer === 'blackspot').length,
              troublespot: smGangguan?.breakdown?.troublespot ?? mapPins.filter((p) => p.kind === 'opsdal' && p.layer === 'troublespot').length,
              bencana: smGangguan?.breakdown?.bencana ?? mapPins.filter((p) => p.kind === 'opsdal' && p.layer === 'bencana').length,
            }}
          />
        </div>
      )}
      </main>

      {/* Alesha Dual Mode (Chat & Kiosk) di Pojok Kanan Bawah Peta Utama */}
      {activeTab === 'peta' && (
        <AleshaSatuPetaWidget
          mode="dual"
          viewMode="main_map"
          selectedPoint={
            selectedMapCctvName
              ? (() => {
                  const pin = trafficCctvPins.find(
                    (p) => p.title.toLowerCase() === selectedMapCctvName.toLowerCase(),
                  );
                  if (!pin) return null;
                  return {
                    id: pin.id,
                    name: pin.title,
                    category: 'traffic_cctv',
                    subLabel: pin.kicker || 'CCTV Traffic',
                    road: pin.place || pin.title,
                    area: pin.place || '',
                    lat: pin.lat,
                    lng: pin.lng,
                    status: pin.status || 'Online',
                    detail: pin.detail || '',
                    traffic_summary: smTraffic?.summary
                      ? {
                          total: Number(smTraffic.summary.total || 0),
                          in_total: Number(smTraffic.summary.in_total || 0),
                          out_total: Number(smTraffic.summary.out_total || 0),
                          motor: Number(smTraffic.classification?.motor || 0),
                          mobil: Number(smTraffic.classification?.mobil || smTraffic.classification?.minibus || 0),
                          truk: Number(smTraffic.classification?.truk || smTraffic.classification?.truck || 0),
                          bus: Number(smTraffic.classification?.bus || 0),
                        }
                      : undefined,
                  };
                })()
              : null
          }
          categoryItems={categoryItems}
          cctvPoints={trafficCctvPins.map((p) => ({
            id: p.id,
            name: p.title,
            lat: p.lat,
            lng: p.lng,
            area: p.place,
            status: p.status,
          }))}
          filters={{
            provinsi: matchedPolda?.provinsi || matchedPolda?.nama_polda || 'Nasional',
            kab_kota: matchedPolres?.kabupaten_kota || matchedPolres?.nama_polres || 'Semua',
            time_window: timeWindow,
            start_date: rangeStart,
            end_date: rangeEnd,
          }}
          dashboardTotals={{
            traffic_total: Number(smTraffic?.summary?.total || 0),
            traffic_in: Number(smTraffic?.summary?.in_total || 0),
            traffic_out: Number(smTraffic?.summary?.out_total || 0),
            motor: Number(smTraffic?.classification?.motor || 0),
            mobil: Number(smTraffic?.classification?.mobil || smTraffic?.classification?.minibus || 0),
            truk: Number(smTraffic?.classification?.truk || smTraffic?.classification?.truck || 0),
            bus: Number(smTraffic?.classification?.bus || 0),
            obvit: categoryItems.obvit.length,
            ibadah: categoryItems.ibadah.length,
            wisata: categoryItems.wisata.length,
            gangguan: categoryItems.gangguan.length,
          }}
          user={{
            id: currentUser.id,
            name: currentUser.nama,
            role: currentUser.role,
            level: lockRegency ? 'Polres' : lockProvince ? 'Polda' : 'Nasional',
            polda: matchedPolda?.provinsi || matchedPolda?.nama_polda || (apiProvinsiParam || ''),
            polres: matchedPolres?.kabupaten_kota || matchedPolres?.nama_polres || (apiKabKotaParam || ''),
          }}
        />
      )}

      {/* Footer — status jaringan & moto pelayanan (2:7) */}
      <footer
        className="relative flex min-h-[38px] shrink-0 flex-wrap items-center justify-between gap-2 overflow-hidden bg-[#03102e] px-3 py-1 sm:px-6 2xl:min-h-[48px] 2xl:py-1.5"
        data-node-id="2:7"
      >
        <div className="absolute inset-x-0 top-0 h-[2px] bg-[#ffbc1a]" />
        <img
          src="/figma-tmc/9060c30367cdaebd.svg"
          alt=""
          className="pointer-events-none absolute left-0 top-0 h-full w-auto"
        />

        <div className="relative z-10 flex flex-wrap items-center gap-x-4 gap-y-1 pl-2 sm:gap-6 sm:pl-6">
          <div className="flex items-center gap-2">
            <img src="/figma-tmc/4fe1198797974e31.svg" alt="" className="size-[22px]" />
            <span className="text-[14px] text-[#f5f8ff] sm:text-[15.5px]">{areaShort} - Indonesia</span>
          </div>
          <div className="h-[22px] w-px bg-[#ccd8f7]/70" />
          <div className="flex items-center gap-2">
            <img src="/figma-tmc/9fdabdce3cfd6365.svg" alt="" className="size-[24px]" />
            <span
              className={`text-[14px] sm:text-[15.5px] ${networkStatus === 'terputus'
                ? 'text-[#ff8a8a]'
                : networkStatus === 'lambat'
                  ? 'text-[#ffd875]'
                  : 'text-[#f5f8ff]'
                }`}
            >
              {networkStatus === 'terputus'
                ? 'Jaringan Terputus'
                : networkStatus === 'lambat'
                  ? 'Jaringan Lambat'
                  : 'Jaringan Stabil'}
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
};

function FilterBar({
  poldaName,
  polresName,
  openFilter,
  daerahList,
  polresOptions,
  onToggle,
  onPolda,
  onPolres,
  lockProvince = false,
  lockRegency = false,
}: {
  poldaName: string;
  polresName: string;
  openFilter: 'polda' | 'polres' | null;
  daerahList: { id_daerah: string; namadaerah: string }[];
  polresOptions: { id_wilayah: string; namawilayah: string }[];
  onToggle: (which: 'polda' | 'polres') => void;
  onPolda: (id: string) => void;
  onPolres: (id: string) => void;
  lockProvince?: boolean;
  lockRegency?: boolean;
}) {
  const provinceOpen = openFilter === 'polda' && !lockProvince;
  const regencyOpen = openFilter === 'polres' && !lockRegency;
  return (
    <div className="relative min-w-0 max-w-full shrink-0 sm:min-w-[180px] sm:max-w-[230px] xl:max-w-[260px] 2xl:max-w-[330px]">
      <div className="flex h-[36px] items-stretch overflow-hidden rounded-full border border-[#0c4892] bg-gradient-to-b from-[#071a3c] to-[#03122b] 2xl:h-[40px]">
        <FilterChip
          icon="shield.svg"
          label="PROVINSI"
          value={poldaName}
          locked={lockProvince}
          onClick={() => onToggle('polda')}
        />
        <div className="my-2 w-px bg-[#0c4892]" />
        <FilterChip
          icon="building.svg"
          label="KAB/KOTA"
          value={polresName}
          locked={lockRegency}
          onClick={() => onToggle('polres')}
        />
      </div>
      {provinceOpen || regencyOpen ? (
        <div
          className="absolute left-0 top-[48px] z-[1200] max-h-[260px] w-[min(260px,calc(100vw-24px))] overflow-y-auto rounded-xl border border-[#1594e6] p-1 shadow-2xl"
          style={{ backgroundImage: PANEL_BG }}
        >
          {(provinceOpen && !lockProvince) || (regencyOpen && !lockRegency) ? (
            <FilterOption label="Semua" onClick={() => (provinceOpen ? onPolda('semua') : onPolres('semua'))} />
          ) : null}
          {provinceOpen
            ? daerahList.map((row) => (
              <FilterOption key={row.id_daerah} label={row.namadaerah} onClick={() => onPolda(row.id_daerah)} />
            ))
            : polresOptions.map((row) => (
              <FilterOption key={row.id_wilayah} label={row.namawilayah} onClick={() => onPolres(row.id_wilayah)} />
            ))}
        </div>
      ) : null}
    </div>
  );
}

function FilterChip({
  icon,
  label,
  value,
  onClick,
  locked = false,
}: {
  icon: string;
  label: string;
  value: string;
  onClick: () => void;
  locked?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={locked ? undefined : onClick}
      disabled={locked}
      className={`flex h-full min-w-0 flex-1 items-center gap-2 px-2.5 text-left ${locked ? 'cursor-default' : ''}`}
    >
      <Icon file={icon} className="size-4 shrink-0" />
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block text-[9px] tracking-[0.4px] text-[#9dd4ff]">{label}</span>
        <span className="block truncate text-[13px] font-semibold text-[#f1f7ff]">{value}</span>
      </span>
      {locked ? null : <Icon file="filter-chevron.svg" className="size-3.5 shrink-0" />}
    </button>
  );
}

function FilterOption({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="block w-full truncate rounded-lg px-3 py-1.5 text-left text-[13px] font-medium hover:bg-white/10"
    >
      {label}
    </button>
  );
}

function WibClockPill() {
  const [nowTime, setNowTime] = useState(() => currentWibTime());

  useEffect(() => {
    const timer = window.setInterval(() => setNowTime(currentWibTime()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div
      className="flex h-[36px] shrink-0 items-center gap-1.5 rounded-full border border-[#38bdf8] bg-gradient-to-b from-[#0ea5e9] to-[#0369a1] px-3 text-white shadow-[0_0_12px_rgba(56,189,248,0.35)] 2xl:h-[40px]"
      title="Waktu Indonesia Barat (WIB)"
    >
      <svg
        viewBox="0 0 24 24"
        className="size-4 shrink-0 text-[#e0f2fe]"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="12" r="9" />
        <polyline points="12 7 12 12 15.5 14" />
      </svg>
      <span className="whitespace-nowrap text-[12px] font-bold tabular-nums text-white 2xl:text-[13.5px]">
        {nowTime}
      </span>
    </div>
  );
}

const RANGE_WEEKDAYS = ['Mg', 'Sn', 'Sl', 'Rb', 'Km', 'Jm', 'Sb'];

function DateRangeControl({
  active = true,
  start,
  end,
  onChange,
}: {
  active?: boolean;
  start: string;
  end: string;
  onChange: (start: string, end: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [cursor, setCursor] = useState(() => {
    const [year, month] = start.split('-').map(Number);
    return new Date(year || new Date().getFullYear(), (month || 1) - 1, 1);
  });
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [...Array(firstWeekday).fill(null), ...Array.from({ length: daysInMonth }, (_, index) => index + 1)];
  const { from, to } = orderedSpan(start, end);

  const pick = (iso: string) => {
    if (!draft) {
      setDraft(iso);
      onChange(iso, iso);
      return;
    }
    const nextStart = iso < draft ? iso : draft;
    const nextEnd = iso < draft ? draft : iso;
    setDraft('');
    onChange(nextStart, nextEnd);
    setOpen(false);
  };

  return (
    <div className="relative z-[1050] shrink-0" ref={boxRef} data-node-id="2:28">
      <button
        type="button"
        onClick={() => {
          setDraft('');
          setOpen((value) => !value);
        }}
        className={`flex h-[38px] cursor-pointer items-center gap-1 rounded-[12px] border px-2 shadow-sm transition 2xl:h-[44px] 2xl:gap-1.5 2xl:px-2.5 ${
          active
            ? 'border-[#ffd84d] bg-gradient-to-b from-[#ffe270] to-[#ffb800] text-[#111920] hover:brightness-105'
            : 'border-[#0c4892] bg-gradient-to-b from-[#071a3c] to-[#03122b] text-[#9dd4ff] hover:border-[#198cda]'
        }`}
        aria-label="Pilih rentang tanggal"
        aria-expanded={open}
      >
        <svg
          viewBox="0 0 24 24"
          className={`size-[15px] shrink-0 2xl:size-[17px] ${active ? 'text-[#111920]' : 'text-[#9dd4ff]'}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <line x1="16" y1="2" x2="16" y2="6" />
          <line x1="8" y1="2" x2="8" y2="6" />
          <line x1="3" y1="10" x2="21" y2="10" />
        </svg>
        <span className={`whitespace-nowrap text-[12px] font-bold 2xl:text-[13.5px] ${active ? 'text-[#111920]' : 'text-[#9dd4ff]'}`}>
          {active ? rangeDateLabel(start, end) : 'Tanggal'}
        </span>
        <span className={`text-[10px] font-bold ${active ? 'text-[#111920]' : 'text-[#9dd4ff]'}`}>▾</span>
      </button>
      {open ? (
        <div
          className="absolute right-0 top-[48px] z-[1200] max-h-[calc(100dvh-90px)] w-[min(280px,calc(100vw-24px))] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-3 text-slate-900 shadow-2xl"
        >
          <p className="mb-2 text-center text-[11px] font-medium text-slate-500">
            {draft ? 'Pilih tanggal akhir' : 'Pilih tanggal awal, lalu tanggal akhir'}
          </p>
          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              className="rounded-lg px-2 py-1 text-slate-700 hover:bg-slate-100"
              onClick={() => setCursor(new Date(year, month - 1, 1))}
              aria-label="Bulan sebelumnya"
            >
              ‹
            </button>
            <span className="text-xs font-bold text-slate-900">
              {MONTHS[month]} {year}
            </span>
            <button
              type="button"
              className="rounded-lg px-2 py-1 text-slate-700 hover:bg-slate-100"
              onClick={() => setCursor(new Date(year, month + 1, 1))}
              aria-label="Bulan berikutnya"
            >
              ›
            </button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-slate-500">
            {RANGE_WEEKDAYS.map((day) => (
              <span key={day}>{day}</span>
            ))}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {cells.map((day, index) => {
              if (!day) return <span key={`empty-${index}`} />;
              const iso = isoOf(year, month, day);
              const edge = iso === draft || (!draft && (iso === from || iso === to));
              const inside = !draft && from !== to && iso >= from && iso <= to;
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => pick(iso)}
                  className={`h-8 rounded-lg text-xs font-semibold ${edge
                    ? 'bg-[#1594e6] font-bold text-white'
                    : inside
                      ? 'bg-[#e0f2fe] text-[#0369a1]'
                      : 'text-slate-700 hover:bg-slate-100'
                    }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => {
              const today = todayIso();
              setDraft('');
              onChange(today, today);
              setCursor(new Date());
              setOpen(false);
            }}
            className="mt-2 w-full text-center text-[11px] font-semibold text-[#ffd84d] hover:text-white"
          >
            Hari ini
          </button>
        </div>
      ) : null}
    </div>
  );
}
