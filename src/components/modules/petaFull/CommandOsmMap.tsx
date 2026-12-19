/** Clone peta Command Dashboard. Ubah di folder ini tanpa menyentuh dashboard. */
import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { bpsDaerahFor, bpsWilayahFor } from '../../../data/regionMaster';
import { fetchProvincePolygons, prefetchRegionPolygons } from '../../../data/indonesiaRegion';
import { createLeafletBasemap, type MapBasemap } from '../../../utils/leafletBasemap';
import { api } from '../../../api/client';
import { attachCctvLive, cctvIcon, cctvModeButtons, countHtml } from '../../common/cctvMapPopup';

export type { MapBasemap };

type Risk = 'tinggi' | 'sedang' | 'rendah' | 'aman';

const RISK_COLOR: Record<Risk, string> = {
  tinggi: '#ff423a',
  sedang: '#ffaa12',
  rendah: '#ffe729',
  aman: '#16F174',
};

type Score = { total: number; ops: number };

export type MapPin = {
  id: string;
  kind: 'cctv' | 'opsdal' | 'cuaca' | 'poi';
  layer?: 'streaming' | 'traffic' | 'laka' | 'langgar' | 'perlambatan' | 'pidana' | 'blackspot' | 'troublespot' | 'bencana' | 'obvit' | 'ibadah' | 'wisata' | 'poi';
  asset: 'cctv' | 'cctv-offline' | 'rutin' | 'kejadian' | 'patroli';
  iconUrl?: string;
  lat: number;
  lng: number;
  title: string;
  subtitle?: string;
  detail: string;
  kicker: string;
  status: string;
  place: string;
  streamUrl?: string;
  imageUrl?: string | null;
  photos?: Array<{ name: string; url: string }>;
  metaLines?: Array<{ label: string; value: string }>;
  weatherHtml?: string;
  weatherBadgeBg?: string;
  weatherBadgeBorder?: string;
};

export type CommandMapHandle = {
  zoomIn: () => void;
  zoomOut: () => void;
  reset: () => void;
  resize: () => void;
};

const CLUSTER_CATEGORY_META: Record<string, { label: string; color: string; defaultIcon: string }> = {
  streaming: { label: 'CCTV Monitoring', color: '#0284c7', defaultIcon: '/map-pins/cctv.png' },
  traffic: { label: 'CCTV Analitik', color: '#0891b2', defaultIcon: '/map-pins/cctv.png' },
  laka: { label: 'Rawan Kecelakaan', color: '#dc2626', defaultIcon: '/map-pins/gangguan/laka.png' },
  langgar: { label: 'Rawan Pelanggaran', color: '#ea580c', defaultIcon: '/map-pins/gangguan/langgar.png' },
  perlambatan: { label: 'Rawan Perlambatan', color: '#ca8a04', defaultIcon: '/map-pins/gangguan/perlambatan.png' },
  pidana: { label: 'Rawan T.Pidana', color: '#7c3aed', defaultIcon: '/map-pins/gangguan/pidana.png' },
  blackspot: { label: 'Black Spot', color: '#1f2937', defaultIcon: '/map-pins/gangguan/blackspot.png' },
  troublespot: { label: 'Trouble Spot', color: '#db2777', defaultIcon: '/map-pins/gangguan/troublespot.png' },
  bencana: { label: 'Rawan Bencana', color: '#0d9488', defaultIcon: '/map-pins/gangguan/bencana.png' },
  obvit: { label: 'Peta Obvit', color: '#4f46e5', defaultIcon: '/map-pins/poi/pemerintahan.png' },
  ibadah: { label: 'Tempat Ibadah', color: '#16a34a', defaultIcon: '/map-pins/poi/masjid.png' },
  wisata: { label: 'Tempat Wisata', color: '#c026d3', defaultIcon: '/map-pins/poi/pantai.png' },
  poi: { label: 'Lokasi POI', color: '#2563eb', defaultIcon: '/map-pins/rutin.png' },
  patroli: { label: 'Patroli', color: '#1d4ed8', defaultIcon: '/map-pins/patroli.png' },
  rutin: { label: 'Giat Rutin', color: '#65a30d', defaultIcon: '/map-pins/rutin.png' },
  contingency: { label: 'Gangguan', color: '#b91c1c', defaultIcon: '/map-pins/kejadian.png' },
};

