import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { api, getAuthToken, setAuthToken, type SmLiteUserRaw } from '../api/client';
import { INDONESIA_PROVINCES, INDONESIA_REGENCIES } from '../data/indonesiaRegion';
import { bpsDaerahFor, bpsWilayahFor, registerSotkMasterNames, stripKabupaten, stripPolda } from '../data/regionMaster';
import {
  flowFromSnapshot,
  mergeCountingRows,
  normalizeCountingPayload,
  totalsFromRows,
  trimTicks,
  type CountingTick,
} from '../utils/countingFlow';
import type {
  CctvItem,
  ContigencyItem,
  GangguanJalanItem,
  PatroliCctvItem,
  PoldaItem,
  PolresItem,
  RoleItem,
  UserItem,
} from '../types';

const STORAGE_KEYS = {
  users: 'satupeta_users_v1',
  roles: 'satupeta_roles_v1',
  cctv: 'satupeta_cctv_v1',
  activeUserId: 'satupeta_active_user_id_v1',
};

function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function readStored<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function writeStored<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Abaikan kuota / pembatasan storage
  }
}

const DEFAULT_POLDA: PoldaItem[] = INDONESIA_PROVINCES.map((prov) => ({
  id_polda: prov.id,
  kode_polda: prov.id,
  nama_polda: stripPolda(prov.name),
  provinsi: prov.name,
  lat: prov.latitude,
  lng: prov.longitude,
}));

const DEFAULT_POLRES: PolresItem[] = INDONESIA_REGENCIES.map((reg) => ({
  id_polres: reg.id,
  id_polda: reg.province_id,
  kode_polres: reg.id,
  nama_polres: stripKabupaten(reg.name),
  kabupaten_kota: reg.name,
  lat: reg.latitude,
  lng: reg.longitude,
}));

registerSotkMasterNames(DEFAULT_POLDA, DEFAULT_POLRES);

const DEFAULT_ROLES: RoleItem[] = [
  {
    id_role: 'role-superadmin',
    kode_role: 'SUPERADMIN',
    nama_role: 'Super Admin Pusat',
    level: 'nasional',
    deskripsi: 'Akses penuh nasional: Satu Peta, CRUD CCTV, User Management, dan Role.',
    permissions: ['peta:view', 'cctv:create', 'cctv:edit', 'cctv:delete', 'user:manage', 'role:manage'],
    is_system: true,
  },
  {
    id_role: 'role-admin-polda',
    kode_role: 'ADMIN_PROVINSI',
    nama_role: 'Admin Wilayah Provinsi',
    level: 'provinsi',
    deskripsi: 'Mengelola titik CCTV pada provinsi terdaftar tanpa manajemen role pusat.',
    permissions: ['peta:view', 'cctv:create', 'cctv:edit', 'cctv:delete'],
    is_system: true,
  },
  {
    id_role: 'role-operator-polres',
    kode_role: 'OPERATOR_KABKOTA',
    nama_role: 'Operator Kab/Kota',
    level: 'kab_kota',
    deskripsi: 'Input dan perbarui titik CCTV pada lingkup kab/kota.',
    permissions: ['peta:view', 'cctv:create', 'cctv:edit'],
  },
  {
    id_role: 'role-viewer',
    kode_role: 'VIEWER',
    nama_role: 'Pemantau Peta',
    level: 'nasional',
    deskripsi: 'Hanya melihat peta dan layer tanpa izin ubah data.',
    permissions: ['peta:view'],
  },
];

const DEFAULT_USERS: UserItem[] = [
  {
    id: 'usr-admin-01',
    username: 'admin.pusat',
    nama: 'Administrator Pusat',
    email: 'admin@satupeta.local',
    id_role: 'role-superadmin',
    role: 'SUPERADMIN',
    level: 'nasional',
    status: 'aktif',
    created_at: '2026-01-10',
  },
  {
    id: 'usr-jabar-01',
    username: 'admin.jabar',
    nama: 'Operator Provinsi Jabar',
    email: 'jabar@satupeta.local',
    id_role: 'role-admin-polda',
    role: 'ADMIN_PROVINSI',
    level: 'provinsi',
    daerah: '32',
    status: 'aktif',
    created_at: '2026-02-14',
  },
  {
    id: 'usr-jaksel-01',
    username: 'op.jaksel',
    nama: 'Petugas Jakarta Selatan',
    email: 'jaksel@satupeta.local',
    id_role: 'role-operator-polres',
    role: 'OPERATOR_KABKOTA',
    level: 'kab_kota',
    daerah: '31',
    wilayah: '3171',
    status: 'aktif',
    created_at: '2026-03-02',
  },
  {
    id: 'usr-viewer-01',
    username: 'viewer.nasional',
    nama: 'Pemantau Command Center',
    email: 'viewer@satupeta.local',
    id_role: 'role-viewer',
    role: 'VIEWER',
    level: 'nasional',
    status: 'aktif',
    created_at: '2026-03-18',
  },
];

