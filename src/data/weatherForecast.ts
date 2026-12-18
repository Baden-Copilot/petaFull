export type WeatherConditionMeta = {
  icon: string;
  label: string;
  shortLabel: string;
  bg: string;
  border: string;
  accent: string;
};

export type HourlyForecastSlot = {
  timeIso: string;
  labelHm: string;
  dateLabel: string;
  temp: number;
  code: number;
  humidity: number;
  rainProb: number;
  precipitation: number;
  windSpeed: number;
};

export type WeatherPointInput = {
  id: string;
  name: string;
  lat: number;
  lng: number;
};

export type WeatherPointForecast = WeatherPointInput & {
  current: HourlyForecastSlot;
  hourly: HourlyForecastSlot[];
  fetchedAt: number;
};

export const WEATHER_OFFSETS = [0, 3, 6, 9, 12, 18, 24, 36, 48] as const;

export const WEATHER_LEGEND: Array<{ code: number; label: string }> = [
  { code: 0, label: 'Cerah' },
  { code: 2, label: 'Cerah Berawan' },
  { code: 3, label: 'Berawan' },
  { code: 53, label: 'Hujan Ringan' },
  { code: 63, label: 'Hujan Sedang' },
  { code: 65, label: 'Hujan Lebat' },
  { code: 95, label: 'Hujan Petir' },
];

export function bmkgWeatherMeta(code: number): WeatherConditionMeta {
  if (code === 0) {
    return {
      icon: '☀️',
      label: 'Cerah',
      shortLabel: 'Cerah',
      bg: 'rgba(120, 72, 6, 0.92)',
      border: '#ffc61b',
      accent: '#ffe07d',
    };
  }
  if (code === 1 || code === 2) {
    return {
      icon: '⛅',
      label: 'Cerah Berawan',
      shortLabel: 'Cr. Berawan',
      bg: 'rgba(11, 58, 112, 0.92)',
      border: '#38bdf8',
      accent: '#7dd3fc',
    };
  }
  if (code === 3) {
    return {
      icon: '☁️',
      label: 'Berawan',
      shortLabel: 'Berawan',
      bg: 'rgba(30, 48, 76, 0.92)',
      border: '#94a3b8',
      accent: '#cbd5e1',
    };
  }
  if (code === 45 || code === 48) {
    return {
      icon: '🌫️',
      label: 'Berkabut',
      shortLabel: 'Kabut',
      bg: 'rgba(51, 65, 85, 0.92)',
      border: '#cbd5e1',
      accent: '#e2e8f0',
    };
  }
  if ((code >= 51 && code <= 57) || code === 61 || code === 80) {
    return {
      icon: '🌦️',
      label: 'Hujan Ringan',
      shortLabel: 'Hj. Ringan',
      bg: 'rgba(8, 68, 108, 0.94)',
      border: '#0ea5e9',
      accent: '#7dd3fc',
    };
  }
  if (code === 63 || code === 81) {
    return {
      icon: '🌧️',
      label: 'Hujan Sedang',
      shortLabel: 'Hj. Sedang',
      bg: 'rgba(12, 52, 118, 0.95)',
      border: '#3b82f6',
      accent: '#93c5fd',
    };
  }
  if (code === 65 || code === 66 || code === 67 || code === 82) {
    return {
      icon: '🌧️',
      label: 'Hujan Lebat',
      shortLabel: 'Hj. Lebat',
      bg: 'rgba(67, 24, 112, 0.95)',
      border: '#a855f7',
      accent: '#d8b4fe',
    };
  }
  if (code >= 95) {
    return {
      icon: '⛈️',
      label: 'Hujan Petir',
      shortLabel: 'Petir',
      bg: 'rgba(120, 22, 34, 0.95)',
      border: '#ff4d4f',
      accent: '#ffa39e',
    };
  }
  return {
    icon: '☁️',
    label: 'Berawan',
    shortLabel: 'Berawan',
    bg: 'rgba(30, 48, 76, 0.92)',
    border: '#60a5fa',
    accent: '#bfdbfe',
  };
}

