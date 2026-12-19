import type { CctvHasilResponse, CctvHitungan, CctvItem } from '../types';

type ApiErrorListener = (message: string | null) => void;
const apiErrorListeners = new Set<ApiErrorListener>();

export function reportApiError(message: string | null): void {
  apiErrorListeners.forEach((listener) => listener(message));
}

export function subscribeApiError(listener: ApiErrorListener): () => void {
  apiErrorListeners.add(listener);
  return () => {
    apiErrorListeners.delete(listener);
  };
}

const TOKEN_STORAGE_KEYS = ['sm_auth_token', 'auth_token', 'token'];

export function getAuthToken(): string | null {
  try {
    for (const key of TOKEN_STORAGE_KEYS) {
      const val = window.localStorage.getItem(key);
      if (val && val.trim()) return val.trim();
    }
  } catch {
    // Abaikan bila localStorage tidak tersedia
  }
  return null;
}

export function setAuthToken(token: string | null): void {
  try {
    if (token && token.trim()) {
      window.localStorage.setItem('sm_auth_token', token.trim());
    } else {
      for (const key of TOKEN_STORAGE_KEYS) {
        window.localStorage.removeItem(key);
      }
    }
  } catch {
    // Abaikan bila localStorage tidak tersedia
  }
}

function authHeaders(json = false): HeadersInit {
  const token = getAuthToken();
  return {
    ...(json ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export interface SmLiteUserRaw {
  id_usm?: number | string;
  username?: string;
  email?: string;
  nama?: string;
  daerah?: string;
  wilayah?: string;
  daerah_name?: string;
  wilayah_name?: string;
  account_status?: string;
  user_role_id?: number;
  role_name?: string;
}

export interface SmLiteRoleRaw {
  id: number;
  role_code: string;
  role_name: string;
  platform?: string;
}

function demoHitungan(cameraId: string): CctvHitungan {
  const now = new Date();
  const tanggal = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const jam = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const seed = Array.from(cameraId).reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const motor = 120 + (seed % 180);
  const minibus = 45 + (seed % 95);
  const bus = 6 + (seed % 18);
  const truck = 10 + (seed % 28);
  return {
    motor,
    minibus,
    bus,
    truck,
    total: motor + minibus + bus + truck,
    tanggal,
    jam,
  };
}

export const api = {
  async login(username: string, password: string): Promise<{ user: SmLiteUserRaw; token: string }> {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const body = (await res.json().catch(() => ({}))) as { user?: SmLiteUserRaw; token?: string; error?: string };
    if (!res.ok || !body.token || !body.user) {
      throw new Error(body.error || 'Login gagal. Periksa username/NRP dan password.');
    }
    return { user: body.user, token: body.token };
  },

  async me(): Promise<SmLiteUserRaw | null> {
    const token = getAuthToken();
    if (!token) return null;
    const res = await fetch('/api/auth/me', { headers: authHeaders() });
    if (!res.ok) return null;
    const body = (await res.json().catch(() => ({}))) as { user?: SmLiteUserRaw | null };
    return body.user ?? null;
  },

  async roles(): Promise<SmLiteRoleRaw[]> {
    const res = await fetch('/api/roles', { headers: authHeaders() });
    if (!res.ok) return [];
    const body = await res.json().catch(() => []);
    return Array.isArray(body) ? (body as SmLiteRoleRaw[]) : [];
  },

  async bootstrap(): Promise<Record<string, unknown> | null> {
    const token = getAuthToken();
    if (!token) return null;
    try {
      const res = await fetch('/api/sync/bootstrap', { headers: authHeaders() });
      if (!res.ok) {
        reportApiError('Gagal memuat data sinkronisasi awal dari server.');
        return null;
      }
      return (await res.json().catch(() => null)) as Record<string, unknown> | null;
    } catch {
      reportApiError('Gagal terhubung ke server untuk sinkronisasi data.');
      return null;
    }
  },

  async cctvCounting(): Promise<Array<Record<string, unknown>>> {
    const token = getAuthToken();
    if (!token) return [];
    try {
      const res = await fetch('/api/cctv/counting', { headers: authHeaders() });
      if (!res.ok) {
        reportApiError('Gagal memuat data hitungan kendaraan.');
        return [];
      }
      const body = await res.json().catch(() => []);
      return Array.isArray(body) ? (body as Array<Record<string, unknown>>) : [];
    } catch {
      reportApiError('Koneksi ke layanan hitungan kendaraan terganggu.');
      return [];
    }
  },

  async dashboardTrafik(): Promise<Record<string, unknown> | null> {
    const token = getAuthToken();
    if (!token) return null;
    try {
      const res = await fetch('/api/dashboard/trafik', { headers: authHeaders() });
      if (!res.ok) {
        reportApiError('Gagal memuat ringkasan trafik dari server.');
        return null;
      }
      return (await res.json().catch(() => null)) as Record<string, unknown> | null;
    } catch {
      reportApiError('Koneksi ke layanan ringkasan trafik terganggu.');
      return null;
    }
  },

  async createUsm(payload: Record<string, unknown>): Promise<SmLiteUserRaw | null> {
    const res = await fetch('/api/usm', {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify(payload),
    });
    if (!res.ok) return null;
    return (await res.json().catch(() => null)) as SmLiteUserRaw | null;
  },

  async updateUsm(id: number, payload: Record<string, unknown>): Promise<SmLiteUserRaw | null> {
    const res = await fetch(`/api/usm/${id}`, {
      method: 'PATCH',
      headers: authHeaders(true),
      body: JSON.stringify(payload),
    });
    if (!res.ok) return null;
    return (await res.json().catch(() => null)) as SmLiteUserRaw | null;
  },

  async deleteUsm(id: number): Promise<boolean> {
    const res = await fetch(`/api/usm/${id}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    return res.ok;
  },

  async cctvHasil(cameraId: string, opts?: { image?: boolean; namaCctv?: string }): Promise<CctvHasilResponse> {
    // Prioritas 1: ambil counting riil per CCTV dari SM-Connect (5 DB Smart City x Indstream)
    try {
      const sm = await this.smConnectTraffic({
        nama_cctv: opts?.namaCctv || undefined,
        stream_id: opts?.namaCctv ? undefined : cameraId,
        time_window: 'daily',
      });
      const row = sm && Array.isArray(sm.counting_rows) ? sm.counting_rows[0] : null;
      if (row) {
        const motor = Number(row.motor || 0);
        const minibus = Number(row.minibus || row.mobil || 0);
        const bus = Number(row.bus || 0);
        const truck = Number(row.truck || row.truk || 0);
        const total = Number(row.total || (motor + minibus + bus + truck));
        return {
          image: null,
          note: null,
          hitungan: {
            namaCctv: String(row.nama_cctv || cameraId),
            motor,
            minibus,
            bus,
            truck,
            total,
            tanggal: String(row.tanggal || ''),
            jam: String(row.jam || ''),
          },
        };
      }
    } catch {
      // Lanjut fallback ke endpoint lokal bila SM-Connect belum merespons
    }
    const query = opts?.image === false ? '?image=0' : '';
    try {
      const res = await fetch(`/api/cctv/${encodeURIComponent(cameraId)}/hasil${query}`, {
        headers: authHeaders(),
      });
      if (res.ok) {
        const body = (await res.json()) as Partial<CctvHasilResponse>;
        return {
          image: body.image ?? null,
          note: body.note ?? null,
          hitungan: body.hitungan ?? null,
        };
      }
    } catch {
      // Abaikan bila backend lokal tidak tersedia
    }
    return {
      image: null,
      note: 'Belum ada data hitungan lalu lintas untuk kamera ini.',
      hitungan: null,
    };
  },

  async cctvLive(cameraId: string, signal?: AbortSignal): Promise<Response> {
    return fetch(`/api/cctv/${encodeURIComponent(cameraId)}/live`, {
      headers: authHeaders(),
      signal,
    });
  },

  async updateCctvPoint(cameraId: string, lat: number, lng: number): Promise<boolean> {
    const token = getAuthToken();
    if (!token) return true;
    try {
      const res = await fetch(`/api/cctv/${encodeURIComponent(cameraId)}`, {
        method: 'PATCH',
        headers: authHeaders(true),
        body: JSON.stringify({ lat, lng }),
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  async saveCctv(item: CctvItem, isNew: boolean): Promise<boolean> {
    const token = getAuthToken();
    if (!token) return true;
    try {
      const res = await fetch(
        isNew ? '/api/cctv' : `/api/cctv/${encodeURIComponent(item.id_datacctv)}`,
        {
          method: isNew ? 'POST' : 'PUT',
          headers: authHeaders(true),
          body: JSON.stringify(item),
        },
      );
      return res.ok;
    } catch {
      return false;
    }
  },

  async deleteCctv(cameraId: string): Promise<boolean> {
    const token = getAuthToken();
    if (!token) return true;
    try {
      const res = await fetch(`/api/cctv/${encodeURIComponent(cameraId)}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  async indstreamStreams(): Promise<
    Array<{
      id: number;
      streamId: string;
      nama_cctv: string;
      status_cctv?: string;
      category?: string;
      is_online: boolean;
      fullEmbedUrl: string;
      fullPlayUrl: string;
      lat?: number | string;
      lng?: number | string;
      latitude?: number | string;
      longitude?: number | string;
      nama_jalan?: string;
      alamat?: string;
      lokasi?: string;
    }>
  > {
    const auth = `Basic ${btoa('satupeta:BDkg14zppbH4zN5RN1fm5rZV')}`;
    const headers = { Authorization: auth };
    try {
      let res = await fetch('/indstream-api/api/v1/streams', { headers });
      if (res.status === 404) {
        res = await fetch('https://indstream.djalu.co.id/api/v1/streams', { headers });
      }
      if (!res.ok) return [];
      const body = (await res.json().catch(() => ({}))) as {
        items?: Array<{
          id: number;
          streamId: string;
          nama_cctv: string;
          is_online: boolean;
          fullEmbedUrl: string;
          fullPlayUrl: string;
          lat?: number | string;
          lng?: number | string;
          latitude?: number | string;
          longitude?: number | string;
          nama_jalan?: string;
          alamat?: string;
          lokasi?: string;
        }>;
      };
      return Array.isArray(body.items) ? body.items : [];
    } catch {
      return [];
    }
  },

  async smConnectTraffic(params: {
    start_date?: string;
    end_date?: string;
    time_window?: string;
    provinsi?: string;
    kab_kota?: string;
    category?: string;
    status_cctv?: string;
    stream_id?: string;
    nama_cctv?: string;
    refresh?: boolean;
  }): Promise<{
    success: boolean;
    counting_mode?: 'vehicle' | 'people';
    unit_label?: string;
    summary?: {
      total: number;
      pria?: number;
      wanita?: number;
      in_total: number;
      out_total: number;
      per_minute: number;
      active_cctv_total: number;
      matched_cctv_with_data: number;
      pct_change?: {
        total?: { current?: number; previous?: number; delta?: number; pct: number; up: boolean; text: string };
        in?: { current?: number; previous?: number; delta?: number; pct: number; up: boolean; text: string };
        out?: { current?: number; previous?: number; delta?: number; pct: number; up: boolean; text: string };
        per_minute?: { current?: number; previous?: number; delta?: number; pct: number; up: boolean; text: string };
      };
    };
    comparison?: {
      label: string;
      current_period: { start_date: string; end_date: string; total: number; in_total: number; out_total: number; per_minute: number };
      previous_period: { start_date: string; end_date: string; total: number; in_total: number; out_total: number; per_minute: number };
      pct_change?: {
        total?: { current?: number; previous?: number; delta?: number; pct: number; up: boolean; text: string };
        in?: { current?: number; previous?: number; delta?: number; pct: number; up: boolean; text: string };
        out?: { current?: number; previous?: number; delta?: number; pct: number; up: boolean; text: string };
        per_minute?: { current?: number; previous?: number; delta?: number; pct: number; up: boolean; text: string };
      };
    };
    classification?: {
      total: number;
      pria?: number;
      wanita?: number;
      motor?: number;
      minibus?: number;
      mobil?: number;
      truck?: number;
      truk?: number;
      bus?: number;
    };
    trend?: Array<{ label: string; inVal: number; outVal: number; total: number }>;
    top_volume?: Array<{
      rank: number;
      streamId: string;
      nama_cctv: string;
      polda?: string;
      polres?: string;
      category?: string;
      status_cctv?: string | null;
      total: number;
      pct: number;
    }>;
    counting_rows?: Array<Record<string, unknown>>;
    meta?: Record<string, unknown>;
  } | null> {
    const qs = new URLSearchParams();
    if (params.start_date) qs.set('start_date', params.start_date);
    if (params.end_date) qs.set('end_date', params.end_date);
    if (params.time_window) qs.set('time_window', params.time_window);
    if (params.provinsi && params.provinsi !== 'semua' && params.provinsi !== 'all') qs.set('provinsi', params.provinsi);
    if (params.kab_kota && params.kab_kota !== 'semua' && params.kab_kota !== 'all') qs.set('kab_kota', params.kab_kota);
    if (params.category && params.category !== 'semua' && params.category !== 'all') qs.set('category', params.category);
    if (params.status_cctv && params.status_cctv !== 'semua' && params.status_cctv !== 'all') qs.set('status_cctv', params.status_cctv);
    if (params.stream_id) qs.set('stream_id', params.stream_id);
    if (params.nama_cctv) qs.set('nama_cctv', params.nama_cctv);
    if (params.refresh) qs.set('refresh', '1');

    const baseUrl = String(
      (import.meta.env.VITE_SM_CONNECT_BASE_URL as string | undefined) || 'https://sm-connect.djalu.co.id',
    ).replace(/\/+$/, '');
    const basicCred = String(
      (import.meta.env.VITE_SM_CONNECT_BASIC_AUTH as string | undefined) || 'satupeta:BDkg14zppbH4zN5RN1fm5rZV',
    );
    const headers = {
      Authorization: `Basic ${btoa(basicCred)}`,
      Accept: 'application/json',
    };
    const path = `/api/gateway/open/satupeta-traffic?${qs.toString()}`;
    try {
      let res = await fetch(`/sm-connect-api${path}`, { headers });
      if (res.status === 404 || res.status === 502 || res.status === 504) {
        res = await fetch(`${baseUrl}${path}`, { headers });
      }
      if (!res.ok) {
        reportApiError('Gagal memuat data lalu lintas SM-Connect.');
        return null;
      }
      const body = await res.json().catch(() => null);
      return body && body.success ? body : null;
    } catch {
      try {
        const res = await fetch(`${baseUrl}${path}`, { headers });
        if (!res.ok) {
          reportApiError('Gagal memuat data lalu lintas SM-Connect.');
          return null;
        }
        const body = await res.json().catch(() => null);
        return body && body.success ? body : null;
      } catch {
        reportApiError('Tidak dapat terhubung ke layanan data lalu lintas.');
        return null;
      }
    }
  },

  async smConnectGangguan(params: {
    provinsi?: string;
    kab_kota?: string;
    sub_id?: string;
    tingkat?: string;
    time_window?: string;
    start_date?: string;
    end_date?: string;
    search?: string;
    limit?: number;
  } = {}): Promise<{
    success: boolean;
    summary?: {
      total: number;
      with_coordinates: number;
      with_photos: number;
      by_tingkat?: Record<string, number>;
      pct_change?: {
        total?: { current?: number; previous?: number; delta?: number; pct: number; up: boolean; text: string };
      };
    };
    comparison?: {
      label: string;
      current_period: { start_date: string; end_date: string; total: number };
      previous_period: { start_date: string; end_date: string; total: number };
      pct_change?: { current?: number; previous?: number; delta?: number; pct: number; up: boolean; text: string };
      by_sub?: Record<string, { current?: number; previous?: number; delta?: number; pct: number; up: boolean; text: string }>;
    };
    pie_chart?: Array<{ id: string; label: string; color: string; count: number; pct: number }>;
    breakdown?: {
      laka: number;
      langgar: number;
      perlambatan: number;
      pidana: number;
      blackspot: number;
      troublespot: number;
      bencana: number;
    };
    items?: Array<{
      id: number;
      sub_id: string;
      sub_label: string;
      color: string;
      rawan: string;
      tingkat: string;
      tingkat_label: string;
      giat: string;
      kegiatan_date: string;
      polda: string;
      polres: string;
      polda_key: string;
      kota: string;
      id_daerah: string;
      officer: string;
      faktor: string;
      penyebab: string;
      road: string;
      coord: string;
      lat: number | null;
      lng: number | null;
      detail: string;
      image_url: string | null;
      photos: Array<{ name: string; url: string }>;
      created_at: string;
    }>;
    meta?: Record<string, unknown>;
  } | null> {
    const qs = new URLSearchParams();
    if (params.provinsi && params.provinsi !== 'semua' && params.provinsi !== 'all') qs.set('provinsi', params.provinsi);
    if (params.kab_kota && params.kab_kota !== 'semua' && params.kab_kota !== 'all') qs.set('kab_kota', params.kab_kota);
    if (params.sub_id && params.sub_id !== 'semua' && params.sub_id !== 'all') qs.set('sub_id', params.sub_id);
    if (params.tingkat && params.tingkat !== 'semua' && params.tingkat !== 'all') qs.set('tingkat', params.tingkat);
    if (params.time_window) qs.set('time_window', params.time_window);
    if (params.start_date) qs.set('start_date', params.start_date);
    if (params.end_date) qs.set('end_date', params.end_date);
    if (params.search) qs.set('search', params.search);
    if (params.limit) qs.set('limit', String(params.limit));

    const baseUrl = String(
      (import.meta.env.VITE_SM_CONNECT_BASE_URL as string | undefined) || 'https://sm-connect.djalu.co.id',
    ).replace(/\/+$/, '');
    const basicCred = String(
      (import.meta.env.VITE_SM_CONNECT_BASIC_AUTH as string | undefined) || 'satupeta:BDkg14zppbH4zN5RN1fm5rZV',
    );
    const headers = {
      Authorization: `Basic ${btoa(basicCred)}`,
      Accept: 'application/json',
    };
    const queryStr = qs.toString();
    const path = `/api/gateway/open/satupeta-gangguan${queryStr ? `?${queryStr}` : ''}`;
    try {
      let res = await fetch(`/sm-connect-api${path}`, { headers });
      if (res.status === 404 || res.status === 502 || res.status === 504) {
        res = await fetch(`${baseUrl}${path}`, { headers });
      }
      if (!res.ok) {
        reportApiError('Gagal memuat data gangguan lalu lintas.');
        return null;
      }
      const body = await res.json().catch(() => null);
      return body && body.success ? body : null;
    } catch {
      try {
        const res = await fetch(`${baseUrl}${path}`, { headers });
        if (!res.ok) {
          reportApiError('Gagal memuat data gangguan lalu lintas.');
          return null;
        }
        const body = await res.json().catch(() => null);
        return body && body.success ? body : null;
      } catch {
        reportApiError('Tidak dapat terhubung ke layanan data gangguan.');
        return null;
      }
    }
  },

  async smConnectObjekStrategis(params: {
    kategori?: 'obvit' | 'ibadah' | 'wisata' | 'all';
    sub_id?: string;
    provinsi?: string;
    kab_kota?: string;
    status_pantau?: string;
    time_window?: string;
    start_date?: string;
    end_date?: string;
    search?: string;
    limit?: number;
  } = {}): Promise<{
    success: boolean;
    summary?: {
      total: number;
      with_coordinates: number;
      with_photos: number;
      by_category?: { obvit: number; ibadah: number; wisata: number };
      by_status?: Record<string, number>;
      pct_change?: {
        total?: { current?: number; previous?: number; delta?: number; pct: number; up: boolean; text: string };
        obvit?: { current?: number; previous?: number; delta?: number; pct: number; up: boolean; text: string };
        ibadah?: { current?: number; previous?: number; delta?: number; pct: number; up: boolean; text: string };
        wisata?: { current?: number; previous?: number; delta?: number; pct: number; up: boolean; text: string };
      };
    };
    comparison?: {
      label: string;
      current_period: { start_date: string; end_date: string; total: number; by_category: Record<string, number> };
      previous_period: { start_date: string; end_date: string; total: number; by_category: Record<string, number> };
      pct_change?: {
        total?: { current?: number; previous?: number; delta?: number; pct: number; up: boolean; text: string };
        obvit?: { current?: number; previous?: number; delta?: number; pct: number; up: boolean; text: string };
        ibadah?: { current?: number; previous?: number; delta?: number; pct: number; up: boolean; text: string };
        wisata?: { current?: number; previous?: number; delta?: number; pct: number; up: boolean; text: string };
      };
    };
    categories?: Record<
      'obvit' | 'ibadah' | 'wisata',
      {
        total: number;
        pie_chart: Array<{ id: string; label: string; color: string; count: number; pct: number }>;
        breakdown: Record<string, number>;
      }
    >;
    items?: Array<{
      id: number;
      kategori: 'obvit' | 'ibadah' | 'wisata';
      sub_id: string;
      sub_label: string;
      color: string;
      nama_objek: string;
      jenis_fasilitas: string;
      status_pantau: string;
      tanggal_data: string;
      jam_operasional: string;
      kapasitas_orang: number | null;
      kapasitas_parkir: number | null;
      pengelola: string;
      kontak_pengelola: string;
      polda: string;
      polres: string;
      polda_key: string;
      kota: string;
      id_daerah: string;
      officer: string;
      road: string;
      coord: string;
      lat: number | null;
      lng: number | null;
      detail: string;
      image_url: string | null;
      photos: Array<{ name: string; url: string }>;
      created_at: string;
    }>;
    meta?: Record<string, unknown>;
  } | null> {
    const qs = new URLSearchParams();
    if (params.kategori && params.kategori !== 'all') qs.set('kategori', params.kategori);
    if (params.sub_id && params.sub_id !== 'semua' && params.sub_id !== 'all') qs.set('sub_id', params.sub_id);
    if (params.provinsi && params.provinsi !== 'semua' && params.provinsi !== 'all') qs.set('provinsi', params.provinsi);
    if (params.kab_kota && params.kab_kota !== 'semua' && params.kab_kota !== 'all') qs.set('kab_kota', params.kab_kota);
    if (params.status_pantau && params.status_pantau !== 'semua' && params.status_pantau !== 'all') {
      qs.set('status_pantau', params.status_pantau);
    }
    if (params.time_window) qs.set('time_window', params.time_window);
    if (params.start_date) qs.set('start_date', params.start_date);
    if (params.end_date) qs.set('end_date', params.end_date);
    if (params.search) qs.set('search', params.search);
    if (params.limit) qs.set('limit', String(params.limit));

    const baseUrl = String(
      (import.meta.env.VITE_SM_CONNECT_BASE_URL as string | undefined) || 'https://sm-connect.djalu.co.id',
    ).replace(/\/+$/, '');
    const basicCred = String(
      (import.meta.env.VITE_SM_CONNECT_BASIC_AUTH as string | undefined) || 'satupeta:BDkg14zppbH4zN5RN1fm5rZV',
    );
    const headers = {
      Authorization: `Basic ${btoa(basicCred)}`,
      Accept: 'application/json',
    };
    const queryStr = qs.toString();
    const path = `/api/gateway/open/satupeta-objek-strategis${queryStr ? `?${queryStr}` : ''}`;
    try {
      let res = await fetch(`/sm-connect-api${path}`, { headers });
      if (res.status === 404 || res.status === 502 || res.status === 504) {
        res = await fetch(`${baseUrl}${path}`, { headers });
      }
      if (!res.ok) {
        reportApiError('Gagal memuat data objek strategis.');
        return null;
      }
      const body = await res.json().catch(() => null);
      return body && body.success ? body : null;
    } catch {
      try {
        const res = await fetch(`${baseUrl}${path}`, { headers });
        if (!res.ok) {
          reportApiError('Gagal memuat data objek strategis.');
          return null;
        }
        const body = await res.json().catch(() => null);
        return body && body.success ? body : null;
      } catch {
        reportApiError('Tidak dapat terhubung ke layanan objek strategis.');
        return null;
      }
    }
  },

  async getHeaderSettings(): Promise<{ title?: string; subtitle?: string; logoUrl?: string } | null> {
    try {
      const res = await fetch('/api/settings/header');
      if (!res.ok) return null;
      return (await res.json()) as { title?: string; subtitle?: string; logoUrl?: string };
    } catch {
      return null;
    }
  },

  async saveHeaderSettings(payload: {
    title?: string;
    subtitle?: string;
    logo?: string;
  }): Promise<{ title?: string; subtitle?: string; logoUrl?: string }> {
    const res = await fetch('/api/settings/header', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(`Gagal menyimpan pengaturan header (HTTP ${res.status}).`);
    }
    return (await res.json()) as { title?: string; subtitle?: string; logoUrl?: string };
  },
};
