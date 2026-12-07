import { Badge } from '@mantine/core';

/** A user's status (KG-73): active, or deactivated by an admin. */
export function UserStatusBadge({ status }: { status?: string | null }) {
  return status === 'DEACTIVATED' ? (
    <Badge size="sm" variant="light" color="gray" tt="none">
      Deactivated
    </Badge>
  ) : (
    <Badge size="sm" variant="light" color="teal" tt="none">
      Active
    </Badge>
  );
}
