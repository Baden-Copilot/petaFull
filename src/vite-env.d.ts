/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_GOOGLE_MAPS_API_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module 'leaflet.gridlayer.googlemutant' {
  import type * as L from 'leaflet';
  const GoogleMutant: {
    new (options?: Record<string, unknown>): L.GridLayer;
    prototype: unknown;
  };
  export default GoogleMutant;
}