/** Titik ibu kota provinsi Indonesia sebagai fallback bila data poldaList tidak memiliki koordinat. */
export const INDONESIA_WEATHER_POINTS: WeatherPointInput[] = [
  { id: 'aceh', name: 'Banda Aceh', lat: 5.5483, lng: 95.3238 },
  { id: 'sumut', name: 'Medan', lat: 3.5952, lng: 98.6722 },
  { id: 'sumbar', name: 'Padang', lat: -0.9471, lng: 100.4172 },
  { id: 'riau', name: 'Pekanbaru', lat: 0.5071, lng: 101.4478 },
  { id: 'kepri', name: 'Tanjung Pinang', lat: 0.9186, lng: 104.4581 },
  { id: 'jambi', name: 'Jambi', lat: -1.6101, lng: 103.6131 },
  { id: 'sumsel', name: 'Palembang', lat: -2.9761, lng: 104.7754 },
  { id: 'babel', name: 'Pangkal Pinang', lat: -2.1316, lng: 106.1169 },
  { id: 'bengkulu', name: 'Bengkulu', lat: -3.7928, lng: 102.2608 },
  { id: 'lampung', name: 'Bandar Lampung', lat: -5.3971, lng: 105.2668 },
  { id: 'banten', name: 'Serang', lat: -6.12, lng: 106.1503 },
  { id: 'jakarta', name: 'DKI Jakarta', lat: -6.2088, lng: 106.8456 },
  { id: 'jabar', name: 'Bandung', lat: -6.9175, lng: 107.6191 },
  { id: 'jateng', name: 'Semarang', lat: -6.9667, lng: 110.4167 },
  { id: 'diy', name: 'Yogyakarta', lat: -7.7956, lng: 110.3695 },
  { id: 'jatim', name: 'Surabaya', lat: -7.2575, lng: 112.7521 },
  { id: 'bali', name: 'Denpasar', lat: -8.65, lng: 115.2167 },
  { id: 'ntb', name: 'Mataram', lat: -8.5833, lng: 116.1167 },
  { id: 'ntt', name: 'Kupang', lat: -10.1772, lng: 123.607 },
  { id: 'kalbar', name: 'Pontianak', lat: -0.0263, lng: 109.3425 },
  { id: 'kalteng', name: 'Palangka Raya', lat: -2.2161, lng: 113.9135 },
  { id: 'kalsel', name: 'Banjarmasin', lat: -3.3186, lng: 114.5944 },
  { id: 'kaltim', name: 'Samarinda', lat: -0.5022, lng: 117.1536 },
  { id: 'kaltara', name: 'Tanjung Selor', lat: 2.8428, lng: 117.3672 },
  { id: 'sulut', name: 'Manado', lat: 1.4748, lng: 124.8421 },
  { id: 'gorontalo', name: 'Gorontalo', lat: 0.5435, lng: 123.0568 },
  { id: 'sulteng', name: 'Palu', lat: -0.9003, lng: 119.8779 },
  { id: 'sulbar', name: 'Mamuju', lat: -2.677, lng: 118.887 },
  { id: 'sulsel', name: 'Makassar', lat: -5.1477, lng: 119.4327 },
  { id: 'sultra', name: 'Kendari', lat: -3.9985, lng: 122.5126 },
  { id: 'malut', name: 'Ternate', lat: 0.7893, lng: 127.3771 },
  { id: 'maluku', name: 'Ambon', lat: -3.6954, lng: 128.1814 },
  { id: 'papbar', name: 'Manokwari', lat: -0.8615, lng: 134.062 },
  { id: 'papua', name: 'Jayapura', lat: -2.5916, lng: 140.669 },
];

const SHORT_DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function formatIsoSlot(iso: string): { labelHm: string; dateLabel: string } {
  const match = String(iso || '').match(/(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!match) return { labelHm: '--:--', dateLabel: '' };
  const [, y, m, d, hh, mm] = match;
  const dateObj = new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm));
  const dayName = SHORT_DAYS[dateObj.getDay()] || '';
  const monthName = SHORT_MONTHS[Number(m) - 1] || '';
  return {
    labelHm: `${hh}:${mm}`,
    dateLabel: `${dayName}, ${Number(d)} ${monthName}`,
  };
}