function resolveClusterCategoryKey(pin: MapPin): string {
  if (pin.kind === 'cuaca') return 'cuaca';
  if (pin.layer && pin.layer in CLUSTER_CATEGORY_META) return pin.layer;
  if (pin.kind === 'cctv') return 'streaming';
  if (pin.kind === 'poi') return 'poi';
  if (pin.asset === 'patroli') return 'patroli';
  if (pin.asset === 'rutin') return 'rutin';
  return 'contingency';
}

const DEFAULT_PAD = {
  topLeft: [20, 16] as [number, number],
  bottomRight: [56, 56] as [number, number],
};

function riskLevel(score?: Score): Risk {
  if (!score || score.total <= 0) return 'aman';
  if (score.total >= 6) return 'tinggi';
  if (score.total >= 3) return 'sedang';
  return 'rendah';
}

function featureId(feature: { properties?: Record<string, unknown>; id?: unknown }, keys: string[]) {
  const props = feature.properties || {};
  for (const key of keys) {
    const value = props[key];
    if (value != null && String(value).trim()) return String(value).replace(/\./g, '');
  }
  return String(feature.id || '').replace(/\./g, '');
}

function paint(_risk: Risk, selected: boolean, showFill = true) {
  return {
    color: '#4b5563',
    weight: selected ? 2.5 : 1.6,
    dashArray: '6, 4',
    fill: showFill,
    fillColor: '#cbd5e1',
    fillOpacity: showFill ? (selected ? 0.25 : 0.16) : 0,
  };
}

