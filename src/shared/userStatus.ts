/** A user's status (KG-73), as the API names it. */
export type UserStatus = 'ACTIVE' | 'DEACTIVATED';

export const USER_STATUSES: { value: UserStatus; label: string }[] = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'DEACTIVATED', label: 'Deactivated' },
];

export function isDeactivated(user: { status?: string | null }): boolean {
  return user.status === 'DEACTIVATED';
}
