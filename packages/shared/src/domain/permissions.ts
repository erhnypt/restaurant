export const ROLES = ['owner', 'manager', 'cashier', 'waiter', 'kitchen'] as const;
export type Role = (typeof ROLES)[number];

const O: readonly Role[] = ['owner'];
const OM: readonly Role[] = ['owner', 'manager'];
const OMC: readonly Role[] = ['owner', 'manager', 'cashier'];
const OMCW: readonly Role[] = ['owner', 'manager', 'cashier', 'waiter'];
const ALL: readonly Role[] = ROLES;
const OMK: readonly Role[] = ['owner', 'manager', 'kitchen'];

/** İzin matrisi (plan §3). API ve web aynı sabiti kullanır. */
export const PERMISSION_ROLES = {
  'overview.read': OMCW,
  'orders.read': ALL,
  'orders.create': OMCW,
  /** Durum ucuna giriş; hangi adımın kime açık olduğu `advancePermission`dadır. */
  'orders.advance': ALL,
  'orders.prepare': OMK,
  'orders.serve': OMCW,
  'orders.void': OMC,
  'checks.pay': OMC,
  'checks.discount': OM,
  'floor.read': OMCW,
  'floor.operate': OMCW,
  'floor.edit': OM,
  'reservations.read': OMCW,
  'reservations.write': OMCW,
  'guests.read': OMCW,
  'guests.write': OMC,
  'guests.erase': OM,
  'menu.read': ALL,
  'menu.soldout': OMK,
  'menu.write': OM,
  'inventory.read': OMK,
  'inventory.count': OMK,
  'inventory.write': OM,
  'staff.read': OM,
  'staff.write': OM,
  'reports.read': OM,
  'exports.read': OM,
  'shifts.read': ALL,
  'settings.write': OM,
  'users.manage': OM,
  'billing.read': O,
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSION_ROLES;
export const PERMISSIONS = Object.keys(PERMISSION_ROLES) as Permission[];

export function can(role: Role, permission: Permission): boolean {
  return (PERMISSION_ROLES[permission] as readonly Role[]).includes(role);
}

export function permissionsFor(role: Role): Permission[] {
  return PERMISSIONS.filter((p) => can(role, p));
}

/** users.manage: manager, owner hesaplarına dokunamaz (ve owner atayamaz). */
export function canManageUser(actor: Role, target: Role): boolean {
  if (!can(actor, 'users.manage')) return false;
  return actor === 'owner' || target !== 'owner';
}

/** Servis etme (ve geri alma) salonun, diğer adımlar mutfağın işidir. İptal ayrıca `orders.void` ister. */
export function advancePermission(from: string, to: string): Permission {
  return from === 'served' || to === 'served' ? 'orders.serve' : 'orders.prepare';
}
