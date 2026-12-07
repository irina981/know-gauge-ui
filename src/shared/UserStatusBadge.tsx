import { Badge, Tooltip } from '@mantine/core';
import { formatDateTime } from '@/shared/format';

/**
 * Whether a user is active or deactivated (KG-73); hovering a deactivated one says when and by whom.
 */
export function UserStatusBadge({
  deactivatedAt,
  deactivatedByName,
}: {
  deactivatedAt?: string | null;
  deactivatedByName?: string | null;
}) {
  if (!deactivatedAt) {
    return (
      <Badge size="sm" variant="light" color="teal" tt="none">
        Active
      </Badge>
    );
  }
  const by = deactivatedByName ? ` by ${deactivatedByName}` : '';
  return (
    <Tooltip label={`Deactivated on ${formatDateTime(deactivatedAt)}${by}`} multiline w={240}>
      <Badge size="sm" variant="light" color="gray" tt="none">
        Deactivated
      </Badge>
    </Tooltip>
  );
}
