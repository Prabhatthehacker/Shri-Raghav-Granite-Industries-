export type Role = 'owner' | 'manager' | 'operator' | 'accountant';
export type Action =
  | 'approve_production' | 'verify_payment' | 'post_journal' | 'manage_users' | 'backup' | 'restore'
  | 'edit_settings' | 'create_sales' | 'create_purchase' | 'record_production' | 'view_reports'
  | 'record_payment' | 'record_dispatch' | 'manage_fleet' | 'adjust_stock' | 'manage_parties' | 'manage_vault';

const MAP: Record<Role, Action[] | '*'> = {
  owner: '*',
  manager: ['approve_production', 'backup', 'create_sales', 'create_purchase', 'record_production', 'view_reports',
    'record_payment', 'record_dispatch', 'manage_fleet', 'adjust_stock', 'manage_parties', 'manage_vault'],
  operator: ['record_production', 'record_dispatch', 'manage_fleet', 'manage_vault'],
  accountant: ['post_journal', 'verify_payment', 'record_payment', 'view_reports', 'create_sales', 'create_purchase', 'manage_parties', 'manage_vault'],
};
export const can = (r: Role, a: Action): boolean => MAP[r] === '*' || (MAP[r] as Action[]).includes(a);
