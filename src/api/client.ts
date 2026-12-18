import type { CctvHasilResponse, CctvHitungan, CctvItem } from '../types';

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
      if (!res.ok) return null;
      return (await res.json().catch(() => null)) as Record<string, unknown> | null;
    } catch {
      return null;
    }
  },

  async cctvCounting(): Promise<Array<Record<string, unknown>>> {
    const token = getAuthToken();
    if (!token) return [];
    try {
      const res = await fetch('/api/cctv/counting', { headers: authHeaders() });
      if (!res.ok) return [];
      const body = await res.json().catch(() => []);
      return Array.isArray(body) ? (body as Array<Record<string, unknown>>) : [];
    } catch {
      return [];
    }
  },

  async dashboardTrafik(): Promise<Record<string, unknown> | null> {
    const token = getAuthToken();
    if (!token) return null;
    try {
      const res = await fetch('/api/dashboard/trafik', { headers: authHeaders() });
      if (!res.ok) return null;
      return (await res.json().catch(() => null)) as Record<string, unknown> | null;
    } catch {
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

  async cctvHasil(cameraId: string, opts?: { image?: boolean }): Promise<CctvHasilResponse> {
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
      // Fallback ke data demo saat backend tidak merespons
    }
    return {
      image: null,
      note: 'Stream kamera memerlukan koneksi server CCTV aktif.',
      hitungan: demoHitungan(cameraId),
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

  async getHeaderSettings(): Promise<{ title?: string; subtitle?: string; logoUrl?: string } | null> {
    try {
      const res = await fetch(`${API_BASE}/api/settings/header`);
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
  }): Promise<{ title?: string; subtitle?: string; logoUrl?: string } | null> {
    try {
      const res = await fetch(`${API_BASE}/api/settings/header`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) return null;
      return (await res.json()) as { title?: string; subtitle?: string; logoUrl?: string };
    } catch {
      return null;
    }
  },
};