const INITIAL_CCTV: CctvItem[] = [
  {
    id_datacctv: 'cam-jkt-01',
    id_daerah: '31',
    id_wilayah: '3173',
    nama_titik: 'CCTV Bundaran HI',
    fungsicctv: 'Streaming Pantauan',
    status_koneksi: 'Online',
    penempatan: 'Bundaran HI, Jakarta Pusat',
    lat: -6.1950,
    lng: 106.8230,
  },
  {
    id_datacctv: 'cam-jkt-02',
    id_daerah: '31',
    id_wilayah: '3171',
    nama_titik: 'CCTV Tol Dalam Kota Semanggi',
    fungsicctv: 'Data Traffic Counting',
    status_koneksi: 'Online',
    penempatan: 'Simpang Susun Semanggi, Jakarta Selatan',
    lat: -6.2215,
    lng: 106.8142,
  },
  {
    id_datacctv: 'cam-bdg-01',
    id_daerah: '32',
    id_wilayah: '3273',
    nama_titik: 'CCTV Gerbang Tol Pasteur',
    fungsicctv: 'Data Traffic ETLE',
    status_koneksi: 'Online',
    penempatan: 'Pasteur, Kota Bandung',
    lat: -6.8906,
    lng: 107.5835,
  },
  {
    id_datacctv: 'cam-smg-01',
    id_daerah: '33',
    id_wilayah: '3374',
    nama_titik: 'CCTV Simpang Lima Semarang',
    fungsicctv: 'Streaming Pantauan',
    status_koneksi: 'Offline',
    penempatan: 'Simpang Lima, Kota Semarang',
    lat: -6.9904,
    lng: 110.4229,
  },
  {
    id_datacctv: 'cam-sby-01',
    id_daerah: '35',
    id_wilayah: '3578',
    nama_titik: 'CCTV Bundaran Waru Surabaya',
    fungsicctv: 'Data Traffic Tol',
    status_koneksi: 'Online',
    penempatan: 'Bundaran Waru, Surabaya',
    lat: -7.3516,
    lng: 112.7289,
  },
  {
    id_datacctv: 'cam-dps-01',
    id_daerah: '51',
    id_wilayah: '5171',
    nama_titik: 'CCTV Simpang Dewa Ruci',
    fungsicctv: 'Streaming Pantauan',
    status_koneksi: 'Online',
    penempatan: 'Kuta / Denpasar, Bali',
    lat: -8.7224,
    lng: 115.1846,
  },
];

function buildInitialContigency(today: string): ContigencyItem[] {
  return [
    {
      id_contigency: 'ctg-01',
      tanggal: today,
      id_daerah: '32',
      id_wilayah: '3273',
      jeniscontigency: 'Kecelakaan Lalu Lintas',
      uraian: 'Laka lantas dua kendaraan di jalur arteri',
      lokasi: 'Jl. Soekarno Hatta, Bandung',
      status_opsdal: 'Penanganan',
      lat: -6.9428,
      lng: 107.6382,
    },
    {
      id_contigency: 'ctg-02',
      tanggal: today,
      id_daerah: '33',
      id_wilayah: '3374',
      jeniscontigency: 'Bencana Banjir / Genangan',
      uraian: 'Genangan air setinggi 30 cm di jalur pantura',
      lokasi: 'Jl. Kaligawe, Semarang',
      status_opsdal: 'Siaga',
      lat: -6.9562,
      lng: 110.4578,
    },
  ];
}