type OpenMeteoResponseItem = {
  current?: {
    time?: string;
    temperature_2m?: number;
    relative_humidity_2m?: number;
    precipitation?: number;
    wind_speed_10m?: number;
    weather_code?: number;
  };
  hourly?: {
    time?: string[];
    temperature_2m?: number[];
    weather_code?: number[];
    relative_humidity_2m?: number[];
    precipitation_probability?: number[];
    precipitation?: number[];
    wind_speed_10m?: number[];
  };
};

const forecastCache = new Map<string, { expiresAt: number; data: WeatherPointForecast[] }>();
const CACHE_TTL_MS = 5 * 60 * 1000;

export async function fetchBatchWeatherForecast(points: WeatherPointInput[]): Promise<WeatherPointForecast[]> {
  if (points.length === 0) return [];
  const uniquePoints = points.slice(0, 40);
  const cacheKey = uniquePoints
    .map((p) => `${p.id}:${p.lat.toFixed(2)},${p.lng.toFixed(2)}`)
    .sort()
    .join('|');

  const cached = forecastCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const lats = uniquePoints.map((p) => p.lat.toFixed(4)).join(',');
  const lngs = uniquePoints.map((p) => p.lng.toFixed(4)).join(',');
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lngs}` +
    `&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,weather_code` +
    `&hourly=temperature_2m,weather_code,relative_humidity_2m,precipitation_probability,precipitation,wind_speed_10m` +
    `&timezone=Asia%2FJakarta&forecast_days=3`;

  const res = await fetch(url);
  if (!res.ok) return [];
  const raw = (await res.json()) as OpenMeteoResponseItem | OpenMeteoResponseItem[];
  const items = Array.isArray(raw) ? raw : [raw];
  const nowTs = Date.now();

  const results: WeatherPointForecast[] = uniquePoints.map((point, idx) => {
    const item = items[idx] || {};
    const hTimes = item.hourly?.time || [];
    const hourly: HourlyForecastSlot[] = hTimes.map((timeIso, hIdx) => {
      const { labelHm, dateLabel } = formatIsoSlot(timeIso);
      return {
        timeIso,
        labelHm,
        dateLabel,
        temp: Math.round(Number(item.hourly?.temperature_2m?.[hIdx] ?? 0)),
        code: Number(item.hourly?.weather_code?.[hIdx] ?? 3),
        humidity: Math.round(Number(item.hourly?.relative_humidity_2m?.[hIdx] ?? 0)),
        rainProb: Math.round(Number(item.hourly?.precipitation_probability?.[hIdx] ?? 0)),
        precipitation: Number(item.hourly?.precipitation?.[hIdx] ?? 0),
        windSpeed: Math.round(Number(item.hourly?.wind_speed_10m?.[hIdx] ?? 0)),
      };
    });

    const curIso = item.current?.time || hTimes[0] || '';
    const { labelHm, dateLabel } = formatIsoSlot(curIso);
    const current: HourlyForecastSlot = {
      timeIso: curIso,
      labelHm,
      dateLabel,
      temp: Math.round(Number(item.current?.temperature_2m ?? hourly[0]?.temp ?? 28)),
      code: Number(item.current?.weather_code ?? hourly[0]?.code ?? 3),
      humidity: Math.round(Number(item.current?.relative_humidity_2m ?? hourly[0]?.humidity ?? 75)),
      rainProb: Math.round(Number(hourly[0]?.rainProb ?? 0)),
      precipitation: Number(item.current?.precipitation ?? hourly[0]?.precipitation ?? 0),
      windSpeed: Math.round(Number(item.current?.wind_speed_10m ?? hourly[0]?.windSpeed ?? 10)),
    };

    return {
      ...point,
      current,
      hourly,
      fetchedAt: nowTs,
    };
  });

  forecastCache.set(cacheKey, { expiresAt: nowTs + CACHE_TTL_MS, data: results });
  return results;
}

/** Cari slot prakiraan sesuai offset jam dari jam saat ini (WIB). */
export function getSlotForOffset(forecast: WeatherPointForecast, offsetHours: number): HourlyForecastSlot {
  if (offsetHours <= 0 || forecast.hourly.length === 0) return forecast.current;
  const currentPrefix = (forecast.current.timeIso || '').slice(0, 13);
  let baseIdx = forecast.hourly.findIndex((h) => h.timeIso.slice(0, 13) === currentPrefix);
  if (baseIdx < 0) baseIdx = 0;
  const targetIdx = Math.min(forecast.hourly.length - 1, baseIdx + offsetHours);
  return forecast.hourly[targetIdx] || forecast.current;
}

function escHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildWeatherPopupHtml(forecast: WeatherPointForecast, offsetHours: number): string {
  const active = getSlotForOffset(forecast, offsetHours);
  const meta = bmkgWeatherMeta(active.code);
  const offsetLabel = offsetHours === 0 ? 'Saat Ini' : `+${offsetHours} Jam`;
  const miniOffsets = [0, 3, 6, 9, 12, 24];
  const miniStrip = miniOffsets
    .map((off) => {
      const s = getSlotForOffset(forecast, off);
      const m = bmkgWeatherMeta(s.code);
      const isSelected = off === offsetHours;
      return `
        <div style="flex:1;min-width:36px;text-align:center;padding:4px 2px;border-radius:7px;background:${isSelected ? 'rgba(255,198,27,0.22)' : 'rgba(255,255,255,0.06)'};border:1px solid ${isSelected ? '#ffc61b' : 'rgba(255,255,255,0.1)'};">
          <div style="font-size:9px;color:#9dd4ff;">${off === 0 ? 'Kini' : `+${off}j`}</div>
          <div style="font-size:13px;line-height:1.25;">${m.icon}</div>
          <div style="font-size:10px;font-weight:700;color:#f5f8ff;">${s.temp}°</div>
        </div>
      `;
    })
    .join('');

  return `
    <div style="font-family:'Roboto Condensed',Roboto,sans-serif;color:#f5f8ff;min-width:340px;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:4px;">
        <div>
          <span style="font-size:10px;font-weight:700;letter-spacing:0.4px;text-transform:uppercase;color:#ffc61b;">Prakiraan Cuaca · ${escHtml(offsetLabel)}</span>
          <div style="font-size:15px;font-weight:700;line-height:1.15;">${escHtml(forecast.name)}</div>
        </div>
        <span style="font-size:10px;color:#9dd4ff;white-space:nowrap;">${escHtml(active.dateLabel)} ${escHtml(active.labelHm)} WIB</span>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1.25fr;gap:8px;align-items:stretch;margin-bottom:6px;">
        <div style="display:flex;align-items:center;gap:8px;padding:6px 9px;border-radius:10px;background:${meta.bg};border:1px solid ${meta.border};">
          <span style="font-size:26px;line-height:1;">${meta.icon}</span>
          <div style="line-height:1.15;">
            <div style="font-size:19px;font-weight:700;">${active.temp}°C</div>
            <div style="font-size:11.5px;font-weight:600;color:${meta.accent};">${escHtml(meta.label)}</div>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;font-size:10.5px;">
          <div style="padding:3px 6px;border-radius:6px;background:rgba(255,255,255,0.06);">
            <span style="color:#9dd4ff;">Lembab</span><br/><strong>${active.humidity}%</strong>
          </div>
          <div style="padding:3px 6px;border-radius:6px;background:rgba(255,255,255,0.06);">
            <span style="color:#9dd4ff;">Hujan</span><br/><strong>${active.rainProb}%</strong>
          </div>
          <div style="padding:3px 6px;border-radius:6px;background:rgba(255,255,255,0.06);">
            <span style="color:#9dd4ff;">Curah</span><br/><strong>${active.precipitation.toFixed(1)} mm</strong>
          </div>
          <div style="padding:3px 6px;border-radius:6px;background:rgba(255,255,255,0.06);">
            <span style="color:#9dd4ff;">Angin</span><br/><strong>${active.windSpeed} km/j</strong>
          </div>
        </div>
      </div>
      <div style="display:flex;gap:4px;">${miniStrip}</div>
    </div>
  `;
}
