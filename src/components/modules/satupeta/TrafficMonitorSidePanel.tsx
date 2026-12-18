import React, { useMemo, useState } from 'react';
import type { CctvItem } from '../../../types';

type CameraZone = 'semua' | 'dalam_kota' | 'batas_kota' | 'obvit' | 'tol' | 'batas_provinsi';
type CameraDirection = 'semua' | 'IN' | 'OUT';

const CAMERA_CATEGORY_TABS: ReadonlyArray<{ id: CameraZone; label: string; match: string }> = [
  { id: 'semua', label: 'Semua', match: '' },
  { id: 'dalam_kota', label: 'Dalam Kota', match: 'DALAM KOTA' },
  { id: 'batas_kota', label: 'Batas Kota', match: 'BATAS KOTA' },
  { id: 'obvit', label: 'Obvit', match: 'OBVIT' },
  { id: 'tol', label: 'Tol', match: 'TOL' },
  { id: 'batas_provinsi', label: 'Batas Provinsi', match: 'BATAS PROVINSI' },
];

const LEGEND_ITEMS: Array<{
  id: string;
  label: string;
  bg?: string;
  icon: string;
  toggleKey?: string;
}> = [
  { id: 'cctv', label: 'CCTV', bg: '#048bff', icon: '/figma-tmc/5ca6d1055d5d77bb.svg', toggleKey: 'streaming' },
  { id: 'petugas', label: 'Petugas', bg: '#087cf1', icon: '/figma-tmc/fe4066214b4ecad2.svg', toggleKey: 'traffic' },
  { id: 'patroli', label: 'Patroli', bg: '#087cf1', icon: '/figma-tmc/1da6a07570bd5826.svg', toggleKey: 'langgar' },
  { id: 'kejadian', label: 'Kejadian', bg: '#f42f31', icon: '/figma-tmc/5460478272bc5b54.svg', toggleKey: 'laka' },
  { id: 'kesehatan', label: 'Kesehatan', bg: '#ff1730', icon: '/figma-tmc/435f45874c4a625a.svg', toggleKey: 'bencana' },
  { id: 'wisata', label: 'Wisata', bg: '#943cf4', icon: '/figma-tmc/3616f97f77ee3f19.svg' },
  { id: 'ibadah', label: 'Ibadah', bg: '#0bd777', icon: '/figma-tmc/17ace1d8a79e8400.svg' },
  { id: 'terminal', label: 'Terminal', bg: '#f9ad05', icon: '/figma-tmc/83eb598a9bc15c2f.svg' },
  { id: 'jalan', label: 'Jalan', icon: '/figma-tmc/0ebef6c6ed8b75f8.svg' },
  { id: 'batas', label: 'Batas Wilayah', icon: '/figma-tmc/0fb26e71969df44b.svg' },
];

