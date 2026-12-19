import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { CctvItem } from '../../../types';

const MAX_CCTV_OPTION_CHARS = 29;

function formatCctvLabel(cam: CctvItem): string {
  return `${cam.status_cctv ? `[${cam.status_cctv}] ` : ''}${cam.nama_titik || cam.id_datacctv}`;
}

function truncateCctvLabel(text: string, maxLen = MAX_CCTV_OPTION_CHARS): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen).trimEnd()}...`;
}

type CameraZone = 'semua' | 'dalam_kota' | 'batas_kota' | 'obvit' | 'tol' | 'batas_provinsi';
type CameraDirection = 'semua' | 'IN' | 'OUT';
type CameraConnection = 'semua' | 'online' | 'offline';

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
  smTopVolume?: Array<{
    rank: number;
    streamId: string;
    nama_cctv: string;
    total: number;
    pct: number;
  }>;
  selectedCctvId?: string | null;
  onSelectCctv?: (item: CctvItem) => void;
}> = ({ cctvList, countingRows = [], smTopVolume, selectedCctvId, onSelectCctv }) => {
  const [zone, setZone] = useState<CameraZone>('semua');
  const [direction, setDirection] = useState<CameraDirection>('semua');
  const [connection, setConnection] = useState<CameraConnection>('semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [topVolumeOpen, setTopVolumeOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [pickedIdx, setPickedIdx] = useState(0);
  const [streamStopped, setStreamStopped] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!dropdownOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDropdownOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [dropdownOpen]);
  const activeFilterCount =
    (zone !== 'semua' ? 1 : 0)
    + (direction !== 'semua' ? 1 : 0)
    + (connection !== 'semua' ? 1 : 0)
    + (searchQuery.trim() ? 1 : 0);
  const filterActive = activeFilterCount > 0;

  const topVolumes = useMemo(() => {
    if (Array.isArray(smTopVolume) && smTopVolume.length > 0) {
      const top = smTopVolume.slice(0, 5);
      const max = Math.max(1, Number(top[0]?.total || 1));
      return top.map((row, idx) => {
        const countNum = Number(row.total || 0);
        return {
          rank: row.rank || idx + 1,
          name: String(row.nama_cctv || row.streamId || `CCTV ${idx + 1}`),
          count: new Intl.NumberFormat('id-ID').format(Math.round(countNum)),
          pct: Number.isFinite(row.pct) && row.pct > 0 ? row.pct : Math.max(12, Math.round((countNum / max) * 100)),
        };
      });
    }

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
  }, [smTopVolume, countingRows, cctvList]);

  const filteredCameras = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cctvList.filter((cam) => {
      if (q) {
        const hay = `${cam.nama_titik || ''} ${cam.penempatan || ''} ${cam.fungsicctv || ''} ${cam.category || ''} ${cam.id_datacctv || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (connection !== 'semua') {
        const isOffline = /offline/i.test(cam.status_koneksi || '');
        if (connection === 'online' && isOffline) return false;
        if (connection === 'offline' && !isOffline) return false;
      }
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
  }, [cctvList, zone, direction, connection, searchQuery]);

  const selectedCamera = selectedCctvId
    ? cctvList.find((cam) => cam.id_datacctv === selectedCctvId)
    : undefined;
  const activeCamera =
    selectedCamera || filteredCameras[pickedIdx % Math.max(1, filteredCameras.length)] || cctvList[0];

  return (
    <div
      className="flex min-h-0 w-full min-w-0 shrink-0 flex-col gap-2 font-['Roboto_Condensed',Roboto,sans-serif] md:grid md:grid-cols-2 md:items-start lg:flex lg:h-full lg:w-[270px] lg:flex-col lg:overflow-hidden xl:w-[300px] 2xl:w-[346px]"
      data-node-id="2:173"
    >
      {/* CCTV Live */}
      <div
        className="relative flex min-w-0 flex-col gap-1.5 rounded-[14px] border border-[#0a69b5] bg-gradient-to-b from-[#06244e] to-[#031431] p-2 shadow-[inset_0_0_12px_rgba(10,105,181,0.22)] lg:min-h-0 lg:flex-1 2xl:p-2.5"
        data-node-id="2:174"
      >
        <div className="flex items-center gap-1.5" data-node-id="2:175">
          <img src="/figma-tmc/10b0115c0d3e99ca.svg" alt="" className="size-[16px] shrink-0 2xl:size-[18px]" />
          <span className="min-w-0 flex-1 truncate text-[15px] font-bold text-[#f4f8ff] 2xl:text-[17px]">CCTV Live</span>
          <span className="inline-flex shrink-0 items-center gap-1">
            <span
              className={`size-[8px] rounded-full 2xl:size-[9px] ${
                streamStopped
                  ? 'bg-[#ff6b64]'
                  : 'bg-[#0be977] shadow-[0_0_8px_#0be977]'
              }`}
            />
            <span className={`text-[12px] font-bold 2xl:text-[13.5px] ${streamStopped ? 'text-[#ffb3af]' : 'text-[#ffc51b]'}`}>
              {streamStopped ? 'Berhenti' : 'Live'}
            </span>
          </span>
          <button
            type="button"
            onClick={() => setStreamStopped((v) => !v)}
            aria-pressed={streamStopped}
            aria-label={streamStopped ? 'Putar CCTV Live' : 'Hentikan CCTV Live'}
            title={streamStopped ? 'Putar kembali siaran CCTV' : 'Hentikan siaran CCTV'}
            className={`flex h-[24px] shrink-0 items-center gap-1 rounded-full border px-2 text-[10.5px] font-bold transition 2xl:h-[26px] 2xl:px-2.5 2xl:text-[11px] ${
              streamStopped
                ? 'border-[#0be977]/70 bg-[#0b3b2e] text-[#6ee7b7] hover:bg-[#0f4d3d]'
                : 'border-[#ff6b64]/70 bg-[#471622] text-[#ffb3af] hover:bg-[#5e1d2d]'
            }`}
          >
            {streamStopped ? (
              <svg viewBox="0 0 16 16" className="size-3 shrink-0" fill="currentColor">
                <polygon points="4 3 13 8 4 13" />
              </svg>
            ) : (
              <svg viewBox="0 0 16 16" className="size-3 shrink-0" fill="currentColor">
                <rect x="3.5" y="3.5" width="9" height="9" rx="1.2" />
              </svg>
            )}
            <span>{streamStopped ? 'Putar' : 'Stop'}</span>
          </button>
          <button
            type="button"
            onClick={() => setTopVolumeOpen((v) => !v)}
            aria-expanded={topVolumeOpen}
            title="Tampilkan / sembunyikan Top Volume di bawah CCTV"
            className={`flex h-[24px] shrink-0 items-center gap-1 rounded-full border px-2 text-[10.5px] font-bold transition 2xl:h-[26px] 2xl:px-2.5 2xl:text-[11px] ${
              topVolumeOpen
                ? 'border-[#ffcc32] bg-[#ffcc32]/20 text-[#ffcc32]'
                : 'border-[#1a68b5] bg-[#071f42] text-[#cfe6ff] hover:border-[#38bdf8] hover:text-white'
            }`}
          >
            <img src="/figma-tmc/f4aa0d77ee0ff051.svg" alt="" className="size-3 shrink-0" />
            <span className="whitespace-nowrap">Top Volume</span>
          </button>
          <button
            type="button"
            onClick={() => setFilterOpen((v) => !v)}
            aria-expanded={filterOpen}
            title="Filter CCTV Live"
            className={`flex h-[24px] shrink-0 items-center gap-1 rounded-full border px-2 text-[10.5px] font-bold transition 2xl:h-[26px] 2xl:px-2.5 2xl:text-[11px] ${
              filterOpen || filterActive
                ? 'border-[#ffcc32] bg-[#ffcc32]/20 text-[#ffcc32]'
                : 'border-[#1a68b5] bg-[#071f42] text-[#cfe6ff] hover:border-[#38bdf8] hover:text-white'
            }`}
          >
            <svg viewBox="0 0 24 24" className="size-3" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
            </svg>
            <span>Filter</span>
            {activeFilterCount > 0 ? (
              <span className="flex size-4 items-center justify-center rounded-full bg-[#ffcc32] text-[10px] font-bold text-[#101d2b]">
                {activeFilterCount}
              </span>
            ) : null}
          </button>
        </div>

        {filterOpen ? (
          <div
            className="absolute inset-x-2 top-[36px] z-30 flex max-h-[calc(100%-44px)] flex-col gap-2 overflow-y-auto rounded-[10px] border border-[#1a68b5] bg-[#071f42] p-2.5 shadow-2xl"
            data-node-id="0:1"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11.5px] font-bold uppercase tracking-wider text-[#8ab4e8]">Filter CCTV</p>
              <span className="rounded-full bg-[#0c2b55] px-2 py-0.5 text-[10.5px] font-bold text-[#ffcc32]">
                {filteredCameras.length} / {cctvList.length} kamera
              </span>
            </div>

            <input
              type="text"
              aria-label="Cari nama atau lokasi CCTV"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPickedIdx(0);
              }}
              placeholder="Cari nama atau lokasi CCTV..."
              className="min-h-[44px] w-full rounded-lg border border-[#184b80] bg-[#092142] px-2.5 text-[12px] text-[#e8f3ff] placeholder-[#7ca4d4] focus:border-[#ffcc32] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f7ca17]/80 sm:min-h-[32px]"
            />

            <div>
              <p className="mb-1 text-[10.5px] font-bold uppercase tracking-wider text-[#8ab4e8]">Kategori</p>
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
                      className={`min-h-[44px] truncate whitespace-nowrap rounded-lg px-1.5 text-[11px] transition sm:min-h-[30px] sm:text-[11.5px] ${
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

            <div className="grid grid-cols-2 gap-2">
              <div>
                <p className="mb-1 text-[10.5px] font-bold uppercase tracking-wider text-[#8ab4e8]">Arah</p>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'semua', label: 'All' },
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
                        className={`h-[25px] rounded-[7px] px-1 text-[11px] transition ${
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

              <div>
                <p className="mb-1 text-[10.5px] font-bold uppercase tracking-wider text-[#8ab4e8]">Koneksi</p>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'semua', label: 'All' },
                      { id: 'online', label: 'On' },
                      { id: 'offline', label: 'Off' },
                    ] as const
                  ).map((st) => {
                    const active = connection === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          setConnection(st.id);
                          setPickedIdx(0);
                        }}
                        className={`h-[25px] rounded-[7px] px-1 text-[11px] transition ${
                          active
                            ? st.id === 'offline'
                              ? 'bg-[#ff4d4f] font-bold text-white'
                              : 'bg-[#38bdf8] font-bold text-[#062033]'
                            : 'border border-[#184b80] bg-[#092142] font-medium text-[#cfe6ff] hover:bg-[#133b72]'
                        }`}
                      >
                        {st.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {filterActive ? (
              <button
                type="button"
                onClick={() => {
                  setZone('semua');
                  setDirection('semua');
                  setConnection('semua');
                  setSearchQuery('');
                  setPickedIdx(0);
                }}
                className="self-start rounded-full border border-[#ff6b64]/50 bg-[#521622]/70 px-2.5 py-0.5 text-[11px] font-semibold text-[#ffd2cf] hover:bg-[#701d2d]"
              >
                Reset Filter
              </button>
            ) : null}
          </div>
        ) : filterActive ? (
          <div className="flex flex-wrap items-center gap-1 text-[10.5px]">
            {zone !== 'semua' ? (
              <span className="rounded-full bg-[#ffcc32]/20 px-2 py-0.5 font-semibold text-[#ffcc32]">
                {CAMERA_CATEGORY_TABS.find((t) => t.id === zone)?.label}
              </span>
            ) : null}
            {direction !== 'semua' ? (
              <span className="rounded-full bg-[#0be977]/20 px-2 py-0.5 font-semibold text-[#0be977]">
                {direction}
              </span>
            ) : null}
            {connection !== 'semua' ? (
              <span className="rounded-full bg-[#38bdf8]/20 px-2 py-0.5 font-semibold text-[#7dd3fc]">
                {connection === 'online' ? 'Online' : 'Offline'}
              </span>
            ) : null}
            {searchQuery.trim() ? (
              <span className="max-w-[120px] truncate rounded-full bg-white/10 px-2 py-0.5 text-[#e8f3ff]">
                &ldquo;{searchQuery.trim()}&rdquo;
              </span>
            ) : null}
            <button
              type="button"
              onClick={() => {
                setZone('semua');
                setDirection('semua');
                setConnection('semua');
                setSearchQuery('');
                setPickedIdx(0);
              }}
              className="ml-auto text-[10.5px] font-semibold text-[#ff8a8a] hover:underline"
            >
              Reset
            </button>
          </div>
        ) : null}

        <div ref={dropdownRef} className="relative w-full min-w-0">
          <button
            type="button"
            onClick={() => setDropdownOpen((v) => !v)}
            aria-expanded={dropdownOpen}
            aria-haspopup="listbox"
            aria-label="Pilih CCTV"
            title={activeCamera ? formatCctvLabel(activeCamera) : 'Pilih CCTV'}
            className="flex min-h-[44px] w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-[#184b80] bg-[#0c2b55] px-2.5 text-[12.5px] font-medium text-[#e8f3ff] transition hover:border-[#38bdf8] focus:border-[#ffcc32] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f7ca17]/80 sm:min-h-[32px]"
          >
            <span className="min-w-0 flex-1 truncate text-left">
              {filteredCameras.length === 0
                ? 'Tidak ada CCTV di kategori ini'
                : activeCamera
                  ? truncateCctvLabel(formatCctvLabel(activeCamera))
                  : 'Pilih CCTV'}
            </span>
            <svg
              viewBox="0 0 24 24"
              className={`size-3.5 shrink-0 text-[#9ec5e8] transition-transform ${dropdownOpen ? 'rotate-180' : ''}`}
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>

          {dropdownOpen ? (
            <div
              role="listbox"
              aria-label="Daftar CCTV"
              className="absolute inset-x-0 top-[calc(100%+4px)] z-30 max-h-[240px] overflow-y-auto rounded-[8px] border border-[#184b80] bg-[#071f42] p-1 shadow-2xl"
            >
              {filteredCameras.length === 0 ? (
                <div className="px-2 py-1.5 text-[12px] text-[#8ab4e8]">Tidak ada CCTV di kategori ini</div>
              ) : (
                filteredCameras.map((cam, idx) => {
                  const label = formatCctvLabel(cam);
                  const isSelected = activeCamera?.id_datacctv === cam.id_datacctv;
                  return (
                    <button
                      key={cam.id_datacctv}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      title={label}
                      onClick={() => {
                        setPickedIdx(idx);
                        if (onSelectCctv) onSelectCctv(cam);
                        setDropdownOpen(false);
                      }}
                      className={`block w-full truncate rounded-[6px] px-2 py-1.5 text-left text-[12px] transition ${
                        isSelected
                          ? 'bg-[#133b72] font-semibold text-[#ffcc32]'
                          : 'text-[#e8f3ff] hover:bg-[#0e2d5a]'
                      }`}
                    >
                      {truncateCctvLabel(label)}
                    </button>
                  );
                })
              )}
            </div>
          ) : null}
        </div>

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
          className="relative flex min-h-0 min-w-0 flex-1 cursor-pointer flex-col overflow-hidden rounded-[10px] border border-[#184b80]/60 bg-[#06152c]"
          data-node-id="2:181"
        >
          <div className="relative h-[130px] w-full overflow-hidden bg-[#041124] lg:h-auto lg:min-h-[80px] lg:flex-1">
            {streamStopped ? (
              <div className="flex h-full w-full flex-col items-center justify-center gap-2 px-3 text-center">
                <p className="text-[12px] font-medium text-[#b4d6f4]">Siaran CCTV dihentikan</p>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setStreamStopped(false);
                  }}
                  className="rounded-lg border border-[#0be977]/70 bg-[#0b3b2e] px-3 py-1 text-[11.5px] font-bold text-[#6ee7b7] hover:bg-[#0f4d3d]"
                >
                  Putar Ulang
                </button>
              </div>
            ) : activeCamera?.url_stream ? (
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
          <div className="flex min-w-0 items-center justify-between gap-2 bg-[#06152c] px-2.5 py-1.5">
            <span
              className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-[#f4f8ff]"
              title={
                activeCamera
                  ? `${activeCamera.nama_titik || 'CCTV'}${activeCamera.penempatan ? ` · ${activeCamera.penempatan}` : ''}`
                  : 'Tidak ada kamera'
              }
            >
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

      {/* Top Volume (tampil di bawah CCTV ketika tombol Top Volume di header CCTV diklik) */}
      {topVolumeOpen ? (
        <div
          className="flex min-w-0 shrink-0 flex-col rounded-[14px] border border-[#0a69b5] bg-gradient-to-b from-[#06244e] to-[#031431] px-2.5 py-1.5 shadow-[inset_0_0_12px_rgba(10,105,181,0.22)] 2xl:px-3 2xl:py-2"
          data-node-id="2:187"
        >
          <div className="mb-1 flex items-center justify-between gap-2 2xl:mb-1.5" data-node-id="2:188">
            <span className="flex min-w-0 items-center gap-2">
              <img src="/figma-tmc/f4aa0d77ee0ff051.svg" alt="" className="size-[16px] shrink-0 2xl:size-[18px]" />
              <span className="truncate text-[14.5px] font-bold text-[#f4f8ff] 2xl:text-[16px]">Top Volume</span>
            </span>
            <button
              type="button"
              onClick={() => setTopVolumeOpen(false)}
              className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-[#9ec5e8] hover:bg-white/10 hover:text-white"
            >
              Tutup
            </button>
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
                <div className="flex flex-wrap items-center gap-2.5 py-0.5 sm:flex-nowrap 2xl:gap-3 2xl:py-1">
                  <div className="relative size-[76px] shrink-0 xl:size-[84px] 2xl:size-[100px]">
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
                    <div className="absolute inset-0 flex flex-col items-center justify-center px-2 text-center leading-tight text-[#f4f8ff]">
                      <span className="text-[13px] font-bold xl:text-[14px] 2xl:text-[16px]">{topVolumes.length}</span>
                      <span className="text-[9px] text-[#cfe4ff] 2xl:text-[10px]">Titik</span>
                    </div>
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col gap-1 2xl:gap-1.5">
                    {segs.map((seg) => {
                      const matchedCam = cctvList.find(
                        (cam) => (cam.nama_titik || cam.id_datacctv).trim().toLowerCase() === seg.name.trim().toLowerCase(),
                      );
                      return (
                        <button
                          key={`${seg.rank}-${seg.name}`}
                          type="button"
                          onClick={() => matchedCam && onSelectCctv?.(matchedCam)}
                          title={seg.name}
                          className={`flex w-full min-w-0 items-center gap-1.5 rounded px-1 py-0.5 text-left text-[11px] text-[#f4f8ff] transition 2xl:text-[12px] ${
                            matchedCam ? 'cursor-pointer hover:bg-white/10' : 'cursor-default'
                          }`}
                        >
                          <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: seg.color }} />
                          <span className="min-w-0 flex-1 truncate font-medium">{seg.name}</span>
                          <span className="shrink-0 font-bold tabular-nums text-[#ffd83c]">{seg.count}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()
          )}
        </div>
      ) : null}
    </div>
  );
};
