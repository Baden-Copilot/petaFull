import React, { useMemo, useState } from 'react';
import { useApp } from '../../../context/AppContext';
import type { UserItem } from '../../../types';
import { BTN_PRIMARY, BTN_SECONDARY, CARD_BG, INPUT_CLS, LEVEL_LABELS, PANEL_BG } from './panelTheme';

type UserFormState = {
  nama: string;
  username: string;
  email: string;
  id_role: string;
  daerah: string;
  wilayah: string;
  status: 'aktif' | 'nonaktif';
};

export const UserManagementPanel: React.FC = () => {
  const {
    currentUser,
    userList,
    roleList,
    poldaList,
    polresList,
    addUser,
    updateUser,
    deleteUser,
    switchCurrentUser,
  } = useApp();

  const [query, setQuery] = useState('');
  const [filterRole, setFilterRole] = useState('semua');
  const [editing, setEditing] = useState<UserItem | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const poldaNameMap = useMemo(
    () => new Map(poldaList.map((p) => [p.id_polda, p.provinsi || p.nama_polda])),
    [poldaList],
  );
  const polresNameMap = useMemo(
    () => new Map(polresList.map((r) => [r.id_polres, r.kabupaten_kota || r.nama_polres])),
    [polresList],
  );
  const roleMap = useMemo(
    () => new Map(roleList.map((r) => [r.id_role, r])),
    [roleList],
  );

  const emptyForm = (): UserFormState => {
    const firstRole = roleList[0];
    return {
      nama: '',
      username: '',
      email: '',
      id_role: firstRole?.id_role || '',
      daerah: '31',
      wilayah: '3171',
      status: 'aktif',
    };
  };

  const [form, setForm] = useState<UserFormState>(emptyForm);

  const selectedFormRole = roleMap.get(form.id_role);
  const formRegencies = useMemo(
    () =>
      polresList
        .filter((r) => !form.daerah || r.id_polda === form.daerah)
        .slice()
        .sort((a, b) => (a.kabupaten_kota || a.nama_polres).localeCompare(b.kabupaten_kota || b.nama_polres, 'id')),
    [polresList, form.daerah],
  );

  const filteredUsers = useMemo(() => {
    return userList.filter((u) => {
      if (filterRole !== 'semua' && u.id_role !== filterRole && u.role !== filterRole) return false;
      if (query.trim()) {
        const needle = query.trim().toLowerCase();
        const hay = `${u.nama} ${u.username} ${u.email || ''} ${u.role}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [userList, filterRole, query]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm());
    setError('');
    setShowForm(true);
  };

  const openEdit = (u: UserItem) => {
    const matchedRole = roleList.find((r) => r.id_role === u.id_role || r.kode_role === u.role);
    setEditing(u);
    setForm({
      nama: u.nama,
      username: u.username,
      email: u.email || '',
      id_role: matchedRole?.id_role || roleList[0]?.id_role || '',
      daerah: u.daerah || '31',
      wilayah: u.wilayah || '3171',
      status: u.status || 'aktif',
    });
    setError('');
    setShowForm(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!form.nama.trim() || !form.username.trim()) {
      setError('Nama lengkap dan username wajib diisi.');
      return;
    }
    const dup = userList.some(
      (u) => u.username.toLowerCase() === form.username.trim().toLowerCase() && u.id !== editing?.id,
    );
    if (dup) {
      setError('Username sudah dipakai oleh pengguna lain.');
      return;
    }
    const pickedRole = roleMap.get(form.id_role);
    if (!pickedRole) {
      setError('Pilih role pengguna terlebih dahulu.');
      return;
    }

    const daerah = pickedRole.level === 'nasional' ? undefined : form.daerah;
    const wilayah = pickedRole.level === 'kab_kota' ? form.wilayah : undefined;

    if (editing) {
      updateUser({
        ...editing,
        nama: form.nama.trim(),
        username: form.username.trim(),
        email: form.email.trim() || undefined,
        id_role: pickedRole.id_role,
        role: pickedRole.kode_role,
        level: pickedRole.level,
        daerah,
        wilayah,
        status: form.status,
      });
      setNotice(`Pengguna "${form.nama.trim()}" berhasil diperbarui.`);
    } else {
      addUser({
        nama: form.nama.trim(),
        username: form.username.trim(),
        email: form.email.trim() || undefined,
        id_role: pickedRole.id_role,
        role: pickedRole.kode_role,
        level: pickedRole.level,
        daerah,
        wilayah,
        status: form.status,
      });
      setNotice(`Pengguna "${form.nama.trim()}" berhasil ditambahkan.`);
    }
    setShowForm(false);
    setEditing(null);
  };

  const handleDelete = (u: UserItem) => {
    if (u.id === currentUser.id) {
      setNotice('Tidak dapat menghapus akun yang sedang aktif dipakai.');
      return;
    }
    if (!window.confirm(`Hapus pengguna "${u.nama}" (${u.username})?`)) return;
    if (deleteUser(u.id)) {
      setNotice(`Pengguna "${u.nama}" dihapus.`);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-3 sm:p-4">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {[
          { label: 'Total Pengguna', value: userList.length, tone: 'text-[#66e7ff]' },
          { label: 'Aktif', value: userList.filter((u) => (u.status || 'aktif') === 'aktif').length, tone: 'text-[#16F174]' },
          { label: 'Akun Aktif Saat Ini', value: currentUser.nama, tone: 'text-[#ffca45]', small: true },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-xl border border-[#5ca9d8]/45 px-3.5 py-2.5 shadow-[inset_0_0_10px_rgba(7,156,255,0.22)]"
            style={{ backgroundImage: CARD_BG }}
          >
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#a9cbe8]">{card.label}</p>
            <p className={`mt-0.5 truncate font-extrabold ${card.small ? 'text-base leading-8' : 'text-2xl'} ${card.tone}`}>
              {card.value}
            </p>
          </div>
        ))}
      </div>

      {notice ? (
        <div className="flex items-center justify-between rounded-xl border border-[#38bdf8]/50 bg-[#0b3563]/85 px-3.5 py-2 text-[12px] text-[#dff4ff]">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="text-[#8ad9ff] hover:text-white">
            Tutup
          </button>
        </div>
      ) : null}

      <div
        className="flex flex-wrap items-center gap-2 rounded-xl border border-[#5ca9d8]/50 p-3"
        style={{ backgroundImage: PANEL_BG }}
      >
        <input
          type="text"
          aria-label="Cari pengguna"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari nama, username, email, atau role..."
          className="min-w-[200px] flex-1 rounded-lg border border-[#5ca9d8]/50 bg-[#041b38] px-3 py-2 text-[13px] text-white placeholder-[#7fa6ca] focus:border-[#24d2ff] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f7ca17]/80"
        />
        <select
          aria-label="Filter Role"
          value={filterRole}
          onChange={(e) => setFilterRole(e.target.value)}
          className="rounded-lg border border-[#5ca9d8]/50 bg-[#041b38] px-2.5 py-2 text-[13px] text-white focus:border-[#24d2ff] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f7ca17]/80"
        >
          <option value="semua">Semua Role</option>
          {roleList.map((r) => (
            <option key={r.id_role} value={r.id_role}>
              {r.nama_role}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={openCreate}
          className={`rounded-lg px-3.5 py-2 text-[13px] font-bold shadow ${BTN_PRIMARY}`}
        >
          + Tambah User
        </button>
      </div>

      <div
        className="min-h-0 flex-1 overflow-auto rounded-xl border border-[#5ca9d8]/50 shadow-[inset_0_0_12px_rgba(7,156,255,0.2)]"
        style={{ backgroundImage: PANEL_BG }}
      >
        <table className="w-full min-w-[780px] border-collapse text-left text-[13px]">
          <thead className="sticky top-0 z-10 bg-[#09294e] text-[11px] uppercase tracking-wider text-[#9ed1fa]">
            <tr>
              <th className="border-b border-[#5ca9d8]/35 px-3 py-2.5">Pengguna</th>
              <th className="border-b border-[#5ca9d8]/35 px-3 py-2.5">Role</th>
              <th className="border-b border-[#5ca9d8]/35 px-3 py-2.5">Cakupan Wilayah</th>
              <th className="border-b border-[#5ca9d8]/35 px-3 py-2.5">Status</th>
              <th className="border-b border-[#5ca9d8]/35 px-3 py-2.5 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {filteredUsers.map((u) => {
              const role = roleList.find((r) => r.id_role === u.id_role || r.kode_role === u.role);
              const active = u.id === currentUser.id;
              const level = role?.level || (u.level as 'nasional' | 'provinsi' | 'kab_kota') || 'nasional';
              const scopeText =
                level === 'nasional'
                  ? 'Nasional'
                  : level === 'provinsi'
                    ? poldaNameMap.get(u.daerah || '') || u.daerah || 'Provinsi'
                    : `${polresNameMap.get(u.wilayah || '') || u.wilayah || 'Kab/Kota'} (${poldaNameMap.get(u.daerah || '') || u.daerah || '-'})`;

              return (
                <tr key={u.id} className="border-b border-[#5ca9d8]/20 hover:bg-white/5">
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2 font-semibold text-white">
                      <span>{u.nama}</span>
                      {active ? (
                        <span className="rounded-full bg-[#13b5fc]/25 px-2 py-0.5 text-[10px] font-bold text-[#6ee7ff]">
                          Aktif
                        </span>
                      ) : null}
                    </div>
                    <div className="text-[11px] text-[#9ec5e8]">
                      @{u.username} {u.email ? `· ${u.email}` : ''}
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="font-semibold text-[#e6f3ff]">{role?.nama_role || u.role}</div>
                    <div className="text-[11px] text-[#9ec5e8]">{LEVEL_LABELS[level]}</div>
                  </td>
                  <td className="px-3 py-2.5 text-[#d7e9ff]">{scopeText}</td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        u.status === 'nonaktif'
                          ? 'bg-[#ff423a]/20 text-[#ff7b74]'
                          : 'bg-[#16f174]/20 text-[#4ade80]'
                      }`}
                    >
                      {u.status === 'nonaktif' ? 'Nonaktif' : 'Aktif'}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {!active && u.status !== 'nonaktif' ? (
                        <button
                          type="button"
                          onClick={() => {
                            switchCurrentUser(u.id);
                            setNotice(`Sesi disimulasikan sebagai "${u.nama}" (${role?.nama_role || u.role}).`);
                          }}
                          className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${BTN_SECONDARY}`}
                        >
                          Pakai Akun
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => openEdit(u)}
                        className="rounded-md border border-[#38bdf8]/50 bg-[#0b3e73] px-2.5 py-1 text-[11px] font-semibold text-[#d9f3ff] hover:bg-[#115092]"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={active}
                        onClick={() => handleDelete(u)}
                        className="rounded-md border border-[#ff6b64]/50 bg-[#521622] px-2.5 py-1 text-[11px] font-semibold text-[#ffb3af] hover:bg-[#701d2d] disabled:opacity-40"
                      >
                        Hapus
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {showForm ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="user-modal-title"
          onKeyDown={(e) => {
            if (e.key === 'Escape') setShowForm(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3"
        >
          <form
            onSubmit={handleSubmit}
            className="max-h-[92vh] w-full max-w-[520px] overflow-auto rounded-xl border border-[#5ca9d8] p-4 shadow-2xl sm:p-5"
            style={{ backgroundImage: PANEL_BG }}
          >
            <div className="mb-3 flex items-center justify-between border-b border-[#5ca9d8]/40 pb-2.5">
              <h2 id="user-modal-title" className="text-[16px] font-bold text-white">
                {editing ? 'Edit Pengguna' : 'Tambah Pengguna Baru'}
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
                <label htmlFor="user-nama" className="mb-1 block text-[11px] font-semibold text-[#b4d6f4]">
                  Nama Lengkap *
                </label>
                <input
                  id="user-nama"
                  type="text"
                  value={form.nama}
                  onChange={(e) => setForm((p) => ({ ...p, nama: e.target.value }))}
                  placeholder="Contoh: Budi Santoso"
                  className={INPUT_CLS}
                />
              </div>

              <div>
                <label htmlFor="user-username" className="mb-1 block text-[11px] font-semibold text-[#b4d6f4]">
                  Username *
                </label>
                <input
                  id="user-username"
                  type="text"
                  value={form.username}
                  onChange={(e) => setForm((p) => ({ ...p, username: e.target.value }))}
                  placeholder="budi.santoso"
                  className={INPUT_CLS}
                />
              </div>

              <div>
                <label htmlFor="user-email" className="mb-1 block text-[11px] font-semibold text-[#b4d6f4]">
                  Email
                </label>
                <input
                  id="user-email"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                  placeholder="budi@satupeta.local"
                  className={INPUT_CLS}
                />
              </div>

              <div>
                <label htmlFor="user-role" className="mb-1 block text-[11px] font-semibold text-[#b4d6f4]">
                  Role *
                </label>
                <select
                  id="user-role"
                  value={form.id_role}
                  onChange={(e) => setForm((p) => ({ ...p, id_role: e.target.value }))}
                  className={INPUT_CLS}
                >
                  {roleList.map((r) => (
                    <option key={r.id_role} value={r.id_role}>
                      {r.nama_role} ({LEVEL_LABELS[r.level]})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="user-status" className="mb-1 block text-[11px] font-semibold text-[#b4d6f4]">
                  Status
                </label>
                <select
                  id="user-status"
                  value={form.status}
                  onChange={(e) => setForm((p) => ({ ...p, status: e.target.value as 'aktif' | 'nonaktif' }))}
                  className={INPUT_CLS}
                >
                  <option value="aktif">Aktif</option>
                  <option value="nonaktif">Nonaktif</option>
                </select>
              </div>

              {selectedFormRole && selectedFormRole.level !== 'nasional' ? (
                <div className={selectedFormRole.level === 'provinsi' ? 'sm:col-span-2' : ''}>
                  <label htmlFor="user-daerah" className="mb-1 block text-[11px] font-semibold text-[#b4d6f4]">
                    Provinsi Tugas
                  </label>
                  <select
                    id="user-daerah"
                    value={form.daerah}
                    onChange={(e) => {
                      const nextDaerah = e.target.value;
                      const firstReg = polresList.find((r) => r.id_polda === nextDaerah)?.id_polres || '';
                      setForm((p) => ({ ...p, daerah: nextDaerah, wilayah: firstReg }));
                    }}
                    className={INPUT_CLS}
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
              ) : null}

              {selectedFormRole?.level === 'kab_kota' ? (
                <div>
                  <label htmlFor="user-wilayah" className="mb-1 block text-[11px] font-semibold text-[#b4d6f4]">
                    Kab/Kota Tugas
                  </label>
                  <select
                    id="user-wilayah"
                    value={form.wilayah}
                    onChange={(e) => setForm((p) => ({ ...p, wilayah: e.target.value }))}
                    className={INPUT_CLS}
                  >
                    {formRegencies.map((r) => (
                      <option key={r.id_polres} value={r.id_polres}>
                        {r.kabupaten_kota || r.nama_polres}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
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
                className={`rounded-lg px-4 py-2 text-[13px] font-bold ${BTN_PRIMARY}`}
              >
                {editing ? 'Simpan Perubahan' : 'Simpan User'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
};