/** Legenda peta yang ditempatkan di dalam area map (kanan bawah/tengah, tidak menumpuk kontrol lain). */
export const MapLegendOverlay: React.FC<{
  layers: Record<string, boolean>;
  onToggleLayer: (key: string) => void;
}> = ({ layers, onToggleLayer }) => {
  const [legendOpen, setLegendOpen] = useState(true);

  return (
    <div
      className="pointer-events-auto flex max-h-[calc(100%-64px)] w-[160px] flex-col rounded-[14px] border border-[#0a69b5] bg-gradient-to-b from-[#06244e]/95 to-[#031431]/95 px-2.5 py-2 font-['Roboto_Condensed',Roboto,sans-serif] shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-sm"
      data-node-id="2:117"
    >
      <button
        type="button"
        onClick={() => setLegendOpen((v) => !v)}
        className="flex w-full shrink-0 items-center justify-between text-left"
        data-node-id="2:118"
      >
        <span className="text-[16px] font-bold text-[#f4f8ff]">Legenda</span>
        <img
          src="/figma-tmc/26be4d1ca13695a2.svg"
          alt=""
          className={`size-[15px] transition-transform ${legendOpen ? '' : 'rotate-180'}`}
        />
      </button>

      {legendOpen ? (
        <div className="mt-1.5 flex flex-col gap-1 overflow-y-auto pr-0.5" data-node-id="2:122">
          {LEGEND_ITEMS.map((item) => {
            const enabled = item.toggleKey ? layers[item.toggleKey] !== false : true;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => item.toggleKey && onToggleLayer(item.toggleKey)}
                className={`flex items-center gap-2 rounded-md px-0.5 py-0.5 text-left transition ${
                  item.toggleKey ? 'cursor-pointer hover:bg-white/10' : 'cursor-default'
                } ${enabled ? 'opacity-100' : 'opacity-40'}`}
              >
                {item.bg ? (
                  <span
                    className="flex size-[22px] shrink-0 items-center justify-center rounded-full"
                    style={{ backgroundColor: item.bg }}
                  >
                    <img src={item.icon} alt="" className="size-[15px]" />
                  </span>
                ) : (
                  <img src={item.icon} alt="" className="size-[22px] shrink-0" />
                )}
                <span className="truncate text-[13.5px] text-[#f4f8ff]">{item.label}</span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
};

export const TrafficMonitorSidePanel: React.FC<{
  cctvList: CctvItem[];
  countingRows?: Array<Record<string, unknown>>;
  selectedCctvId?: string | null;
  onSelectCctv?: (item: CctvItem) => void;
}> = ({ cctvList, countingRows = [], selectedCctvId, onSelectCctv }) => {
  const [zone, setZone] = useState<CameraZone>('semua');
  const [direction, setDirection] = useState<CameraDirection>('semua');
  const [filterOpen, setFilterOpen] = useState(false);
  const [pickedIdx, setPickedIdx] = useState(0);

  const topVolumes = useMemo(() => {
    const byName = new Map<string, number>();
    for (const row of countingRows) {
      const name = String(row.nama_cctv || row.namaCctv || row.nama_titik || row.id_datacctv || '').trim();
      if (!name) continue;
      const total = Number(row.total ?? (Number(row.motor || 0) + Number(row.minibus || 0) + Number(row.bus || 0) + Number(row.truck || 0)));
      if (Number.isFinite(total)) {
        byName.set(name, (byName.get(name) || 0) + total);
      }
    }
    const entries = Array.from(byName.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    if (entries.length > 0) {
      const max = Math.max(1, entries[0][1]);
      return entries.map(([name, count], idx) => ({
        rank: idx + 1,
        name,
        count: new Intl.NumberFormat('id-ID').format(Math.round(count)),
        pct: Math.max(12, Math.round((count / max) * 100)),
      }));
    }

    return cctvList.slice(0, 5).map((cam, idx) => ({
      rank: idx + 1,
      name: cam.nama_titik || cam.id_datacctv,
      count: /offline/i.test(cam.status_koneksi || '') ? 'Offline' : 'Online',
      pct: /offline/i.test(cam.status_koneksi || '') ? 20 : 85 - idx * 10,
    }));
  }, [countingRows, cctvList]);

  const filteredCameras = useMemo(() => {
    return cctvList.filter((cam) => {
      if (direction !== 'semua') {
        const camDir = String(cam.status_cctv || '').trim().toUpperCase();
        if (camDir !== direction) return false;
      }
      if (zone === 'semua') return true;
      const target = CAMERA_CATEGORY_TABS.find((t) => t.id === zone)?.match || '';
      const camCat = String(cam.category || '').trim().toUpperCase();
      if (camCat) {
        return camCat === target;
      }
      const text = `${cam.nama_titik || ''} ${cam.penempatan || ''} ${cam.fungsicctv || ''}`.toLowerCase();
      if (zone === 'tol') return /\btol\b|mandalika|semanggi|pasteur|waru/.test(text);
      if (zone === 'dalam_kota') return /dalam kota|arteri|simpang|bundaran|jalan|jl\./.test(text);
      if (zone === 'batas_kota') return /batas kota/.test(text);
      if (zone === 'obvit') return /obvit|objek vital/.test(text);
      if (zone === 'batas_provinsi') return /batas provinsi|perbatasan|pelabuhan/.test(text);
      return true;
    });
  }, [cctvList, zone, direction]);

  const selectedCamera = selectedCctvId
    ? cctvList.find((cam) => cam.id_datacctv === selectedCctvId)
    : undefined;
  const activeCamera =
    selectedCamera || filteredCameras[pickedIdx % Math.max(1, filteredCameras.length)] || cctvList[0];

  return (
    <div
      className="flex min-h-0 w-full shrink-0 flex-col gap-2 overflow-y-auto font-['Roboto_Condensed',Roboto,sans-serif] xl:w-[346px]"
      data-node-id="2:173"
    >
      {/* CCTV Live */}
      <div
        className="relative flex flex-col gap-1.5 rounded-[14px] border border-[#0a69b5] bg-gradient-to-b from-[#06244e] to-[#031431] p-2.5 shadow-[inset_0_0_12px_rgba(10,105,181,0.22)]"
        data-node-id="2:174"
      >
        <div className="flex items-center gap-2" data-node-id="2:175">
          <img src="/figma-tmc/10b0115c0d3e99ca.svg" alt="" className="size-[18px] shrink-0" />
          <span className="flex-1 text-[18px] font-bold text-[#f4f8ff]">CCTV Live</span>
          <button
            type="button"
            onClick={() => setFilterOpen((v) => !v)}
            className={`flex items-center gap-1 rounded-[7px] border px-2 py-0.5 text-[11.5px] font-semibold transition ${
              filterOpen || zone !== 'semua' || direction !== 'semua'
                ? 'border-[#ffcc32] bg-[#ffcc32] text-[#101d2b]'
                : 'border-[#184b80] bg-[#0c2b55] text-[#e8f3ff] hover:bg-[#133b72]'
            }`}
            title="Filter Kategori & Status CCTV"
          >
            <span>Filter</span>
            {(zone !== 'semua' || direction !== 'semua') && (
              <span className="rounded bg-[#06244e] px-1 text-[10px] font-bold text-[#ffcc32]">
                {[
                  zone !== 'semua' ? CAMERA_CATEGORY_TABS.find((t) => t.id === zone)?.label : null,
                  direction !== 'semua' ? direction : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            )}
          </button>
          <span className="size-[11px] rounded-full bg-[#0be977] shadow-[0_0_8px_#0be977]" />
          <span className="text-[15px] font-bold text-[#ffc51b]">Live</span>
        </div>

        {filterOpen ? (
          <div className="absolute left-2.5 right-2.5 top-[42px] z-30 flex flex-col gap-2 rounded-[10px] border border-[#1a68b5] bg-[#071f42]/95 p-2.5 shadow-[0_12px_28px_rgba(2,10,28,0.75)] backdrop-blur-sm">
            <div>
              <p className="mb-1 text-[11px] font-bold uppercase tracking-wider text-[#8ab4e8]">
                Kategori CCTV
              </p>
              <div className="grid grid-cols-3 gap-1" data-node-id="2:371">
                {CAMERA_CATEGORY_TABS.map((tab) => {
                  const active = zone === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setZone(tab.id);
                        setPickedIdx(0);
                      }}
                      className={`h-[26px] rounded-[7px] px-1.5 text-[11.5px] transition ${
                        active
                          ? 'bg-[#ffcc32] font-bold text-[#101d2b]'
                          : 'border border-[#184b80] bg-[#0c2b55] font-medium text-[#e8f3ff] hover:bg-[#133b72]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="mb-1 text-[11px] font-bold uppercase tracking-wider text-[#8ab4e8]">
                Status CCTV
              </p>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: 'semua', label: 'Semua' },
                    { id: 'IN', label: 'IN' },
                    { id: 'OUT', label: 'OUT' },
                  ] as const
                ).map((dir) => {
                  const active = direction === dir.id;
                  return (
                    <button
                      key={dir.id}
                      type="button"
                      onClick={() => {
                        setDirection(dir.id);
                        setPickedIdx(0);
                      }}
                      className={`h-[25px] rounded-[7px] px-1.5 text-[11.5px] transition ${
                        active
                          ? 'bg-[#0be977] font-bold text-[#062017]'
                          : 'border border-[#184b80] bg-[#092142] font-medium text-[#cfe6ff] hover:bg-[#133b72]'
                      }`}
                    >
                      {dir.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  setZone('semua');
                  setDirection('semua');
                  setPickedIdx(0);
                }}
                className="rounded-[6px] border border-[#184b80] bg-[#0c2b55] px-2.5 py-1 text-[11px] font-semibold text-[#cfe6ff] hover:bg-[#133b72]"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => setFilterOpen(false)}
                className="rounded-[6px] bg-[#ffcc32] px-3 py-1 text-[11px] font-bold text-[#101d2b] hover:bg-[#ffd85c]"
              >
                Terapkan ({filteredCameras.length})
              </button>
            </div>
          </div>
        ) : null}

        <select
          value={activeCamera?.id_datacctv || ''}
          onChange={(e) => {
            const idx = filteredCameras.findIndex((c) => c.id_datacctv === e.target.value);
            if (idx >= 0) {
              setPickedIdx(idx);
              if (onSelectCctv) onSelectCctv(filteredCameras[idx]);
            }
          }}
          className="h-[30px] w-full rounded-[8px] border border-[#184b80] bg-[#0c2b55] px-2 text-[12.5px] font-medium text-[#e8f3ff] focus:border-[#ffcc32] focus:outline-none"
          aria-label="Pilih CCTV"
        >
          {filteredCameras.length === 0 ? (
            <option value="">Tidak ada CCTV di kategori ini</option>
          ) : (
            filteredCameras.map((cam) => (
              <option key={cam.id_datacctv} value={cam.id_datacctv}>
                {cam.status_cctv ? `[${cam.status_cctv}] ` : ''}
                {cam.nama_titik || cam.id_datacctv}
              </option>
            ))
          )}
        </select>

        <div
          onClick={() => {
            if (activeCamera && onSelectCctv) onSelectCctv(activeCamera);
            setPickedIdx((i) => i + 1);
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              if (activeCamera && onSelectCctv) onSelectCctv(activeCamera);
              setPickedIdx((i) => i + 1);
            }
          }}
          title="Klik untuk fokus ke kamera atau ganti kamera"
          className="relative cursor-pointer overflow-hidden rounded-[10px] border border-[#184b80]/60 bg-[#06152c]"
          data-node-id="2:181"
        >
          <div className="relative h-[130px] w-full overflow-hidden bg-[#041124]">
            {activeCamera?.url_stream ? (
              /\/embed\//i.test(activeCamera.url_stream) ? (
                <iframe
                  src={activeCamera.url_stream}
                  title={activeCamera.nama_titik || 'CCTV Live'}
                  className="h-full w-full border-0"
                  allow="autoplay; fullscreen"
                  allowFullScreen
                />
              ) : /\.(mp4|webm|ogg)(\?|$)/i.test(activeCamera.url_stream) ? (
                <video
                  src={activeCamera.url_stream}
                  autoPlay
                  muted
                  loop
                  playsInline
                  className="h-full w-full object-cover"
                />
              ) : (
                <img
                  src={activeCamera.url_stream}
                  alt={activeCamera.nama_titik || 'CCTV Live'}
                  className="h-full w-full object-cover"
                />
              )
            ) : (
              <div className="flex h-full w-full items-center justify-center px-3 text-center text-[12px] text-[#8ab4e8]">
                {activeCamera
                  ? 'URL stream CCTV belum tersedia'
                  : 'Belum ada data CCTV dari database SM-LITE'}
              </div>
            )}
          </div>
          <div className="flex items-center justify-between gap-2 bg-[#06152c] px-2.5 py-1.5">
            <span className="truncate text-[13.5px] font-medium text-[#f4f8ff]">
              {activeCamera
                ? `${activeCamera.nama_titik || 'CCTV'}${activeCamera.penempatan ? ` · ${activeCamera.penempatan}` : ''}`
                : 'Tidak ada kamera'}
            </span>
            <span className="shrink-0 rounded-[5px] border border-[#e7f4ff]/80 px-1.5 py-0.5 text-[12px] font-bold leading-none text-[#f4f8ff]">
              HD
            </span>
          </div>
        </div>
      </div>

      {/* Top Volume */}
      <div
        className="flex shrink-0 flex-col rounded-[14px] border border-[#0a69b5] bg-gradient-to-b from-[#06244e] to-[#031431] px-3 py-2 shadow-[inset_0_0_12px_rgba(10,105,181,0.22)]"
        data-node-id="2:187"
      >
        <div className="mb-1.5 flex items-center gap-2" data-node-id="2:188">
          <img src="/figma-tmc/f4aa0d77ee0ff051.svg" alt="" className="size-[18px] shrink-0" />
          <span className="text-[16px] font-bold text-[#f4f8ff]">Top Volume</span>
        </div>

        {topVolumes.length === 0 ? (
          <p className="py-3 text-center text-[12px] text-[#9ec5e8]">Belum ada data volume kamera.</p>
        ) : (
          (() => {
            const colors = ['#0ea5e9', '#ffc61b', '#22c55e', '#a855f7', '#f97316'];
            const totalPct = Math.max(1, topVolumes.reduce((s, r) => s + Math.max(1, r.pct), 0));
            const radius = 38;
            const circumference = 2 * Math.PI * radius;
            let offset = 0;
            const segs = topVolumes.map((row, idx) => {
              const len = (Math.max(1, row.pct) / totalPct) * circumference;
              const seg = {
                ...row,
                color: colors[idx % colors.length],
                dasharray: `${len} ${circumference - len}`,
                dashoffset: -offset,
              };
              offset += len;
              return seg;
            });
            return (
              <div className="flex items-center gap-3 py-1">
                <div className="relative size-[104px] shrink-0">
                  <svg viewBox="0 0 100 100" className="size-full -rotate-90">
                    <circle cx="50" cy="50" r={radius} fill="none" stroke="#102b54" strokeWidth="14" />
                    {segs.map((seg) => (
                      <circle
                        key={`${seg.rank}-${seg.name}`}
                        cx="50"
                        cy="50"
                        r={radius}
                        fill="none"
                        stroke={seg.color}
                        strokeWidth="14"
                        strokeDasharray={seg.dasharray}
                        strokeDashoffset={seg.dashoffset}
                      />
                    ))}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center leading-tight text-[#f4f8ff]">
                    <span className="text-[16px] font-bold">{topVolumes.length}</span>
                    <span className="text-[10px] text-[#cfe4ff]">Titik</span>
                  </div>
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  {segs.map((seg) => (
                    <div key={`${seg.rank}-${seg.name}`} className="flex items-center gap-1.5 text-[12px] text-[#f4f8ff]">
                      <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: seg.color }} />
                      <span className="min-w-0 flex-1 truncate font-medium">{seg.name}</span>
                      <span className="shrink-0 font-bold tabular-nums text-[#ffd83c]">{seg.count}</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()
        )}
      </div>
    </div>
  );
};