function buildInitialPatroli(today: string): PatroliCctvItem[] {
  return [
    {
      id_patrolicctv: 'ptr-01',
      tanggal: today,
      id_daerah: '31',
      id_wilayah: '3173',
      kategori_kejadian: 'Pelanggaran Lalu Lintas',
      peristiwa: 'Pelanggaran marka jalan dan contra flow',
      lokasi: 'Jl. MH Thamrin, Jakarta Pusat',
      tindak_lanjut: 'Teguran & Penindakan ETLE',
      lat: -6.1865,
      lng: 106.8235,
    },
  ];
}

function buildInitialGangguan(today: string): GangguanJalanItem[] {
  return [
    {
      id_datagangguan: 'ggn-01',
      tanggal_mulai: today,
      id_daerah: '35',
      id_wilayah: '3578',
      jenis_gangguan: 'Tindak Pidana Jalanan',
      faktor: 'Kriminalitas',
      penyebab: 'Laporan curanmor sekitar area parkir',
      dampak: 'Pengamanan jalur sekitar',
      namajalan: 'Jl. Ahmad Yani, Surabaya',
      status: 'Aktif',
      lat: -7.3195,
      lng: 112.7327,
    },
  ];
}

export type AuthStatus = 'checking' | 'authenticated' | 'unauthenticated';

