import type { GeoLevel, PermissionKey, RoleItem, UserItem } from '../types';

export type { GeoLevel };

export const ALL_PERMISSIONS: Array<{ key: PermissionKey; label: string; group: string }> = [
  { key: 'peta:view', label: 'Lihat Satu Peta & Layer', group: 'Peta' },
  { key: 'cctv:create', label: 'Tambah Titik CCTV', group: 'CCTV' },
  { key: 'cctv:edit', label: 'Ubah Data & Geser Pin CCTV', group: 'CCTV' },
  { key: 'cctv:delete', label: 'Hapus Titik CCTV', group: 'CCTV' },
  { key: 'user:manage', label: 'Kelola User Management', group: 'Administrasi' },
  { key: 'role:manage', label: 'Kelola Role & Hak Akses', group: 'Administrasi' },
];

export function resolveUserRole(user?: UserItem | null, roleList: RoleItem[] = []): RoleItem | undefined {
  if (!user || !roleList.length) return undefined;
  return roleList.find(
    (role) =>
      (user.id_role && role.id_role === user.id_role)
      || role.kode_role.toLowerCase() === (user.role || '').trim().toLowerCase()
      || role.nama_role.toLowerCase() === (user.role || '').trim().toLowerCase(),
  );
}

/** Menentukan tingkat cakupan wilayah user untuk mengunci filter Provinsi / Kab-Kota. */
export function getGeoLevel(user?: UserItem | null, roleList: RoleItem[] = []): GeoLevel {
  if (!user) return 'nasional';
  const matchedRole = resolveUserRole(user, roleList);
  const level = (matchedRole?.level || user.level || '').trim().toLowerCase();
  const role = (user.role || '').trim().toLowerCase();
  const wilayah = (user.wilayah || '').trim();
  const daerah = (user.daerah || '').trim();

  if (level === 'nasional' || /executive|eksekutif|super\s*admin|nasional/.test(role)) {
    return 'nasional';
  }

  if (
    level === 'kab_kota'
    || /polres|kab|kota/.test(role)
    || (wilayah && !/^(semua|all|0|00|null|-)$/i.test(wilayah))
  ) {
    return 'kab_kota';
  }

  if (
    level === 'provinsi'
    || /polda|provinsi/.test(role)
    || (daerah && !/^(semua|all|0|00|null|-)$/i.test(daerah))
  ) {
    return 'provinsi';
  }

  return 'nasional';
}

export function hasPermission(
  user: UserItem | null | undefined,
  roleList: RoleItem[],
  permission: PermissionKey,
): boolean {
  if (!user) return false;
  const matchedRole = resolveUserRole(user, roleList);
  if (matchedRole) return matchedRole.permissions.includes(permission);
  // Fallback bila role belum ditemukan di daftar role
  const roleName = (user.role || '').toLowerCase();
  if (/super|admin|nasional/.test(roleName)) return true;
  return permission === 'peta:view';
}
