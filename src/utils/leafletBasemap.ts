import GoogleMutant from 'leaflet.gridlayer.googlemutant';
import { getAuthToken } from '../api/client';

export type MapBasemap = 'gelap' | 'terang' | 'satelit';

export const MAP_BASEMAP_MODES: { id: MapBasemap; label: string }[] = [
  { id: 'gelap', label: 'Gelap' },
  { id: 'terang', label: 'Terang' },
  { id: 'satelit', label: 'Satelit' },
];

type BasemapSpec = {
  url: string;
  attribution: string;
  subdomains?: string;
  labels?: string;
};

const OSM_BASEMAP: BasemapSpec = {
  url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
  attribution: '&copy; OpenStreetMap',
  subdomains: 'abc',
};

const CARTO_DARK: BasemapSpec = {
  url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
  attribution: '&copy; OpenStreetMap &copy; CARTO',
  subdomains: 'abcd',
};

const CARTO_LIGHT: BasemapSpec = {
  url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
  attribution: '&copy; OpenStreetMap &copy; CARTO',
  subdomains: 'abcd',
};

const SATELLITE: BasemapSpec = {
  url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  attribution: 'Tiles &copy; Esri',
  labels: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
};

const GOOGLE_NIGHT: object[] = [
  { elementType: 'geometry', stylers: [{ color: '#242f3e' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#242f3e' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#746855' }] },
  { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: '#d59563' }] },
  { featureType: 'poi', elementType: 'labels.text.fill', stylers: [{ color: '#d59563' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#263c3f' }] },
  { featureType: 'poi.park', elementType: 'labels.text.fill', stylers: [{ color: '#6b9a76' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#38414e' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#212a37' }] },
  { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: '#9ca5b3' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#746855' }] },
  { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: '#1f2835' }] },
  { featureType: 'road.highway', elementType: 'labels.text.fill', stylers: [{ color: '#f3d19c' }] },
  { featureType: 'transit', elementType: 'geometry', stylers: [{ color: '#2f3948' }] },
  { featureType: 'transit.station', elementType: 'labels.text.fill', stylers: [{ color: '#d59563' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#17263c' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#515c6d' }] },
  { featureType: 'water', elementType: 'labels.text.stroke', stylers: [{ color: '#17263c' }] },
];

let googleKeyPromise: Promise<string> | null = null;
let googleScriptPromise: Promise<void> | null = null;
let mutantPatched = false;

function googleMapsKey(): Promise<string> {
  const envKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
  if (envKey) return Promise.resolve(envKey);

  if (!googleKeyPromise) {
    googleKeyPromise = fetch('/api/maps/google-key', {
      headers: {
        ...(getAuthToken() ? { Authorization: `Bearer ${getAuthToken()}` } : {}),
      },
    }).then(async (res) => {
      const body = await res.json().catch(() => ({})) as { key?: string };
      if (!res.ok || !body.key) throw new Error('Kunci peta Google tidak tersedia.');
      return body.key;
    }).catch((err) => {
      googleKeyPromise = null;
      throw err;
    });
  }
  return googleKeyPromise;
}

function patchMutantMapOptions() {
  if (mutantPatched) return;
  mutantPatched = true;
  const proto = GoogleMutant.prototype as unknown as {
    _initMutant: () => void;
    _smLiteExtra?: Record<string, unknown>;
  };
  const original = proto._initMutant;
  proto._initMutant = function (this: { _smLiteExtra?: Record<string, unknown> }) {
    const maps = (window as unknown as {
      google?: { maps?: { Map: new (el: HTMLElement, opts: object) => object } };
    }).google?.maps;
    const extra = this._smLiteExtra;
    if (!maps || !extra) return original.call(this);
    const Original = maps.Map;
    const Wrapped = function (el: HTMLElement, opts: object) {
      return new Original(el, { ...opts, ...extra });
    } as unknown as typeof Original;
    Wrapped.prototype = Original.prototype;
    maps.Map = Wrapped;
    try {
      return original.call(this);
    } finally {
      maps.Map = Original;
    }
  };
}

function loadGoogleMaps(key: string): Promise<void> {
  const ready = () => Boolean((window as unknown as { google?: { maps?: { Map?: unknown } } }).google?.maps?.Map);
  if (ready()) return Promise.resolve();
  if (!googleScriptPromise) {
    googleScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}`;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        googleScriptPromise = null;
        reject(new Error('Google Maps gagal dimuat.'));
      };
      document.head.appendChild(script);
    });
  }
  return googleScriptPromise;
}

type LeafletNS = typeof import('leaflet');

export type LeafletBasemap = {
  apply: (L: LeafletNS, map: import('leaflet').Map, mode?: MapBasemap) => void;
  clear: () => void;
};

/** Lapisan peta yang sama dengan Smart Dashboard: Google gelap, terang, dan satelit. */
export function createLeafletBasemap(): LeafletBasemap {
  let token = 0;
  let tile: import('leaflet').Layer | null = null;
  let label: import('leaflet').TileLayer | null = null;

  const paintRaster = (L: LeafletNS, map: import('leaflet').Map, spec: BasemapSpec) => {
    const tiles = L.tileLayer(spec.url, {
      maxZoom: 19,
      attribution: spec.attribution,
      ...(spec.subdomains ? { subdomains: spec.subdomains } : {}),
    }).addTo(map);
    tile = tiles;
    label = spec.labels
      ? L.tileLayer(spec.labels, { maxZoom: 19, opacity: 0.95 }).addTo(map)
      : null;
  };

  const apply = (L: LeafletNS, map: import('leaflet').Map, mode?: MapBasemap) => {
    const current = ++token;
    tile?.remove();
    label?.remove();
    tile = null;
    label = null;
    map.getContainer().style.background = mode === 'terang' ? '#e7eef5' : '#071426';

    if (mode === 'gelap' || mode === 'terang' || mode === 'satelit') {
      const fallback = mode === 'satelit' ? SATELLITE : mode === 'gelap' ? CARTO_DARK : CARTO_LIGHT;
      void googleMapsKey()
        .then((key) => loadGoogleMaps(key))
        .then(() => {
          if (current !== token) return;
          patchMutantMapOptions();
          const colorScheme = (window as unknown as {
            google?: { maps?: { ColorScheme?: { DARK?: unknown } } };
          }).google?.maps?.ColorScheme?.DARK;
          const layer = new GoogleMutant({
            type: mode === 'satelit' ? 'hybrid' : 'roadmap',
            maxZoom: 19,
            styles: mode === 'gelap' ? GOOGLE_NIGHT : [],
          });
          if (mode === 'gelap' && colorScheme) {
            (layer as unknown as { _smLiteExtra?: Record<string, unknown> })._smLiteExtra = { colorScheme };
          }
          tile = layer.addTo(map);
        })
        .catch(() => {
          if (current !== token) return;
          paintRaster(L, map, fallback);
        });
      return;
    }

    paintRaster(L, map, OSM_BASEMAP);
  };

  const clear = () => {
    token += 1;
    tile?.remove();
    label?.remove();
    tile = null;
    label = null;
  };

  return { apply, clear };
}