export interface AppContextValue {
  authStatus: AuthStatus;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  currentUser: UserItem;
  userList: UserItem[];
  roleList: RoleItem[];
  poldaList: PoldaItem[];
  polresList: PolresItem[];
  cctvList: CctvItem[];
  contigencyList: ContigencyItem[];
  patroliCctvList: PatroliCctvItem[];
  gangguanJalanList: GangguanJalanItem[];
  poiSourceRows: Array<Record<string, unknown>>;
  countingRows: Array<Record<string, unknown>>;
  countingTicks: CountingTick[];
  trafikSummary: Record<string, unknown> | null;
  updateCctvPoint: (id: string, lat: number, lng: number) => Promise<boolean>;
  addCctv: (input: Omit<CctvItem, 'id_datacctv'>) => Promise<CctvItem>;
  updateCctv: (item: CctvItem) => Promise<boolean>;
  deleteCctv: (id: string) => Promise<boolean>;
  addUser: (input: Omit<UserItem, 'id' | 'created_at'>) => UserItem;
  updateUser: (item: UserItem) => void;
  deleteUser: (id: string) => boolean;
  switchCurrentUser: (id: string) => void;
  addRole: (input: Omit<RoleItem, 'id_role'>) => RoleItem;
  updateRole: (item: RoleItem) => void;
  deleteRole: (id_role: string) => boolean;
  setActiveModuleAndSubTab: (moduleName: string, subTab: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function mapSmLiteUser(raw: SmLiteUserRaw): UserItem {
  const roleName = String(raw.role_name || 'Operator').trim();
  const roleKey = roleName.toLowerCase().replace(/[\s_-]+/g, '');
  const emptyToken = (v?: string) => !v || /^(semua|all|0|00|null|-)$/i.test(v.trim());
  const rawWilayah = raw.wilayah ? String(raw.wilayah).trim() : '';
  const rawDaerah = raw.daerah ? String(raw.daerah).trim() : '';
  const rawWilayahName = raw.wilayah_name ? String(raw.wilayah_name).trim() : '';
  const rawDaerahName = raw.daerah_name ? String(raw.daerah_name).trim() : '';

  const wilayah = !emptyToken(rawWilayah)
    ? rawWilayah
    : rawWilayahName && !emptyToken(rawWilayahName)
      ? bpsWilayahFor(rawWilayahName) || rawWilayahName
      : undefined;
  const derivedProvinceFromWilayah = wilayah ? bpsWilayahFor(wilayah).slice(0, 2) : '';
  const daerah = !emptyToken(rawDaerah)
    ? rawDaerah
    : rawDaerahName && !emptyToken(rawDaerahName)
      ? bpsDaerahFor(rawDaerahName) || rawDaerahName
      : derivedProvinceFromWilayah || undefined;

  const hasWilayah = Boolean(wilayah && !emptyToken(wilayah));
  const hasDaerah = Boolean(daerah && !emptyToken(daerah));
  // Ikuti plafon role SM-Lite:
  // SuperAdmin / Executive1 → nasional | AdminPolda / Executive2 → provinsi | AdminPolres / Executive3 / Operator → kab_kota
  const level =
    /superadmin/.test(roleKey) || /^executive1$|^eksekutif1$/.test(roleKey)
      ? 'nasional'
      : /adminpolda/.test(roleKey) || /^executive2$|^eksekutif2$/.test(roleKey)
        ? 'provinsi'
        : /adminpolres|^operator/.test(roleKey) || /^executive3$|^eksekutif3$/.test(roleKey)
          ? hasWilayah
            ? 'kab_kota'
            : hasDaerah
              ? 'provinsi'
              : 'kab_kota'
          : hasWilayah
            ? 'kab_kota'
            : hasDaerah
              ? 'provinsi'
              : 'nasional';
  return {
    id: String(raw.id_usm || raw.username || 'sso-user'),
    username: String(raw.username || 'user'),
    nama: String(raw.nama || raw.username || 'Pengguna'),
    email: raw.email,
    role: roleName,
    level,
    daerah,
    wilayah,
    daerah_name: rawDaerahName || undefined,
    wilayah_name: rawWilayahName || undefined,
    status: raw.account_status === 'inactive' || raw.account_status === 'blocked' ? 'nonaktif' : 'aktif',
  };
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const today = useMemo(() => todayIso(), []);
  const [authStatus, setAuthStatus] = useState<AuthStatus>(() =>
    getAuthToken() ? 'checking' : 'unauthenticated',
  );
  const [ssoUser, setSsoUser] = useState<UserItem | null>(null);
  const [roleList, setRoleList] = useState<RoleItem[]>(() => {
    const saved = readStored<RoleItem[]>(STORAGE_KEYS.roles, DEFAULT_ROLES);
    return Array.isArray(saved) && saved.length > 0 ? saved : DEFAULT_ROLES;
  });
  const [userList, setUserList] = useState<UserItem[]>(() => {
    const saved = readStored<UserItem[]>(STORAGE_KEYS.users, DEFAULT_USERS);
    return Array.isArray(saved) && saved.length > 0 ? saved : DEFAULT_USERS;
  });
  const [activeUserId, setActiveUserId] = useState<string>(() =>
    readStored<string>(STORAGE_KEYS.activeUserId, DEFAULT_USERS[0].id),
  );
  const [poldaList, setPoldaList] = useState<PoldaItem[]>(DEFAULT_POLDA);
  const [polresList, setPolresList] = useState<PolresItem[]>(DEFAULT_POLRES);
  const [cctvList, setCctvList] = useState<CctvItem[]>([]);
  const [contigencyList, setContigencyList] = useState<ContigencyItem[]>([]);
  const [patroliCctvList, setPatroliCctvList] = useState<PatroliCctvItem[]>([]);
  const [gangguanJalanList, setGangguanJalanList] = useState<GangguanJalanItem[]>([]);
  const [poiSourceRows, setPoiSourceRows] = useState<Array<Record<string, unknown>>>([]);
  const [countingRows, setCountingRows] = useState<Array<Record<string, unknown>>>([]);
  const [countingTicks, setCountingTicks] = useState<CountingTick[]>([]);
  const [trafikSummary, setTrafikSummary] = useState<Record<string, unknown> | null>(null);
  const prevCountingRef = useRef<CountingTick | null>(null);
  const ticksRef = useRef<CountingTick[]>([]);
  const countingFetchRef = useRef(false);
  const lastTickFlushRef = useRef(0);

  const ingestCounting = useCallback((incoming: Array<Record<string, unknown>>, opts?: { baseline?: boolean }) => {
    if (!incoming.length) return;
    setCountingRows((prev) => {
      const merged = mergeCountingRows(prev, incoming);
      const snapshot = totalsFromRows(merged);
      snapshot.ts = Date.now();
      if (opts?.baseline || !prevCountingRef.current) {
        prevCountingRef.current = snapshot;
        return merged;
      }
      const flow = flowFromSnapshot(snapshot, prevCountingRef.current);
      prevCountingRef.current = snapshot;
      ticksRef.current = trimTicks([...ticksRef.current, flow]);
      const now = Date.now();
      if (now - lastTickFlushRef.current >= 200) {
        lastTickFlushRef.current = now;
        setCountingTicks(ticksRef.current.slice());
      }
      return merged;
    });
  }, []);

  const syncFromBootstrap = useCallback(async () => {
    const [data, counting, trafik] = await Promise.all([
      api.bootstrap(),
      api.cctvCounting(),
      api.dashboardTrafik(),
    ]);
    if (counting.length) ingestCounting(counting, { baseline: true });
    if (trafik) setTrafikSummary(trafik);
    if (!data) return;

    const nextPolda = Array.isArray(data.poldaList) && data.poldaList.length
      ? (data.poldaList as PoldaItem[])
      : DEFAULT_POLDA;
    const nextPolres = Array.isArray(data.polresList) && data.polresList.length
      ? (data.polresList as PolresItem[])
      : DEFAULT_POLRES;
    setPoldaList(nextPolda);
    setPolresList(nextPolres);
    registerSotkMasterNames(nextPolda, nextPolres);

    // Data CCTV peta sementara hanya diambil dari Indstream (SM-Lite dinonaktifkan dulu)
    if (Array.isArray(data.contigencyList)) setContigencyList(data.contigencyList as ContigencyItem[]);
    if (Array.isArray(data.patroliCctvList)) setPatroliCctvList(data.patroliCctvList as PatroliCctvItem[]);
    if (Array.isArray(data.gangguanJalanList)) setGangguanJalanList(data.gangguanJalanList as GangguanJalanItem[]);

    // Kumpulkan sumber data POI (Obvit, Tempat Ibadah, Tempat Wisata, Terminal, Faskes, Posyan) dari SM-Lite bootstrap
    const collectedPoi: Array<Record<string, unknown>> = [];
    const pushRows = (sourceTag: string, list: unknown) => {
      if (!Array.isArray(list)) return;
      for (const item of list) {
        if (item && typeof item === 'object') {
          collectedPoi.push({ ...(item as Record<string, unknown>), _poi_source: sourceTag });
        }
      }
    };
    pushRows('objek_wisata', data.objekWisataList);
    pushRows('tempatibadah', data.tempatIbadahList);
    pushRows('faskes', data.faskesList);
    pushRows('terminal', data.terminalList);
    pushRows('posyan', data.posyanList);
    if (data.masterReferensi && typeof data.masterReferensi === 'object') {
      const refMap = data.masterReferensi as Record<string, unknown>;
      for (const key of ['objek_wisata', 'tempatibadah', 'tempat_ibadah', 'data_terminal', 'terminal', 'data_faskes', 'faskes', 'obvit', 'objek_vital']) {
        pushRows(key, refMap[key]);
      }
    }
    setPoiSourceRows(collectedPoi);

    if (Array.isArray(data.usmList) && data.usmList.length) {
      setUserList((data.usmList as SmLiteUserRaw[]).map(mapSmLiteUser));
    }
  }, [ingestCounting]);

  useEffect(() => writeStored(STORAGE_KEYS.roles, roleList), [roleList]);
  useEffect(() => writeStored(STORAGE_KEYS.users, userList), [userList]);
  useEffect(() => writeStored(STORAGE_KEYS.activeUserId, activeUserId), [activeUserId]);
  useEffect(() => writeStored(STORAGE_KEYS.cctv, cctvList), [cctvList]);

  useEffect(() => {
    let stop = false;
    const restoreSso = async () => {
      if (!getAuthToken()) {
        if (!stop) setAuthStatus('unauthenticated');
        return;
      }
      try {
        const me = await api.me();
        if (stop) return;
        if (me) {
          const mapped = mapSmLiteUser(me);
          setSsoUser(mapped);
          setUserList((prev) => {
            const exists = prev.some((u) => u.id === mapped.id || u.username === mapped.username);
            return exists ? prev.map((u) => (u.username === mapped.username ? { ...u, ...mapped } : u)) : [mapped, ...prev];
          });
          setActiveUserId(mapped.id);
          setAuthStatus('authenticated');
          void syncFromBootstrap();
        } else {
          setAuthToken(null);
          setAuthStatus('unauthenticated');
        }
      } catch {
        if (!stop) {
          setAuthToken(null);
          setAuthStatus('unauthenticated');
        }
      }
    };
    void restoreSso();
    return () => {
      stop = true;
    };
  }, []);

  useEffect(() => {
    if (authStatus !== 'authenticated') return;
    const socketUrl = (import.meta.env.VITE_SOCKET_URL as string | undefined) || undefined;
    const socket: Socket = io(socketUrl, {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5,
    });
    const handleDashboard = () => {
      void syncFromBootstrap();
    };
    const pullCounting = () => {
      if (countingFetchRef.current) return;
      countingFetchRef.current = true;
      void api
        .cctvCounting()
        .then((counting) => {
          if (counting.length) ingestCounting(counting);
        })
        .finally(() => {
          countingFetchRef.current = false;
        });
    };
    const handleCounting = (payload?: unknown) => {
      const rows = normalizeCountingPayload(payload);
      if (rows?.length) ingestCounting(rows);
      else pullCounting();
    };
    socket.on('updateDashboard', handleDashboard);
    socket.on('sync:update', handleDashboard);
    socket.on('cctv:update', handleDashboard);
    socket.on('counting:update', handleCounting);
    socket.on('counting', handleCounting);
    const flushTimer = window.setInterval(() => {
      const next = ticksRef.current;
      setCountingTicks((prev) => {
        if (prev.length === next.length && prev[prev.length - 1]?.ts === next[next.length - 1]?.ts) return prev;
        return next.slice();
      });
    }, 1000);
    return () => {
      window.clearInterval(flushTimer);
      socket.off('updateDashboard', handleDashboard);
      socket.off('sync:update', handleDashboard);
      socket.off('cctv:update', handleDashboard);
      socket.off('counting:update', handleCounting);
      socket.off('counting', handleCounting);
      socket.disconnect();
    };
  }, [authStatus, ingestCounting, syncFromBootstrap]);

  const login = useCallback(async (username: string, password: string) => {
    const res = await api.login(username, password);
    setAuthToken(res.token);
    const mapped = mapSmLiteUser(res.user);
    setSsoUser(mapped);
    setUserList((prev) => {
      const exists = prev.some((u) => u.id === mapped.id || u.username === mapped.username);
      return exists ? prev.map((u) => (u.username === mapped.username ? { ...u, ...mapped } : u)) : [mapped, ...prev];
    });
    setActiveUserId(mapped.id);
    setAuthStatus('authenticated');
    void syncFromBootstrap();
  }, [syncFromBootstrap]);

  useEffect(() => {
    let cancelled = false;
    const loadIndstream = async () => {
      const streams = await api.indstreamStreams();
      if (cancelled || streams.length === 0) return;
      const cityCoords = (streamId: string, idx: number): { lat: number; lng: number } => {
        const lower = streamId.toLowerCase();
        const jitterLat = ((idx % 5) - 2) * 0.008;
        const jitterLng = (Math.floor(idx / 5) - 2) * 0.008;
        if (lower.startsWith('bandung')) return { lat: -6.9175 + jitterLat, lng: 107.6191 + jitterLng };
        if (lower.startsWith('jogja')) return { lat: -7.7956 + jitterLat, lng: 110.3695 + jitterLng };
        if (lower.startsWith('solo')) return { lat: -7.5755 + jitterLat, lng: 110.8243 + jitterLng };
        return { lat: -8.65 + jitterLat, lng: 115.2167 + jitterLng };
      };
      setCctvList(
        streams.map((s, idx) => {
          const coords = cityCoords(s.streamId, idx);
          const apiLat = Number(s.lat ?? s.latitude);
          const apiLng = Number(s.lng ?? s.longitude);
          const hasCoords = Number.isFinite(apiLat) && Number.isFinite(apiLng) && apiLat !== 0 && apiLng !== 0;
          return {
            id_datacctv: s.streamId || `indstream-${s.id}`,
            nama_titik: s.nama_cctv || s.streamId,
            penempatan: s.nama_jalan || s.alamat || s.lokasi || 'Indstream',
            fungsicctv: s.category || 'CCTV Live',
            status_koneksi: s.is_online ? 'Online' : 'Offline',
            status_cctv: s.status_cctv,
            category: s.category,
            url_stream: s.fullEmbedUrl || s.fullPlayUrl,
            lat: hasCoords ? apiLat : coords.lat,
            lng: hasCoords ? apiLng : coords.lng,
          };
        }),
      );
    };
    void loadIndstream();
    return () => {
      cancelled = true;
    };
  }, []);

  const logout = useCallback(() => {
    setAuthToken(null);
    setSsoUser(null);
    setAuthStatus('unauthenticated');
  }, []);

  const currentUser = useMemo<UserItem>(() => {
    const picked = ssoUser || userList.find((u) => u.id === activeUserId) || userList[0] || DEFAULT_USERS[0];
    const role = roleList.find(
      (r) =>
        r.id_role === picked.id_role
        || r.kode_role.toLowerCase() === (picked.role || '').toLowerCase()
        || r.nama_role.toLowerCase() === (picked.role || '').toLowerCase(),
    );
    return role ? { ...picked, level: role.level, role: role.kode_role } : picked;
  }, [ssoUser, userList, roleList, activeUserId]);

  const updateCctvPoint = useCallback(async (id: string, lat: number, lng: number) => {
    const ok = await api.updateCctvPoint(id, lat, lng);
    if (!ok) return false;
    setCctvList((prev) =>
      prev.map((row) => (row.id_datacctv === id ? { ...row, lat, lng } : row)),
    );
    return true;
  }, []);

  const addCctv = useCallback(async (input: Omit<CctvItem, 'id_datacctv'>) => {
    const created: CctvItem = {
      ...input,
      id_datacctv: `cam-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    };
    await api.saveCctv(created, true);
    setCctvList((prev) => [created, ...prev]);
    return created;
  }, []);

  const updateCctv = useCallback(async (item: CctvItem) => {
    const ok = await api.saveCctv(item, false);
    if (!ok) return false;
    setCctvList((prev) => prev.map((row) => (row.id_datacctv === item.id_datacctv ? item : row)));
    return true;
  }, []);

  const deleteCctv = useCallback(async (id: string) => {
    const ok = await api.deleteCctv(id);
    if (!ok) return false;
    setCctvList((prev) => prev.filter((row) => row.id_datacctv !== id));
    return true;
  }, []);

  const addUser = useCallback((input: Omit<UserItem, 'id' | 'created_at'>) => {
    const created: UserItem = {
      ...input,
      id: `usr-${Date.now().toString(36)}`,
      created_at: todayIso(),
    };
    setUserList((prev) => [created, ...prev]);
    return created;
  }, []);

  const updateUser = useCallback((item: UserItem) => {
    setUserList((prev) => prev.map((u) => (u.id === item.id ? item : u)));
  }, []);

  const deleteUser = useCallback((id: string) => {
    if (id === activeUserId) return false;
    setUserList((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((u) => u.id !== id);
    });
    return true;
  }, [activeUserId]);

  const switchCurrentUser = useCallback((id: string) => {
    setActiveUserId(id);
  }, []);

  const addRole = useCallback((input: Omit<RoleItem, 'id_role'>) => {
    const created: RoleItem = {
      ...input,
      id_role: `role-${Date.now().toString(36)}`,
    };
    setRoleList((prev) => [...prev, created]);
    return created;
  }, []);

  const updateRole = useCallback((item: RoleItem) => {
    setRoleList((prev) => prev.map((r) => (r.id_role === item.id_role ? item : r)));
    setUserList((prev) =>
      prev.map((u) => (u.id_role === item.id_role ? { ...u, role: item.kode_role, level: item.level } : u)),
    );
  }, []);

  const deleteRole = useCallback((id_role: string) => {
    const target = roleList.find((r) => r.id_role === id_role);
    if (!target || target.is_system) return false;
    const assigned = userList.some((u) => u.id_role === id_role);
    if (assigned) return false;
    setRoleList((prev) => prev.filter((r) => r.id_role !== id_role));
    return true;
  }, [roleList, userList]);

  const setActiveModuleAndSubTab = useCallback((moduleName: string, _subTab: string) => {
    if (moduleName === 'dashboard' && window.history.length > 1) {
      window.history.back();
    }
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      authStatus,
      login,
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
      trafikSummary,
      updateCctvPoint,
      addCctv,
      updateCctv,
      deleteCctv,
      addUser,
      updateUser,
      deleteUser,
      switchCurrentUser,
      addRole,
      updateRole,
      deleteRole,
      setActiveModuleAndSubTab,
    }),
    [
      authStatus,
      login,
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
      trafikSummary,
      updateCctvPoint,
      addCctv,
      updateCctv,
      deleteCctv,
      addUser,
      updateUser,
      deleteUser,
      switchCurrentUser,
      addRole,
      updateRole,
      deleteRole,
      setActiveModuleAndSubTab,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp harus dipanggil di dalam AppProvider.');
  return ctx;
}
