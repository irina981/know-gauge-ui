/** The status filter of a user list: everyone, only active or only deactivated users. */
export type StatusFilter = 'all' | 'active' | 'deactivated';

export const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'deactivated', label: 'Deactivated' },
];