export const CommandOsmMap = forwardRef<CommandMapHandle, {
  poldaId: string;
  polresId: string;
  riskByProvince: Map<string, Score>;
  pins: MapPin[];
  layers: Record<string, boolean>;
  showBoundaryFill?: boolean;
  onMoveCctv?: (id: string, lat: number, lng: number) => Promise<boolean>;
  onSelectPin?: (pin: MapPin) => void;
  onSelectCluster?: (pins: MapPin[]) => void;
  fitPadding?: { topLeft: [number, number]; bottomRight: [number, number] };
  resetMaxZoom?: number;
  basemap?: MapBasemap;
}>(function CommandOsmMap({ poldaId, polresId, riskByProvince, pins, layers, showBoundaryFill = true, onMoveCctv, onSelectPin, onSelectCluster, fitPadding, resetMaxZoom = 6, basemap }, ref) {
  const hostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import('leaflet').Map | null>(null);
  const leafletRef = useRef<typeof import('leaflet') | null>(null);
  const basemapLayer = useRef(createLeafletBasemap());
  const basemapRef = useRef(basemap);
  const layerRef = useRef<import('leaflet').LayerGroup | null>(null);
  const pinGroupRef = useRef<import('leaflet').LayerGroup | null>(null);
  const markersRef = useRef<Array<{ marker: import('leaflet').Marker; pin: MapPin; moduleKey: string; moduleLabel: string; iconUrl: string }>>([]);
  const placeClustersRef = useRef<(L: typeof import('leaflet'), map: import('leaflet').Map) => void>(() => {});
  const homeRef = useRef<import('leaflet').LatLngBounds | null>(null);
  const lastFittedScopeRef = useRef<string | null>(null);
  const riskRef = useRef(riskByProvince);
  const pinsRef = useRef(pins);
  const layersRef = useRef(layers);
  const scopeRef = useRef({ poldaId, polresId });
  const padRef = useRef(fitPadding);
  const moveRef = useRef(onMoveCctv);
  const selectPinRef = useRef(onSelectPin);
  const selectClusterRef = useRef(onSelectCluster);
  const resetZoomRef = useRef(resetMaxZoom);
  basemapRef.current = basemap;
  riskRef.current = riskByProvince;
  pinsRef.current = pins;
  layersRef.current = layers;
  scopeRef.current = { poldaId, polresId };
  padRef.current = fitPadding;
  moveRef.current = onMoveCctv;
  selectPinRef.current = onSelectPin;
  selectClusterRef.current = onSelectCluster;
  resetZoomRef.current = resetMaxZoom;

  const boundsPad = () => ({
    paddingTopLeft: padRef.current?.topLeft || DEFAULT_PAD.topLeft,
    paddingBottomRight: padRef.current?.bottomRight || DEFAULT_PAD.bottomRight,
  });

  useImperativeHandle(ref, () => ({
    zoomIn: () => mapRef.current?.zoomIn(),
    zoomOut: () => mapRef.current?.zoomOut(),
    reset: () => {
      const map = mapRef.current;
      const home = homeRef.current;
      if (map && home) map.fitBounds(home, { ...boundsPad(), maxZoom: resetZoomRef.current });
    },
    resize: () => mapRef.current?.invalidateSize(),
  }));

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let stop = false;
    let observer: ResizeObserver | null = null;
    prefetchRegionPolygons();

    void import('leaflet').then(({ default: L }) => {
      if (stop || !hostRef.current) return;
      const map = L.map(hostRef.current, {
        center: [-2.4, 118],
        zoom: 5,
        zoomControl: false,
        attributionControl: false,
        minZoom: 4,
        maxZoom: 18,
      });
      L.control.attribution({ position: 'bottomleft', prefix: false }).addTo(map);
      leafletRef.current = L;
      basemapLayer.current.apply(L, map, basemapRef.current);
      layerRef.current = L.layerGroup().addTo(map);
      pinGroupRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;
      map.on('zoomend', () => placeClustersRef.current(L, map));
      observer = new ResizeObserver(() => {
        if (!stop) map.invalidateSize();
      });
      observer.observe(hostRef.current);
      window.requestAnimationFrame(() => map.invalidateSize());
      void draw(L, map);
    });

    return () => {
      stop = true;
      observer?.disconnect();
      basemapLayer.current.clear();
      mapRef.current?.remove();
      mapRef.current = null;
      leafletRef.current = null;
      layerRef.current = null;
      pinGroupRef.current = null;
      markersRef.current = [];
      lastFittedScopeRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!map || !L) return;
    basemapLayer.current.apply(L, map, basemap);
  }, [basemap]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    let stop = false;
    void import('leaflet').then(({ default: L }) => {
      if (stop || !mapRef.current) return;
      void draw(L, mapRef.current);
    });
    return () => {
      stop = true;
    };
  }, [poldaId, polresId, riskByProvince, pins, layers, showBoundaryFill]);

  async function draw(L: typeof import('leaflet'), map: import('leaflet').Map) {
    const group = layerRef.current;
    if (!group) return;
    group.clearLayers();
    const { poldaId: provinceToken, polresId: regencyToken } = scopeRef.current;
    const regencyBps = bpsWilayahFor(regencyToken);
    const provinceBps = bpsDaerahFor(provinceToken) || (regencyBps.length >= 2 ? regencyBps.slice(0, 2) : '');
    const scores = riskRef.current;

    const scoreFor = (id: string) => {
      const direct = scores.get(id);
      if (direct) return direct;
      for (const [key, value] of scores) {
        if (bpsDaerahFor(key) === id || bpsWilayahFor(key) === id) return value;
      }
      return undefined;
    };
    const tone = (id: string, selected: boolean) => paint(riskLevel(scoreFor(id)), selected, showBoundaryFill);

    const scopeKey = `${provinceBps}|${regencyBps}`;
    const fit = (bounds: import('leaflet').LatLngBounds, maxZoom: number) => {
      if (!bounds.isValid()) return;
      homeRef.current = bounds;
      if (lastFittedScopeRef.current === scopeKey) return;
      lastFittedScopeRef.current = scopeKey;
      window.setTimeout(() => {
        if (!map.getContainer()?.isConnected) return;
        map.invalidateSize();
        map.fitBounds(bounds, { ...boundsPad(), maxZoom });
      }, 80);
    };

    try {
      const [provinces, regencies] = await Promise.all([
        fetchProvincePolygons(),
        provinceBps
          ? fetch(`/geojson/regencies/${provinceBps}.geojson`).then((res) => (res.ok ? res.json() : null)).catch(() => null)
          : Promise.resolve(null),
      ]);
      if (mapRef.current !== map) return;

      if (!provinceBps) {
        const layer = L.geoJSON(provinces, {
          style: (feature) => {
            const id = featureId(feature || {}, ['KODE_PROV', 'id']);
            return tone(id, false);
          },
          onEachFeature: (feature, shape) => {
            const name = String(feature.properties?.PROVINSI || 'Provinsi');
            const id = featureId(feature, ['KODE_PROV', 'id']);
            const level = riskLevel(scoreFor(id));
            shape.bindTooltip(`${name} · ${level}`, { sticky: true, direction: 'top', className: 'command-risk-tip' });
          },
        });
        group.addLayer(layer);
        fit(layer.getBounds(), 5);
        paintPins(L, map);
        return;
      }

      if (regencies) {
        const layer = L.geoJSON(regencies, {
          filter: (feature) => {
            const id = featureId(feature, ['id', 'KDPKAB']);
            const provinceId = String(feature.properties?.province_id || id.slice(0, 2));
            if (regencyBps) return id === regencyBps;
            return provinceId === provinceBps;
          },
          style: (feature) => {
            const id = featureId(feature || {}, ['id', 'KDPKAB']);
            return tone(id, id === regencyBps);
          },
          onEachFeature: (feature, shape) => {
            const id = featureId(feature, ['id', 'KDPKAB']);
            const name = String(feature.properties?.name || feature.properties?.shapeName || 'Kab/Kota');
            shape.bindTooltip(`${name} · ${riskLevel(scoreFor(id))}`, { sticky: true, direction: 'top', className: 'command-risk-tip' });
          },
        });
        group.addLayer(layer);
        const bounds = layer.getBounds();
        if (bounds.isValid()) {
          fit(bounds, regencyBps ? 12 : 8);
          paintPins(L, map);
          return;
        }
      }

      const fallback = L.geoJSON(provinces, {
        filter: (feature) => featureId(feature, ['KODE_PROV', 'id']) === provinceBps,
        style: () => tone(provinceBps, true),
        onEachFeature: (feature, shape) => {
          shape.bindTooltip(String(feature.properties?.PROVINSI || 'Provinsi'), { sticky: true });
        },
      });
      group.addLayer(fallback);
      fit(fallback.getBounds(), 8);
    } catch (error) {
      console.error(error);
    }
    paintPins(L, map);
  }

  function paintPins(L: typeof import('leaflet'), map: import('leaflet').Map) {
    const show = layersRef.current;
    const esc = (value: string) => value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
    const markers: Array<{ marker: import('leaflet').Marker; pin: MapPin; moduleKey: string; moduleLabel: string; iconUrl: string }> = [];
    pinsRef.current.forEach((pin) => {
      if (pin.layer) {
        if (show[pin.layer] === false) return;
      } else if (pin.kind === 'cctv' && show.cctv === false) {
        return;
      } else if (pin.kind === 'opsdal' && show.operasi === false) {
        return;
      }
      const isWeather = pin.kind === 'cuaca';
      const moduleKey = resolveClusterCategoryKey(pin);
      const categoryMeta = CLUSTER_CATEGORY_META[moduleKey];
      const moduleLabel = isWeather ? 'Cuaca' : (categoryMeta?.label || 'Lokasi');
      const editable = pin.kind === 'cctv' && Boolean(moveRef.current);
      const pinImgSrc = pin.iconUrl || categoryMeta?.defaultIcon || `/map-pins/${pin.asset}.png`;
      const marker = L.marker([pin.lat, pin.lng], {
        draggable: editable,
        zIndexOffset: isWeather ? 500 : 0,
        icon: L.divIcon({
          className: 'gis-pin-icon',
          html:
            isWeather
              ? `<div style="display:inline-flex;align-items:center;gap:4px;padding:3px 8px;border-radius:999px;background:${pin.weatherBadgeBg || 'rgba(4,21,49,0.92)'};border:1.5px solid ${pin.weatherBadgeBorder || '#1594e6'};color:#f5f8ff;font-size:11.5px;font-weight:700;white-space:nowrap;box-shadow:0 3px 10px rgba(0,0,0,0.5);transform:translate(-50%,-50%);">${esc(pin.subtitle || '')}</div>`
              : `<div class="gis-asset-pin"><img class="gis-asset-pin-art" src="${esc(pinImgSrc)}" alt="" /></div>`,
          iconSize: isWeather ? [0, 0] : [44, 50],
          iconAnchor: isWeather ? [0, 0] : [22, 48],
          popupAnchor: isWeather ? [0, -14] : [0, -44],
        }),
      });
      if (isWeather) {
        marker.bindTooltip(`${pin.title} · ${pin.detail}`, { direction: 'top', offset: [0, -14], opacity: 0.96 });
      }
      if (editable) marker.dragging?.disable();
      const tone = /offline/i.test(pin.status) ? 'offline' : /gangguan/i.test(pin.status) ? 'gangguan' : /online|selesai/i.test(pin.status) ? 'online' : '';
      const editButton = editable
        ? '<button type="button" class="cctv-edit">Edit posisi</button><div class="cctv-hint" hidden></div>'
        : '';
      const cameraId = pin.kind === 'cctv' && pin.id.startsWith('cctv-') ? pin.id.slice(5) : '';
      const cleanPlace = pin.place && !/^indstream$/i.test(pin.place.trim()) ? pin.place : '';
      const hideKicker = pin.kind === 'cctv' && /cctv\s+streaming/i.test(pin.kicker || '');
      const photoList = (pin.photos && pin.photos.length > 0)
        ? pin.photos.filter((p) => Boolean(p?.url))
        : (pin.imageUrl ? [{ name: pin.title, url: pin.imageUrl }] : []);
      const metaHtml = (pin.metaLines && pin.metaLines.length > 0)
        ? `<div style="margin-top:6px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 8px;padding:6px 8px;border-radius:8px;background:rgba(7,33,77,0.75);border:1px solid rgba(21,148,230,0.28);font-size:11px;">${pin.metaLines
            .filter((m) => m.value)
            .map((m) => `<div style="min-width:0;"><div style="color:#9dd4ff;font-size:9.5px;text-transform:uppercase;letter-spacing:0.04em;">${esc(m.label)}</div><div style="color:#f4f8ff;font-weight:600;word-break:break-word;">${esc(m.value)}</div></div>`)
            .join('')}</div>`
        : '';
      const photosHtml = photoList.length > 0
        ? `<div style="margin-top:8px;display:grid;grid-template-columns:${photoList.length > 1 ? 'repeat(2,minmax(0,1fr))' : '1fr'};gap:6px;">${photoList
            .slice(0, 3)
            .map(
              (p) => `<a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer" style="display:block;overflow:hidden;border-radius:8px;border:1px solid rgba(56,189,248,0.35);background:#021024;"><img src="${esc(p.url)}" alt="${esc(p.name || pin.title)}" loading="lazy" style="width:100%;height:${photoList.length > 1 ? '92px' : '148px'};object-fit:cover;display:block;" onerror="this.parentElement.style.display='none'" /></a>`,
            )
            .join('')}</div>`
        : '';
      marker.bindPopup(
        isWeather && pin.weatherHtml
          ? `<div class="cctv-pop" style="padding:2px;">${pin.weatherHtml}</div>`
          : `
        <div class="cctv-pop">
          ${hideKicker ? '' : `<div class="cctv-kicker">${esc(pin.kicker)}</div>`}
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <div class="cctv-title" style="margin-bottom:0;flex:1;min-width:0;">${esc(pin.title)}</div>
            <span class="cctv-status ${tone}" style="flex-shrink:0;">${esc(pin.status || '-')}</span>
          </div>
          <div class="cctv-meta" style="margin-top:2px;margin-bottom:2px;">
            <span>${esc(pin.detail)}</span>
            ${cleanPlace ? `<span style="opacity:0.75;font-size:11px;">${esc(cleanPlace)}</span>` : ''}
          </div>
          ${metaHtml}
          ${photosHtml}
          ${cameraId ? cctvModeButtons() : ''}
          ${editButton}
        </div>
      `,
        {
          maxWidth: 520,
          minWidth: 380,
          className: 'cctv-popup',
          autoPan: true,
          keepInView: true,
          autoPanPaddingTopLeft: L.point(68, 72),
          autoPanPaddingBottomRight: L.point(24, 96),
          closeOnClick: !cameraId,
        },
      );
      marker.off('click');
      marker.on('click', () => {
        selectPinRef.current?.(pin);
        if (isWeather) {
          marker.openPopup();
          return;
        }
        const zoom = 16;
        const center = map.getCenter();
        const alreadyThere = map.getZoom() >= zoom
          && Math.abs(center.lat - pin.lat) < 0.0002
          && Math.abs(center.lng - pin.lng) < 0.0002;
        if (alreadyThere) {
          marker.openPopup();
          return;
        }
        map.once('moveend', () => marker.openPopup());
        map.flyTo([pin.lat, pin.lng], zoom, { duration: 0.6 });
      });
      if (editable) {
        let start = marker.getLatLng();
        marker.on('dragstart', () => { start = marker.getLatLng(); });
        marker.on('dragend', () => {
          const next = marker.getLatLng();
          marker.dragging?.disable();
          const cctvId = pin.id.startsWith('cctv-') ? pin.id.slice(5) : pin.id;
          void moveRef.current?.(cctvId, next.lat, next.lng).then((saved) => {
            if (!saved) marker.setLatLng(start);
          });
        });
        marker.on('popupopen', () => {
          const root = marker.getPopup()?.getElement();
          const edit = root?.querySelector('.cctv-edit') as HTMLButtonElement | null;
          if (!edit || edit.dataset.bound === '1') return;
          edit.dataset.bound = '1';
          edit.addEventListener('click', (event) => {
            event.preventDefault();
            event.stopPropagation();
            marker.dragging?.enable();
            const hint = root?.querySelector('.cctv-hint');
            if (hint) {
              hint.textContent = 'Geser pin untuk memindahkan titik.';
              hint.removeAttribute('hidden');
            }
            edit.hidden = true;
          });
        });
      }
      if (cameraId) {
        let stopLive: (() => void) | undefined;
        let hold = false;
        let acted = 0;
        let view: 'stream' | 'data' = 'stream';
        const popupRoot = () => marker.getPopup()?.getElement() ?? null;
        const fitPopup = () => {
          const popup = marker.getPopup() as unknown as { _map?: unknown; _updateLayout?: () => void; _updatePosition?: () => void; _adjustPan?: () => void } | undefined;
          if (!popup?._map) return;
          popup._updateLayout?.();
          popup._updatePosition?.();
          popup._adjustPan?.();
        };
        const markMode = (mode: 'stream' | 'data') => {
          popupRoot()?.querySelectorAll('.cctv-choice').forEach((choice) => {
            choice.classList.toggle('active', choice.getAttribute('data-mode') === mode);
          });
        };
        const showStream = () => {
          const root = popupRoot();
          const shot = root?.querySelector('.cctv-shot') as HTMLElement | null;
          const count = root?.querySelector('.cctv-count') as HTMLElement | null;
          view = 'stream';
          markMode('stream');
          if (count) count.hidden = true;
          if (!shot) return;
          shot.hidden = false;
          shot.style.display = 'flex';
          stopLive?.();
          stopLive = attachCctvLive(shot, cameraId, fitPopup, pin.streamUrl);
          window.requestAnimationFrame(fitPopup);
        };
        const showData = () => {
          const root = popupRoot();
          const shot = root?.querySelector('.cctv-shot') as HTMLElement | null;
          const count = root?.querySelector('.cctv-count') as HTMLElement | null;
          view = 'data';
          markMode('data');
          stopLive?.();
          stopLive = undefined;
          if (shot) {
            shot.hidden = true;
            shot.style.display = '';
          }
          if (!count) return;
          count.hidden = false;
          const facts = [pin.detail, pin.place]
            .filter((text) => Boolean(text) && !/^indstream$/i.test(String(text).trim()))
            .map((text) => `<div class="cctv-fact">${cctvIcon('pin')}<span>${esc(text)}</span></div>`)
            .join('');
          const camera = `<div><div class="cctv-count-title">${cctvIcon('camera')}Data kamera</div>${facts || '<div class="cctv-note">Belum ada rincian kamera.</div>'}</div>`;
          count.innerHTML = `<div class="cctv-data-wide">${camera}<div><div class="cctv-count-title">${cctvIcon('chart')}Hasil hitungan</div><div class="cctv-note">Memuat hitungan...</div></div></div>`;
          window.requestAnimationFrame(fitPopup);
          void api.cctvHasil(cameraId, { image: false, namaCctv: pin.title }).then((hasil) => {
            if (!count.isConnected) return;
            count.innerHTML = `<div class="cctv-data-wide">${camera}<div>${countHtml(hasil.hitungan)}</div></div>`;
            fitPopup();
          }).catch(() => {
            if (!count.isConnected) return;
            count.innerHTML = `<div class="cctv-data-wide">${camera}<div><div class="cctv-count-title">${cctvIcon('chart')}Hasil hitungan</div><div class="cctv-note">Hitungan belum bisa dimuat.</div></div></div>`;
            fitPopup();
          });
        };
        marker.on('popupopen', (event) => {
          const popup = (event as { popup?: { getElement?: () => HTMLElement | null } }).popup;
          const root = popup?.getElement?.() ?? popupRoot();
          if (!root) return;
          if (root.getAttribute('data-cctv-bound') !== '1') {
            root.setAttribute('data-cctv-bound', '1');
            const onControl = (ev: Event) => {
              const raw = ev.target;
              const el = (raw instanceof Element ? raw : raw instanceof Node ? raw.parentElement : null)
                ?.closest('.cctv-choice, .cctv-edit') as HTMLElement | null;
              if (!el || !root.contains(el)) return;
              hold = true;
              window.setTimeout(() => {
                if (marker.isPopupOpen()) hold = false;
              }, 700);
              if (el.classList.contains('cctv-edit')) return;
              ev.preventDefault();
              ev.stopPropagation();
              if (ev.type === 'click') return;
              const now = Date.now();
              if (now - acted < 500) return;
              acted = now;
              if (el.getAttribute('data-mode') === 'data') showData();
              else showStream();
            };
            root.addEventListener('pointerdown', onControl, true);
            root.addEventListener('mousedown', onControl, true);
            root.addEventListener('click', onControl, true);
          }
          if (view === 'data') showData();
          else showStream();
        });
        marker.on('popupclose', () => {
          stopLive?.();
          stopLive = undefined;
          if (!hold) return;
          window.setTimeout(() => {
            const keep = hold;
            hold = false;
            if (keep && !marker.isPopupOpen()) marker.openPopup();
          }, 40);
        });
      }
      markers.push({ marker, pin, moduleKey, moduleLabel, iconUrl: pinImgSrc });
    });
    markersRef.current = markers;
    placeClusters(L, map);
  }

  function placeClusters(L: typeof import('leaflet'), map: import('leaflet').Map) {
    const pinGroup = pinGroupRef.current;
    if (!pinGroup) return;
    pinGroup.clearLayers();
    const markers = markersRef.current;
    const zoom = map.getZoom();
    if (zoom >= 13 || markers.length < 2) {
      markers.forEach((item) => pinGroup.addLayer(item.marker));
      return;
    }
    const cell = 180 / (2 ** zoom);
    const buckets = new Map<string, typeof markers>();
    markers.forEach((item) => {
      if (item.moduleKey === 'cuaca') {
        pinGroup.addLayer(item.marker);
        return;
      }
      const at = item.marker.getLatLng();
      const key = `${item.moduleKey}:${Math.floor(at.lat / cell)}:${Math.floor(at.lng / cell)}`;
      const bucket = buckets.get(key);
      if (bucket) bucket.push(item);
      else buckets.set(key, [item]);
    });
    const esc = (value: string) => value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
    buckets.forEach((list) => {
      if (list.length === 1) {
        pinGroup.addLayer(list[0].marker);
        return;
      }
      let lat = 0;
      let lng = 0;
      list.forEach((item) => {
        const at = item.marker.getLatLng();
        lat += at.lat;
        lng += at.lng;
      });
      lat /= list.length;
      lng /= list.length;
      const first = list[0];
      const meta = CLUSTER_CATEGORY_META[first.moduleKey];
      const label = first.moduleLabel;
      const bg = meta?.color || '#1d4ed8';
      const clusterIconUrl = meta?.defaultIcon || first.iconUrl;
      const cluster = L.marker([lat, lng], {
        icon: L.divIcon({
          className: 'gis-cluster-icon',
          html: `<span class="gis-cluster" style="background:${bg}"><img class="gis-cluster-img" src="${esc(clusterIconUrl)}" alt="" /><span class="gis-cluster-count">${list.length}</span></span>`,
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        }),
        zIndexOffset: 900,
      });
      cluster.bindTooltip(`${list.length} ${label}. Klik untuk memecah.`, { direction: 'top', opacity: 0.95 });
      cluster.on('click', () => {
        selectClusterRef.current?.(list.map((item) => item.pin));
        const bounds = L.latLngBounds(list.map((item) => item.marker.getLatLng()));
        const sameSpot = bounds.getNorthEast().equals(bounds.getSouthWest());
        if (sameSpot) {
          map.flyTo(bounds.getCenter(), Math.min(zoom + 3, 16), { duration: 0.55 });
          return;
        }
        map.flyToBounds(bounds.pad(0.4), { maxZoom: 16, duration: 0.55 });
      });
      pinGroup.addLayer(cluster);
    });
  }
  placeClustersRef.current = placeClusters;

  return <div ref={hostRef} className="command-osm-map absolute inset-0" />;
});
