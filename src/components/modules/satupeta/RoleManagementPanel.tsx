import React, { useMemo, useState } from 'react';
import { ALL_PERMISSIONS } from '../../../access/roleAccess';
import { useApp } from '../../../context/AppContext';
import type { GeoLevel, PermissionKey, RoleItem } from '../../../types';
import { BTN_PRIMARY, BTN_SECONDARY, CARD_BG, INPUT_CLS, LEVEL_LABELS, PANEL_BG } from './panelTheme';

type RoleFormState = {
  nama_role: string;
  kode_role: string;
  level: GeoLevel;
  deskripsi: string;
  permissions: PermissionKey[];
};

export const RoleManagementPanel: React.FC = () => {
  const { roleList, userList, addRole, updateRole, deleteRole } = useApp();

  const [editing, setEditing] = useState<RoleItem | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const emptyForm = (): RoleFormState => ({
    nama_role: '',
    kode_role: '',
    level: 'provinsi',
    deskripsi: '',
    permissions: ['peta:view'],
  });

  const [form, setForm] = useState<RoleFormState>(emptyForm);

  const userCountByRole = useMemo(() => {
    const counts = new Map<string, number>();
    for (const u of userList) {
      const key = u.id_role || u.role;
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return counts;
  }, [userList]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm());
    setError('');
    setShowForm(true);
  };

  const openEdit = (role: RoleItem) => {
    setEditing(role);
    setForm({
      nama_role: role.nama_role,
      kode_role: role.kode_role,
      level: role.level,
      deskripsi: role.deskripsi || '',
      permissions: role.permissions.slice(),
    });
    setError('');
    setShowForm(true);
  };

  const togglePermission = (key: PermissionKey) => {
    setForm((prev) => {
      const exists = prev.permissions.includes(key);
      return {
        ...prev,
        permissions: exists
          ? prev.permissions.filter((p) => p !== key)
          : [...prev.permissions, key],
      };
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const nama = form.nama_role.trim();
    const kode = form.kode_role.trim().toUpperCase().replace(/\s+/g, '_');
    if (!nama || !kode) {
      setError('Nama role dan kode role wajib diisi.');
      return;
    }
    const dup = roleList.some(
      (r) => r.kode_role.toUpperCase() === kode && r.id_role !== editing?.id_role,
    );
    if (dup) {
      setError('Kode role sudah digunakan.');
      return;
    }
    const permissions: PermissionKey[] = form.permissions.length ? form.permissions : ['peta:view'];

    if (editing) {
      updateRole({
        ...editing,
        nama_role: nama,
        kode_role: kode,
        level: form.level,
        deskripsi: form.deskripsi.trim() || undefined,
        permissions,
      });
      setNotice(`Role "${nama}" berhasil diperbarui.`);
    } else {
      addRole({
        nama_role: nama,
        kode_role: kode,
        level: form.level,
        deskripsi: form.deskripsi.trim() || undefined,
        permissions,
      });
      setNotice(`Role "${nama}" berhasil ditambahkan.`);
    }
    setShowForm(false);
    setEditing(null);
  };

  const handleDelete = (role: RoleItem) => {
    if (role.is_system) {
      setNotice('Role bawaan sistem tidak dapat dihapus.');
      return;
    }
    const used = userCountByRole.get(role.id_role) || 0;
    if (used > 0) {
      setNotice(`Role "${role.nama_role}" masih dipakai oleh ${used} pengguna.`);
      return;
    }
    if (!window.confirm(`Hapus role "${role.nama_role}"?`)) return;
    if (deleteRole(role.id_role)) {
      setNotice(`Role "${role.nama_role}" dihapus.`);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-3 sm:p-4">
      <div
        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#5ca9d8]/50 p-3"
        style={{ backgroundImage: PANEL_BG }}
      >
        <div>
          <h2 className="text-[15px] font-bold text-white">Manajemen Role & Hak Akses</h2>
          <p className="text-[12px] text-[#a9cbe8]">
            Atur tingkat wilayah (Nasional / Provinsi / Kab-Kota) dan izin fitur Satu Peta.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className={`rounded-lg px-3.5 py-2 text-[13px] font-bold shadow ${BTN_PRIMARY}`}
        >
          + Tambah Role
        </button>
      </div>

      {notice ? (
        <div className="flex items-center justify-between rounded-xl border border-[#38bdf8]/50 bg-[#0b3563]/85 px-3.5 py-2 text-[12px] text-[#dff4ff]">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="text-[#8ad9ff] hover:text-white">
            Tutup
          </button>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {roleList.map((role) => {
          const usersAssigned = userCountByRole.get(role.id_role) || 0;
          return (
            <div
              key={role.id_role}
              className="flex flex-col justify-between rounded-xl border border-[#5ca9d8]/50 p-4 shadow-[inset_0_0_12px_rgba(7,156,255,0.18)]"
              style={{ backgroundImage: CARD_BG }}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-[15px] font-bold text-white">{role.nama_role}</h3>
                      {role.is_system ? (
                        <span className="rounded bg-[#13b5fc]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#7fe3ff]">
                          Sistem
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] text-[#8bc2ee]">
                      {role.kode_role} · {LEVEL_LABELS[role.level]}
                    </p>
                  </div>
                  <span className="rounded-full border border-[#5ca9d8]/40 bg-[#072549] px-2.5 py-0.5 text-[11px] font-semibold text-[#cde7ff]">
                    {usersAssigned} user
                  </span>
                </div>

                {role.deskripsi ? (
                  <p className="mt-2 text-[12px] text-[#c5def5]">{role.deskripsi}</p>
                ) : null}

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {ALL_PERMISSIONS.map((perm) => {
                    const active = role.permissions.includes(perm.key);
                    return (
                      <span
                        key={perm.key}
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                          active
                            ? 'border-[#16f174]/50 bg-[#16f174]/15 text-[#7ef7b0]'
                            : 'border-[#5ca9d8]/20 bg-[#041935]/60 text-[#6e91b3] line-through'
                        }`}
                      >
                        {perm.label}
                      </span>
                    );
                  })}
                </div>
              </div>

              <div className="mt-4 flex justify-end gap-2 border-t border-[#5ca9d8]/25 pt-2.5">
                <button
                  type="button"
                  onClick={() => openEdit(role)}
                  className="rounded-md border border-[#38bdf8]/50 bg-[#0b3e73] px-3 py-1 text-[11px] font-semibold text-[#d9f3ff] hover:bg-[#115092]"
                >
                  Edit Role
                </button>
                {!role.is_system ? (
                  <button
                    type="button"
                    disabled={usersAssigned > 0}
                    onClick={() => handleDelete(role)}
                    className="rounded-md border border-[#ff6b64]/50 bg-[#521622] px-3 py-1 text-[11px] font-semibold text-[#ffb3af] hover:bg-[#701d2d] disabled:opacity-40"
                  >
                    Hapus
                  </button>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      {showForm ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="role-modal-title"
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
              <h2 id="role-modal-title" className="text-[16px] font-bold text-white">
                {editing ? 'Edit Role' : 'Tambah Role Baru'}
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
              <div>
                <label htmlFor="role-nama" className="mb-1 block text-[11px] font-semibold text-[#b4d6f4]">
                  Nama Role *
                </label>
                <input
                  id="role-nama"
                  type="text"
                  value={form.nama_role}
                  onChange={(e) => setForm((p) => ({ ...p, nama_role: e.target.value }))}
                  placeholder="Contoh: Koordinator CCTV"
                  className={INPUT_CLS}
                />
              </div>

              <div>
                <label htmlFor="role-kode" className="mb-1 block text-[11px] font-semibold text-[#b4d6f4]">
                  Kode Role *
                </label>
                <input
                  id="role-kode"
                  type="text"
                  value={form.kode_role}
                  onChange={(e) => setForm((p) => ({ ...p, kode_role: e.target.value }))}
                  placeholder="KOOR_CCTV"
                  className={INPUT_CLS}
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="role-level" className="mb-1 block text-[11px] font-semibold text-[#b4d6f4]">
                  Tingkat Wilayah
                </label>
                <select
                  id="role-level"
                  value={form.level}
                  onChange={(e) => setForm((p) => ({ ...p, level: e.target.value as GeoLevel }))}
                  className={INPUT_CLS}
                >
                  <option value="nasional">{LEVEL_LABELS.nasional}</option>
                  <option value="provinsi">{LEVEL_LABELS.provinsi}</option>
                  <option value="kab_kota">{LEVEL_LABELS.kab_kota}</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="role-deskripsi" className="mb-1 block text-[11px] font-semibold text-[#b4d6f4]">
                  Deskripsi
                </label>
                <input
                  id="role-deskripsi"
                  type="text"
                  value={form.deskripsi}
                  onChange={(e) => setForm((p) => ({ ...p, deskripsi: e.target.value }))}
                  placeholder="Ringkasan tanggung jawab role"
                  className={INPUT_CLS}
                />
              </div>

              <div className="sm:col-span-2">
                <p className="mb-1.5 block text-[11px] font-semibold text-[#b4d6f4]">Hak Akses Modul</p>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {ALL_PERMISSIONS.map((perm) => {
                    const checked = form.permissions.includes(perm.key);
                    return (
                      <label
                        key={perm.key}
                        className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-[12px] ${
                          checked
                            ? 'border-[#13b5fc] bg-[#0d3b6c] text-white'
                            : 'border-[#5ca9d8]/30 bg-[#041b38] text-[#9ec1e4]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => togglePermission(perm.key)}
                          className="accent-[#13b5fc]"
                        />
                        <span>{perm.label}</span>
                      </label>
                    );
                  })}
                </div>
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
                className={`rounded-lg px-4 py-2 text-[13px] font-bold ${BTN_PRIMARY}`}
              >
                {editing ? 'Simpan Perubahan' : 'Simpan Role'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
};
