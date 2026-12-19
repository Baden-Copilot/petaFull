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

/**
 * Menentukan tingkat cakupan wilayah user mengikuti aturan SM-Lite:
 * - SuperAdmin / Executive1 / nasional → 'nasional'
 * - AdminPolda / Executive2 / provinsi → 'provinsi' (walaupun akun menyimpan wilayah kab/kota)
 * - AdminPolres / Executive3 / Operator → 'kab_kota'
 * - Fallback bila role kustom: wilayah → 'kab_kota', daerah → 'provinsi', kosong → 'nasional'
 */
export function getGeoLevel(user?: UserItem | null, roleList: RoleItem[] = []): GeoLevel {
  if (!user) return 'nasional';
  const matchedRole = resolveUserRole(user, roleList);
  const roleLevel = (matchedRole?.level || '').trim().toLowerCase();
  const userLevel = (user.level || '').trim().toLowerCase();
  const role = (user.role || '').trim().toLowerCase().replace(/[\s_-]+/g, '');
  const wilayah = (user.wilayah || '').trim();
  const daerah = (user.daerah || '').trim();
  const hasWilayah = Boolean(wilayah && !/^(semua|all|0|00|null|-)$/i.test(wilayah));
  const hasDaerah = Boolean(daerah && !/^(semua|all|0|00|null|-)$/i.test(daerah));

  // Aturan plafon role SM-Lite menang atas isian daerah/wilayah
  if (/superadmin/.test(role) || /^executive1$|^eksekutif1$/.test(role)) {
    return 'nasional';
  }
  if (/adminpolda|adminprovinsi/.test(role) || /^executive2$|^eksekutif2$/.test(role)) {
    return 'provinsi';
  }
  if (/adminpolres|^operator|polres/.test(role) || /^executive3$|^eksekutif3$/.test(role)) {
    return hasWilayah ? 'kab_kota' : hasDaerah ? 'provinsi' : 'kab_kota';
  }

  // Untuk role lain, ikuti isian wilayah/daerah dari akun SM-Lite terlebih dulu
  if (hasWilayah) return 'kab_kota';
  if (hasDaerah) return 'provinsi';
  if (roleLevel === 'kab_kota' || roleLevel === 'provinsi' || roleLevel === 'nasional') {
    return roleLevel;
  }
  if (userLevel === 'kab_kota' || userLevel === 'provinsi' || userLevel === 'nasional') {
    return userLevel;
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
  if (/super\s*admin/.test(roleName)) return true;
  if (/executive|eksekutif/.test(roleName)) return permission === 'peta:view';
  return permission === 'peta:view';
}
