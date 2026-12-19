import React, { useEffect, useMemo, useState } from 'react';
import { getGeoLevel, hasPermission } from '../../../access/roleAccess';
import { useApp } from '../../../context/AppContext';
import type { CctvItem } from '../../../types';
import { normalizeGps, territoryGps } from '../../../utils/gps';
import { cctvMapLayer } from '../../../utils/mapLayers';
import { BTN_PRIMARY, BTN_SECONDARY, CARD_BG, INPUT_CLS, PANEL_BG } from './panelTheme';

const FUNGSI_OPTIONS = [
  'Streaming Pantauan',
  'Data Traffic Counting',
  'Data Traffic ETLE',
  'Data Traffic Tol',
];

const STATUS_OPTIONS = ['Online', 'Offline'];

type CctvFormState = {
  nama_titik: string;
  id_daerah: string;
  id_wilayah: string;
  fungsicctv: string;
  status_koneksi: string;
  penempatan: string;
  lat: string;
  lng: string;
  url_stream: string;
  keterangan: string;
};

export const CctvCrudPanel: React.FC<{
  onLocateOnMap: (item: CctvItem) => void;
}> = ({ onLocateOnMap }) => {
  const {
    currentUser,
    roleList,
    poldaList,
    polresList,
    cctvList,
    addCctv,
    updateCctv,
    deleteCctv,
  } = useApp();

  const geoLevel = getGeoLevel(currentUser, roleList);
  const canCreate = hasPermission(currentUser, roleList, 'cctv:create');
  const canEdit = hasPermission(currentUser, roleList, 'cctv:edit');
  const canDelete = hasPermission(currentUser, roleList, 'cctv:delete');

  const [query, setQuery] = useState('');
  const [filterDaerah, setFilterDaerah] = useState(() => (geoLevel !== 'nasional' && currentUser.daerah ? currentUser.daerah : 'semua'));
  const [filterStatus, setFilterStatus] = useState<'semua' | 'online' | 'offline'>('semua');
  const [filterFungsi, setFilterFungsi] = useState<'semua' | 'streaming' | 'traffic'>('semua');
  const [editing, setEditing] = useState<CctvItem | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const emptyForm = (): CctvFormState => {
    const defaultDaerah = geoLevel !== 'nasional' && currentUser.daerah ? currentUser.daerah : '31';
    const defaultWilayah = geoLevel === 'kab_kota' && currentUser.wilayah
      ? currentUser.wilayah
      : (polresList.find((r) => r.id_polda === defaultDaerah)?.id_polres || '');
    const gps = territoryGps(defaultWilayah, defaultDaerah, polresList, poldaList);
    return {
      nama_titik: '',
      id_daerah: defaultDaerah,
      id_wilayah: defaultWilayah,
      fungsicctv: FUNGSI_OPTIONS[0],
      status_koneksi: 'Online',
      penempatan: '',
      lat: gps ? String(gps.lat) : '-6.2',
      lng: gps ? String(gps.lng) : '106.8',
      url_stream: '',
      keterangan: '',
    };
  };

  const [form, setForm] = useState<CctvFormState>(emptyForm);

  const poldaNameMap = useMemo(
    () => new Map(poldaList.map((p) => [p.id_polda, p.provinsi || p.nama_polda])),
    [poldaList],
  );
  const polresNameMap = useMemo(
    () => new Map(polresList.map((r) => [r.id_polres, r.kabupaten_kota || r.nama_polres])),
    [polresList],
  );

  const scopedRows = useMemo(() => {
    return cctvList.filter((row) => {
      if (geoLevel === 'provinsi' && currentUser.daerah && row.id_daerah !== currentUser.daerah) return false;
      if (geoLevel === 'kab_kota' && currentUser.wilayah && row.id_wilayah !== currentUser.wilayah) return false;
      if (filterDaerah !== 'semua' && row.id_daerah !== filterDaerah) return false;
      const isOff = /offline/i.test(row.status_koneksi || '');
      if (filterStatus === 'online' && isOff) return false;
      if (filterStatus === 'offline' && !isOff) return false;
      if (filterFungsi !== 'semua' && cctvMapLayer(row.fungsicctv) !== filterFungsi) return false;
      if (query.trim()) {
        const needle = query.trim().toLowerCase();
        const hay = `${row.nama_titik || ''} ${row.penempatan || ''} ${row.fungsicctv || ''} ${poldaNameMap.get(row.id_daerah || '') || ''} ${polresNameMap.get(row.id_wilayah || '') || ''}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [cctvList, geoLevel, currentUser.daerah, currentUser.wilayah, filterDaerah, filterStatus, filterFungsi, query, poldaNameMap, polresNameMap]);

  const stats = useMemo(() => {
    const total = scopedRows.length;
    const online = scopedRows.filter((r) => !/offline/i.test(r.status_koneksi || '')).length;
    const traffic = scopedRows.filter((r) => cctvMapLayer(r.fungsicctv) === 'traffic').length;
    return { total, online, offline: total - online, traffic };
  }, [scopedRows]);

  const formRegencies = useMemo(
    () =>
      polresList
        .filter((r) => !form.id_daerah || r.id_polda === form.id_daerah)
        .slice()
        .sort((a, b) => (a.kabupaten_kota || a.nama_polres).localeCompare(b.kabupaten_kota || b.nama_polres, 'id')),
    [polresList, form.id_daerah],
  );

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm());
    setError('');
    setShowForm(true);
  };

  const openEdit = (item: CctvItem) => {
    setEditing(item);
    setForm({
      nama_titik: item.nama_titik || '',
      id_daerah: item.id_daerah || '',
      id_wilayah: item.id_wilayah || '',
      fungsicctv: item.fungsicctv || FUNGSI_OPTIONS[0],
      status_koneksi: item.status_koneksi || 'Online',
      penempatan: item.penempatan || '',
      lat: item.lat != null ? String(item.lat) : '',
      lng: item.lng != null ? String(item.lng) : '',
      url_stream: item.url_stream || '',
      keterangan: item.keterangan || '',
    });
    setError('');
    setShowForm(true);
  };

  const fillRegionCoords = (daerahId: string, wilayahId: string) => {
    const gps = territoryGps(wilayahId, daerahId, polresList, poldaList);
    if (gps) {
      setForm((prev) => ({
        ...prev,
        lat: gps.lat.toFixed(5),
        lng: gps.lng.toFixed(5),
      }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!form.nama_titik.trim()) {
      setError('Nama titik CCTV wajib diisi.');
      return;
    }
    const gps = normalizeGps(form.lat, form.lng);
    if (!gps) {
      setError('Koordinat lat/lng harus berada di wilayah Indonesia (lat -11.2..6.2, lng 94.5..141.5).');
      return;
    }

    setSaving(true);
    try {
      const payload: Omit<CctvItem, 'id_datacctv'> = {
        nama_titik: form.nama_titik.trim(),
        id_daerah: form.id_daerah,
        id_wilayah: form.id_wilayah,
        fungsicctv: form.fungsicctv,
        status_koneksi: form.status_koneksi,
        penempatan: form.penempatan.trim() || '-',
        lat: gps.lat,
        lng: gps.lng,
        url_stream: form.url_stream.trim() || undefined,
        keterangan: form.keterangan.trim() || undefined,
      };
      if (editing) {
        await updateCctv({ ...editing, ...payload });
      } else {
        await addCctv(payload);
      }
      setShowForm(false);
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: CctvItem) => {
    if (!canDelete) return;
    if (!window.confirm(`Hapus titik CCTV "${item.nama_titik || item.id_datacctv}"?`)) return;
    await deleteCctv(item.id_datacctv);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-3 sm:p-4">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {[
          { label: 'Total CCTV', value: stats.total, tone: 'text-[#66e7ff]' },
          { label: 'Online', value: stats.online, tone: 'text-[#16F174]' },
          { label: 'Offline', value: stats.offline, tone: 'text-[#ff6b64]' },
          { label: 'Data Traffic', value: stats.traffic, tone: 'text-[#ffca45]' },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-xl border border-[#5ca9d8]/45 px-3.5 py-2.5 shadow-[inset_0_0_10px_rgba(7,156,255,0.22)]"
            style={{ backgroundImage: CARD_BG }}
          >
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#a9cbe8]">{card.label}</p>
            <p className={`mt-0.5 text-2xl font-extrabold ${card.tone}`}>{card.value}</p>
          </div>
        ))}
      </div>

      <div
        className="flex flex-wrap items-center gap-2 rounded-xl border border-[#5ca9d8]/50 p-3"
        style={{ backgroundImage: PANEL_BG }}
      >
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari nama titik, penempatan, provinsi, kab/kota..."
          aria-label="Cari titik CCTV"
          className="min-w-[200px] flex-1 rounded-lg border border-[#5ca9d8]/50 bg-[#041b38] px-3 py-2 text-[13px] text-white placeholder-[#7fa6ca] focus:border-[#24d2ff] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f7ca17]/80"
        />
        <select
          aria-label="Filter Provinsi"
          value={filterDaerah}
          disabled={geoLevel !== 'nasional'}
          onChange={(e) => setFilterDaerah(e.target.value)}
          className="rounded-lg border border-[#5ca9d8]/50 bg-[#041b38] px-2.5 py-2 text-[13px] text-white focus:border-[#24d2ff] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f7ca17]/80 disabled:opacity-65"
        >
          <option value="semua">Semua Provinsi</option>
          {poldaList
            .slice()
            .sort((a, b) => (a.provinsi || a.nama_polda).localeCompare(b.provinsi || b.nama_polda, 'id'))
            .map((p) => (
              <option key={p.id_polda} value={p.id_polda}>
                {p.provinsi || p.nama_polda}
              </option>
            ))}
        </select>
        <select
          aria-label="Filter Fungsi CCTV"
          value={filterFungsi}
          onChange={(e) => setFilterFungsi(e.target.value as 'semua' | 'streaming' | 'traffic')}
          className="rounded-lg border border-[#5ca9d8]/50 bg-[#041b38] px-2.5 py-2 text-[13px] text-white focus:border-[#24d2ff] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f7ca17]/80"
        >
          <option value="semua">Semua Fungsi</option>
          <option value="streaming">CCTV Monitoring</option>
          <option value="traffic">CCTV Analitik</option>
        </select>
        <select
          aria-label="Filter Status Koneksi"
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value as 'semua' | 'online' | 'offline')}
          className="rounded-lg border border-[#5ca9d8]/50 bg-[#041b38] px-2.5 py-2 text-[13px] text-white focus:border-[#24d2ff] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f7ca17]/80"
        >
          <option value="semua">Semua Status</option>
          <option value="online">Online</option>
          <option value="offline">Offline</option>
        </select>
        {canCreate ? (
          <button
            type="button"
            onClick={openCreate}
            className={`rounded-lg px-3.5 py-2 text-[13px] font-bold shadow ${BTN_PRIMARY}`}
          >
            + Tambah CCTV
          </button>
        ) : null}
      </div>

      <div
        className="min-h-0 flex-1 overflow-auto rounded-xl border border-[#5ca9d8]/50 shadow-[inset_0_0_12px_rgba(7,156,255,0.2)]"
        style={{ backgroundImage: PANEL_BG }}
      >
        <table className="w-full min-w-[780px] border-collapse text-left text-[13px]">
          <thead className="sticky top-0 z-10 bg-[#09294e] text-[11px] uppercase tracking-wider text-[#9ed1fa]">
            <tr>
              <th className="border-b border-[#5ca9d8]/35 px-3 py-2.5">Nama Titik</th>
              <th className="border-b border-[#5ca9d8]/35 px-3 py-2.5">Wilayah</th>
              <th className="border-b border-[#5ca9d8]/35 px-3 py-2.5">Fungsi</th>
              <th className="border-b border-[#5ca9d8]/35 px-3 py-2.5">Status</th>
              <th className="border-b border-[#5ca9d8]/35 px-3 py-2.5">Koordinat</th>
              <th className="border-b border-[#5ca9d8]/35 px-3 py-2.5 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {scopedRows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-[#9cc1e4]">
                  Tidak ada titik CCTV yang cocok dengan filter saat ini.
                </td>
              </tr>
            ) : (
              scopedRows.map((row) => {
                const isOffline = /offline/i.test(row.status_koneksi || '');
                const prov = poldaNameMap.get(row.id_daerah || '') || row.id_daerah || '-';
                const kab = polresNameMap.get(row.id_wilayah || '') || row.id_wilayah || '-';
                return (
                  <tr key={row.id_datacctv} className="border-b border-[#5ca9d8]/20 hover:bg-white/5">
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-white">{row.nama_titik || 'CCTV'}</div>
                      <div className="text-[11px] text-[#9ec5e8]">{row.penempatan || '-'}</div>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="text-[#e8f4ff]">{prov}</div>
                      <div className="text-[11px] text-[#9ec5e8]">{kab}</div>
                    </td>
                    <td className="px-3 py-2.5 text-[#d7e9ff]">{row.fungsicctv || 'Streaming Pantauan'}</td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          isOffline ? 'bg-[#ff423a]/20 text-[#ff7b74]' : 'bg-[#16f174]/20 text-[#4ade80]'
                        }`}
                      >
                        {row.status_koneksi || 'Online'}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[12px] text-[#bce3ff]">
                      {row.lat}, {row.lng}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onLocateOnMap(row)}
                          className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${BTN_SECONDARY}`}
                        >
                          Peta
                        </button>
                        {canEdit ? (
                          <button
                            type="button"
                            onClick={() => openEdit(row)}
                            className="rounded-md border border-[#38bdf8]/50 bg-[#0b3e73] px-2.5 py-1 text-[11px] font-semibold text-[#d9f3ff] hover:bg-[#115092]"
                          >
                            Edit
                          </button>
                        ) : null}
                        {canDelete ? (
                          <button
                            type="button"
                            onClick={() => void handleDelete(row)}
                            className="rounded-md border border-[#ff6b64]/50 bg-[#521622] px-2.5 py-1 text-[11px] font-semibold text-[#ffb3af] hover:bg-[#701d2d]"
                          >
                            Hapus
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {showForm ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cctv-modal-title"
          onKeyDown={(e) => {
            if (e.key === 'Escape') setShowForm(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3"
        >
          <form
            onSubmit={handleSubmit}
            className="max-h-[92vh] w-full max-w-[540px] overflow-auto rounded-xl border border-[#5ca9d8] p-4 shadow-2xl sm:p-5"
            style={{ backgroundImage: PANEL_BG }}
          >
            <div className="mb-3 flex items-center justify-between border-b border-[#5ca9d8]/40 pb-2.5">
              <h2 id="cctv-modal-title" className="text-[16px] font-bold text-white">
                {editing ? 'Edit Titik CCTV' : 'Tambah Titik CCTV'}
              </h2>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-lg px-2 py-1 text-[13px] text-[#b4d6f4] hover:bg-white/10"
              >
                Tutup
              </button>
            </div>

            {error ? (
              <div className="mb-3 rounded-lg border border-[#ff6b64]/60 bg-[#521622]/80 px-3 py-2 text-[12px] text-[#ffd1ce]">
                {error}
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="cctv-nama-titik" className="mb-1 block text-[11px] font-semibold text-[#b4d6f4]">
                  Nama Titik CCTV *
                </label>
                <input
                  id="cctv-nama-titik"
                  type="text"
                  value={form.nama_titik}
                  onChange={(e) => setForm((p) => ({ ...p, nama_titik: e.target.value }))}
                  placeholder="Contoh: CCTV Simpang Cawang"
                  className={INPUT_CLS}
                />
              </div>

              <div>
                <label htmlFor="cctv-provinsi" className="mb-1 block text-[11px] font-semibold text-[#b4d6f4]">
                  Provinsi
                </label>
                <select
                  id="cctv-provinsi"
                  value={form.id_daerah}
                  disabled={geoLevel !== 'nasional'}
                  onChange={(e) => {
                    const nextDaerah = e.target.value;
                    const firstReg = polresList.find((r) => r.id_polda === nextDaerah)?.id_polres || '';
                    setForm((p) => ({ ...p, id_daerah: nextDaerah, id_wilayah: firstReg }));
                  }}
                  className={`${INPUT_CLS} disabled:opacity-65`}
                >
                  {poldaList
                    .slice()
                    .sort((a, b) => (a.provinsi || a.nama_polda).localeCompare(b.provinsi || b.nama_polda, 'id'))
                    .map((p) => (
                      <option key={p.id_polda} value={p.id_polda}>
                        {p.provinsi || p.nama_polda}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label htmlFor="cctv-kab-kota" className="mb-1 block text-[11px] font-semibold text-[#b4d6f4]">
                  Kab/Kota
                </label>
                <select
                  id="cctv-kab-kota"
                  value={form.id_wilayah}
                  disabled={geoLevel === 'kab_kota'}
                  onChange={(e) => setForm((p) => ({ ...p, id_wilayah: e.target.value }))}
                  className={`${INPUT_CLS} disabled:opacity-65`}
                >
                  {formRegencies.map((r) => (
                    <option key={r.id_polres} value={r.id_polres}>
                      {r.kabupaten_kota || r.nama_polres}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="cctv-fungsi" className="mb-1 block text-[11px] font-semibold text-[#b4d6f4]">
                  Fungsi CCTV
                </label>
                <select
                  id="cctv-fungsi"
                  value={form.fungsicctv}
                  onChange={(e) => setForm((p) => ({ ...p, fungsicctv: e.target.value }))}
                  className={INPUT_CLS}
                >
                  {FUNGSI_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="cctv-status" className="mb-1 block text-[11px] font-semibold text-[#b4d6f4]">
                  Status Koneksi
                </label>
                <select
                  id="cctv-status"
                  value={form.status_koneksi}
                  onChange={(e) => setForm((p) => ({ ...p, status_koneksi: e.target.value }))}
                  className={INPUT_CLS}
                >
                  {STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="cctv-penempatan" className="mb-1 block text-[11px] font-semibold text-[#b4d6f4]">
                  Penempatan / Lokasi
                </label>
                <input
                  id="cctv-penempatan"
                  type="text"
                  value={form.penempatan}
                  onChange={(e) => setForm((p) => ({ ...p, penempatan: e.target.value }))}
                  placeholder="Contoh: Jl. MT Haryono, Jakarta Timur"
                  className={INPUT_CLS}
                />
              </div>

              <div>
                <label htmlFor="cctv-lat" className="mb-1 block text-[11px] font-semibold text-[#b4d6f4]">
                  Latitude *
                </label>
                <input
                  id="cctv-lat"
                  type="text"
                  value={form.lat}
                  onChange={(e) => setForm((p) => ({ ...p, lat: e.target.value }))}
                  placeholder="-6.20000"
                  className={INPUT_CLS}
                />
              </div>

              <div>
                <label htmlFor="cctv-lng" className="mb-1 block text-[11px] font-semibold text-[#b4d6f4]">
                  Longitude *
                </label>
                <input
                  id="cctv-lng"
                  type="text"
                  value={form.lng}
                  onChange={(e) => setForm((p) => ({ ...p, lng: e.target.value }))}
                  placeholder="106.82000"
                  className={INPUT_CLS}
                />
              </div>

              <div className="sm:col-span-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => fillRegionCoords(form.id_daerah, form.id_wilayah)}
                  className="text-[11px] font-semibold text-[#66e7ff] hover:underline"
                >
                  Isi koordinat pusat Kab/Kota terpilih
                </button>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="cctv-url-stream" className="mb-1 block text-[11px] font-semibold text-[#b4d6f4]">
                  URL Stream / RTSP (Opsional)
                </label>
                <input
                  id="cctv-url-stream"
                  type="text"
                  value={form.url_stream}
                  onChange={(e) => setForm((p) => ({ ...p, url_stream: e.target.value }))}
                  placeholder="rtsp://... atau https://..."
                  className={INPUT_CLS}
                />
              </div>
            </div>

            <div className="mt-4 flex justify-end gap-2 border-t border-[#5ca9d8]/30 pt-3">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className={`rounded-lg px-4 py-2 text-[13px] font-semibold ${BTN_SECONDARY}`}
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className={`rounded-lg px-4 py-2 text-[13px] font-bold disabled:opacity-60 ${BTN_PRIMARY}`}
              >
                {saving ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Simpan CCTV'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
};
