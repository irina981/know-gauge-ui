import {
  ActionIcon,
  Badge,
  Button,
  CopyButton,
  Group,
  Menu,
  Modal,
  Paper,
  Radio,
  Select,
  SegmentedControl,
  Stack,
  Table,
  Text,
  TextInput,
  Textarea,
  Title,
  Tooltip,
  UnstyledButton,
  VisuallyHidden,
} from '@mantine/core';
import { useDebouncedValue, useDisclosure } from '@mantine/hooks';
import { notifications } from '@mantine/notifications';
import {
  IconCheck,
  IconCopy,
  IconDots,
  IconMailForward,
  IconPlayerPause,
  IconPlayerPlay,
  IconSearch,
  IconSend,
  IconTrash,
  IconUserCog,
  IconUserMinus,
  IconUserPlus,
  IconUsers,
} from '@tabler/icons-react';
import { useState } from 'react';
import { isOrganizationAdmin, useMe } from '@/api/account';
import { useViewedWorkspace } from '@/app/viewedWorkspace';
import {
  useActivateOrganizationUser,
  useChangeOrganizationUserRole,
  useDeactivateOrganizationUser,
  useInviteToOrganization,
  useOrganizationInvitations,
  useOrganizationUsers,
  useRemoveOrganizationUser,
  useResendOrganizationInvitation,
  useRevokeOrganizationInvitation,
} from '@/api/organization';
import type { TenantUserDto } from '@/api/types';
import { InvitationStatus } from '@/features/admin/WorkspaceInvitationsModal';
import { EmptyState, ErrorAlert, PageHeader, PageLoader } from '@/shared/components';
import { confirmDelete } from '@/shared/confirm';
import { DeleteWorkspaceModal, DeletionWarning } from '@/shared/DeleteWorkspaceModal';
import { countUnique, parseEmails } from '@/shared/emails';
import { formatDateTime, formatUsd } from '@/shared/format';
import { RoleBadges } from '@/shared/RoleBadges';
import { isDeactivated, USER_STATUSES } from '@/shared/userStatus';
import { sortRows, usePagedRows, useSort, type SortValue } from '@/shared/table/sorting';
import { ColumnHeader, ColumnPicker, TablePager } from '@/shared/table/TableControls';
import { useTableLayout, type TableColumn } from '@/shared/table/useTableLayout';
import { UserStatusBadge } from '@/shared/UserStatusBadge';
import { INVITABLE_ROLES, ROLES, roleLabel } from '@/shared/roles';

const numberFormat = new Intl.NumberFormat();

/**
 * The people of an organization workspace, for its tenant admins (ADR016): who works in it with which roles, and
 * the invitations that bring more, each as admin, user or viewer. An admin viewing another workspace (ADR013) sees
 * the same lists, read-only, for an organization.
 */
export function WorkspaceUsersPage() {
  const { data: me } = useMe();
  const viewed = useViewedWorkspace();
  const [inviting, { open, close }] = useDisclosure(false);
  const workspaceName = viewed ? viewed.name : me?.tenantName;
  return (
    <>
      <PageHeader
        eyebrow={`${workspaceName ? `${workspaceName} workspace` : 'Workspace'}${viewed ? ' · read-only' : ''}`}
        title="Users"
        description="The people who work in this workspace, their roles, and the invitations to it."
        icon={IconUsers}
        actions={
          viewed ? null : (
            <Button variant="gradient" leftSection={<IconUserPlus size={18} />} onClick={open}>
              Invite people
            </Button>
          )
        }
      />
      <Stack gap="xl">
        <UsersSection myId={viewed ? undefined : me?.userId} canManage={!viewed && isOrganizationAdmin(me)} />
        <InvitationsSection readOnly={!!viewed} />
      </Stack>
      <Modal opened={inviting} onClose={close} title="Invite people" size="lg" centered>
        <InviteForm onDone={close} />
      </Modal>
    </>
  );
}

/** Whether this is a tenant admin who is not deactivated; a deactivated admin does not count as one (KG-73). */
function isActiveAdmin(user: TenantUserDto) {
  return !isDeactivated(user) && !!user.roles?.includes('TENANT_ADMIN');
}

/** Whether the user is the only active tenant admin, whom the workspace cannot lose. */
function isLastActiveAdmin(user: TenantUserDto, users: TenantUserDto[]) {
  return isActiveAdmin(user) && users.filter(isActiveAdmin).length <= 1;
}

/** Why the user cannot be removed (KG-65), as the API would refuse it; undefined when they can. */
function removalBlockedReason(user: TenantUserDto, users: TenantUserDto[], myId?: number) {
  if (user.id === myId) return 'You cannot remove yourself. To leave, use Leave workspace in your Profile.';
  if (user.roles?.includes('ADMIN')) return 'An application admin cannot be removed.';
  if (isLastActiveAdmin(user, users)) {
    return 'The last admin of this workspace cannot be removed.';
  }
  if (user.hasTestsWithAttempts) return 'They created tests that have attempts, so they cannot be removed.';
  return undefined;
}

/** Why the user's role cannot be changed (KG-75), as the API would refuse it; undefined when it can. */
function roleChangeBlockedReason(user: TenantUserDto, users: TenantUserDto[]) {
  if (user.roles?.includes('ADMIN')) return 'An application admin’s role is not changed here.';
  if (isLastActiveAdmin(user, users)) {
    return 'The last admin of this workspace keeps the admin role. Make someone else an admin first.';
  }
  return undefined;
}

/** Why the user cannot be deactivated (KG-73), as the API would refuse it; undefined when they can. */
function deactivationBlockedReason(user: TenantUserDto, users: TenantUserDto[], myId?: number) {
  if (user.id === myId) return 'You cannot deactivate yourself.';
  if (user.roles?.includes('ADMIN')) return 'An application admin cannot be deactivated.';
  if (isLastActiveAdmin(user, users)) {
    return 'The last active admin of this workspace cannot be deactivated. Make someone else an admin first.';
  }
  return undefined;
}

function displayName(user: TenantUserDto) {
  return user.displayName ?? user.email ?? `User ${user.id}`;
}

/**
 * Picks a user's one workspace role (KG-75). Hovering a role says what it may do, as on the role badges; an
 * application admin's role is not shown here and is kept.
 */
function ChangeRoleModal({
  user,
  isMe,
  onClose,
}: {
  user: TenantUserDto | null;
  isMe: boolean;
  onClose: () => void;
}) {
  const current = INVITABLE_ROLES.find((r) => user?.roles?.includes(r));
  const [role, setRole] = useState<string | undefined>(current);
  const changeRole = useChangeOrganizationUserRole();
  const name = user ? displayName(user) : '';
  const save = () => {
    if (user?.id == null || !role) return;
    changeRole.mutate(
      { userId: user.id, role },
      {
        onSuccess: () => {
          const who = isMe ? 'You are' : `${name} is`;
          notifications.show({
            color: 'teal',
            message: `${who} now ${role === 'TENANT_ADMIN' ? 'an' : 'a'} ${roleLabel(role).toLowerCase()} of this workspace`,
          });
          onClose();
        },
      },
    );
  };
  return (
    <Modal opened={user != null} onClose={onClose} title={`Change the role of ${name}`} centered>
      <Stack>
        <Radio.Group value={role} onChange={setRole}>
          <Stack gap="xs">
            {INVITABLE_ROLES.map((r) => (
              <Tooltip
                key={r}
                label={ROLES[r].description}
                multiline
                w={260}
                openDelay={300}
                position="right"
              >
                <Radio.Card value={r} radius="md" p="sm">
                  <Group wrap="nowrap" gap="sm">
                    <Radio.Indicator />
                    <Text size="sm" fw={600}>
                      {ROLES[r].label}
                    </Text>
                    {r === current && (
                      <Badge size="xs" variant="outline" tt="none">
                        Current
                      </Badge>
                    )}
                  </Group>
                </Radio.Card>
              </Tooltip>
            ))}
          </Stack>
        </Radio.Group>
        {isMe && role !== current && current === 'TENANT_ADMIN' && (
          <Text size="xs" c="dimmed">
            You will no longer manage this workspace&apos;s users and settings.
          </Text>
        )}
        {changeRole.error && <ErrorAlert error={changeRole.error} title="Could not change the role" />}
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={!role || role === current} loading={changeRole.isPending}>
            Change role
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

/** The columns of the users table; each sorts in the browser but the roles. */
type ColumnKey = 'name' | 'email' | 'roles' | 'status' | 'createdAt' | 'lastSeenAt' | 'tests' | 'usage';

const SORTABLE: ReadonlySet<ColumnKey> = new Set([
  'name',
  'email',
  'status',
  'createdAt',
  'lastSeenAt',
  'tests',
  'usage',
]);

/** As on Admin → Users: the user's name always shows, their email under it unless the Email column is shown. */
const COLUMNS: TableColumn<ColumnKey>[] = [
  { key: 'name', label: 'User', width: 260, min: 140, hideable: false },
  { key: 'email', label: 'Email', width: 240, min: 120, hiddenByDefault: true },
  { key: 'roles', label: 'Roles', width: 200, min: 100 },
  { key: 'status', label: 'Status', width: 130, min: 90 },
  { key: 'createdAt', label: 'Joined', width: 170, min: 100 },
  { key: 'lastSeenAt', label: 'Last seen', width: 170, min: 100 },
  { key: 'tests', label: 'Tests this month', width: 150, min: 90 },
  { key: 'usage', label: 'AI tokens this month', width: 190, min: 120 },
];

/** The last column, with the row's actions menu, keeps its width. */
const MENU_WIDTH = 52;

function tokensOf(user: TenantUserDto) {
  return (user.usage?.llmInputTokens ?? 0) + (user.usage?.llmOutputTokens ?? 0);
}

function sortValue(user: TenantUserDto, key: ColumnKey): SortValue {
  switch (key) {
    case 'name':
      return displayName(user);
    case 'email':
      return user.email;
    case 'status':
      return user.status;
    case 'createdAt':
      return user.createdAt;
    case 'lastSeenAt':
      return user.lastSeenAt;
    case 'tests':
      return user.usage?.tests ?? 0;
    case 'usage':
      return tokensOf(user);
    default:
      return undefined;
  }
}

/**
 * The workspace's users as on Admin → Users: search, filters by role and status, sortable columns the user picks and
 * resizes, and pages. Workspaces are small, so all of it happens in the browser on the full list, which the checks of
 * the row actions need anyway (e.g. the last active admin).
 */
function UsersSection({ myId, canManage }: { myId?: number; canManage: boolean }) {
  const { data: users, isLoading, error } = useOrganizationUsers();
  const remove = useRemoveOrganizationUser();
  const deactivate = useDeactivateOrganizationUser();
  const activate = useActivateOrganizationUser();
  const [search, setSearch] = useState('');
  const [debouncedSearch] = useDebouncedValue(search.trim().toLowerCase(), 200);
  const [role, setRole] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [removing, setRemoving] = useState<TenantUserDto | null>(null);
  const [changingRole, setChangingRole] = useState<TenantUserDto | null>(null);
  const { sort, changeSort } = useSort<ColumnKey>({ key: 'name', ascending: true });
  const layout = useTableLayout({
    storageKey: 'kg.workspace.users',
    columns: COLUMNS,
    actionsWidth: canManage ? MENU_WIDTH : 0,
  });
  const { shown, truncate } = layout;
  const all = users ?? [];
  const filtered = all.filter(
    (u) =>
      (!debouncedSearch ||
        (u.displayName ?? '').toLowerCase().includes(debouncedSearch) ||
        (u.email ?? '').toLowerCase().includes(debouncedSearch)) &&
      (!role || !!u.roles?.includes(role)) &&
      (!status || u.status === status),
  );
  const resetKey = `${debouncedSearch}|${role}|${status}|${sort.key}|${sort.ascending}|${layout.pageSize}`;
  const paged = usePagedRows(sortRows(filtered, sort, sortValue), layout.pageSize, resetKey);

  if (isLoading) return <PageLoader />;
  if (error || !users) return <ErrorAlert error={error} title="Could not load the users" />;
  const closeRemoval = () => {
    setRemoving(null);
    remove.reset();
  };
  const removingName = removing ? displayName(removing) : '';
  const isFiltered = !!debouncedSearch || !!role || !!status;
  const confirmDeactivation = (user: TenantUserDto) => {
    const name = displayName(user);
    confirmDelete({
      title: `Deactivate ${name}?`,
      message: `${name} can no longer sign in or use this workspace until you reactivate them. Their account, role and everything they created stay.`,
      confirmLabel: 'Deactivate',
      onConfirm: () =>
        deactivate.mutate(user.id!, {
          onSuccess: () => notifications.show({ color: 'teal', message: `${name} was deactivated` }),
        }),
    });
  };
  const reactivate = (user: TenantUserDto) =>
    activate.mutate(user.id!, {
      onSuccess: () =>
        notifications.show({
          color: 'teal',
          message: `${displayName(user)} was reactivated and can sign in again`,
        }),
    });
  return (
    <div>
      <Group gap="sm" mb="md" align="flex-end">
        <TextInput
          label="Search"
          placeholder="Name or email"
          leftSection={<IconSearch size={16} />}
          value={search}
          onChange={(event) => setSearch(event.currentTarget.value)}
          style={{ flex: '1 1 240px', maxWidth: 360 }}
        />
        <Select
          label="Role"
          placeholder="All roles"
          clearable
          data={Object.entries(ROLES).map(([value, { label }]) => ({ value, label }))}
          value={role}
          onChange={setRole}
          w={190}
        />
        <Select
          label="Status"
          placeholder="Everyone"
          clearable
          data={USER_STATUSES}
          value={status}
          onChange={setStatus}
          w={160}
        />
        <ColumnPicker layout={layout} />
      </Group>

      {filtered.length === 0 ? (
        <EmptyState title={isFiltered ? 'No matching users' : 'No users yet'} icon={IconUsers}>
          {isFiltered ? 'Try another search or filter.' : 'Invite people to work in this workspace.'}
        </EmptyState>
      ) : (
        <Paper p="sm">
          <Table.ScrollContainer minWidth={layout.scrollMinWidth}>
            <Table verticalSpacing="sm" {...layout.tableProps}>
              <Table.Thead>
                <Table.Tr>
                  {layout.visibleColumns.map((c) => (
                    <ColumnHeader
                      key={c.key}
                      column={c}
                      layout={layout}
                      sort={sort}
                      onSort={SORTABLE.has(c.key) ? changeSort : undefined}
                    />
                  ))}
                  {canManage && (
                    <Table.Th style={{ width: MENU_WIDTH }}>
                      <VisuallyHidden>Actions</VisuallyHidden>
                    </Table.Th>
                  )}
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {paged.rows.map((user) => {
                  const name = displayName(user);
                  const blocked = removalBlockedReason(user, users, myId);
                  const roleBlocked = roleChangeBlockedReason(user, users);
                  const deactivationBlocked = deactivationBlockedReason(user, users, myId);
                  const pending =
                    (deactivate.isPending && deactivate.variables === user.id) ||
                    (activate.isPending && activate.variables === user.id);
                  return (
                    <Table.Tr key={user.id} style={isDeactivated(user) ? { opacity: 0.6 } : undefined}>
                      <Table.Td>
                        <Group gap="xs" wrap="nowrap">
                          <Text size="sm" fw={500} truncate={truncate} title={name}>
                            {name}
                          </Text>
                          {user.id === myId && (
                            <Badge variant="light" size="sm" style={truncate ? { flexShrink: 0 } : undefined}>
                              You
                            </Badge>
                          )}
                        </Group>
                        {!shown('email') && user.displayName && user.email && (
                          <Text size="xs" c="dimmed" truncate={truncate} title={user.email}>
                            {user.email}
                          </Text>
                        )}
                      </Table.Td>
                      {shown('email') && (
                        <Table.Td>
                          <Text size="sm" truncate={truncate} title={user.email}>
                            {user.email ?? '—'}
                          </Text>
                        </Table.Td>
                      )}
                      {shown('roles') && (
                        <Table.Td>
                          {canManage && !roleBlocked ? (
                            <UnstyledButton
                              onClick={() => setChangingRole(user)}
                              aria-label={`Change the role of ${name}`}
                              style={{ cursor: 'pointer' }}
                            >
                              <RoleBadges roles={user.roles} />
                            </UnstyledButton>
                          ) : (
                            <RoleBadges roles={user.roles} />
                          )}
                        </Table.Td>
                      )}
                      {shown('status') && (
                        <Table.Td>
                          <UserStatusBadge status={user.status} />
                        </Table.Td>
                      )}
                      {shown('createdAt') && (
                        <Table.Td style={{ whiteSpace: 'nowrap' }}>
                          <Text size="sm">{formatDateTime(user.createdAt)}</Text>
                        </Table.Td>
                      )}
                      {shown('lastSeenAt') && (
                        <Table.Td style={{ whiteSpace: 'nowrap' }}>
                          <Text size="sm" c={user.lastSeenAt ? undefined : 'dimmed'}>
                            {user.lastSeenAt ? formatDateTime(user.lastSeenAt) : 'Never'}
                          </Text>
                        </Table.Td>
                      )}
                      {shown('tests') && <Table.Td>{numberFormat.format(user.usage?.tests ?? 0)}</Table.Td>}
                      {shown('usage') && (
                        <Table.Td>
                          <Text size="sm">{numberFormat.format(tokensOf(user))}</Text>
                          {!!user.usage?.llmCostUsd && (
                            <Text size="xs" c="dimmed">
                              {formatUsd(user.usage.llmCostUsd)}
                            </Text>
                          )}
                        </Table.Td>
                      )}
                      {canManage && (
                        <Table.Td>
                          <Menu position="bottom-end" withinPortal>
                            <Menu.Target>
                              <ActionIcon
                                variant="subtle"
                                color="gray"
                                aria-label={`Actions for ${name}`}
                                loading={pending}
                              >
                                <IconDots size={18} />
                              </ActionIcon>
                            </Menu.Target>
                            <Menu.Dropdown>
                              {/* A disabled item gets no hover events, so each tooltip sits on a wrapper. */}
                              <Tooltip
                                label={roleBlocked}
                                disabled={!roleBlocked}
                                position="left"
                                multiline
                                w={260}
                              >
                                <div>
                                  <Menu.Item
                                    leftSection={<IconUserCog size={16} />}
                                    disabled={!!roleBlocked}
                                    onClick={() => setChangingRole(user)}
                                  >
                                    Change role
                                  </Menu.Item>
                                </div>
                              </Tooltip>
                              {isDeactivated(user) ? (
                                <Menu.Item
                                  leftSection={<IconPlayerPlay size={16} />}
                                  onClick={() => reactivate(user)}
                                >
                                  Reactivate
                                </Menu.Item>
                              ) : (
                                <Tooltip
                                  label={deactivationBlocked}
                                  disabled={!deactivationBlocked}
                                  position="left"
                                  multiline
                                  w={260}
                                >
                                  <div>
                                    <Menu.Item
                                      leftSection={<IconPlayerPause size={16} />}
                                      disabled={!!deactivationBlocked}
                                      onClick={() => confirmDeactivation(user)}
                                    >
                                      Deactivate
                                    </Menu.Item>
                                  </div>
                                </Tooltip>
                              )}
                              <Tooltip label={blocked} disabled={!blocked} position="left" multiline w={260}>
                                <div>
                                  <Menu.Item
                                    color="red"
                                    leftSection={<IconUserMinus size={16} />}
                                    disabled={!!blocked}
                                    onClick={() => setRemoving(user)}
                                  >
                                    Remove from workspace
                                  </Menu.Item>
                                </div>
                              </Tooltip>
                            </Menu.Dropdown>
                          </Menu>
                        </Table.Td>
                      )}
                    </Table.Tr>
                  );
                })}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
          <TablePager
            layout={layout}
            page={paged.page}
            pageCount={paged.pageCount}
            onPage={paged.setPage}
            summary={`${filtered.length} ${filtered.length === 1 ? 'user' : 'users'}`}
          />
        </Paper>
      )}
      <ChangeRoleModal
        // A new one per user, so it starts at that user's role.
        key={`role-${changingRole?.id ?? 'none'}`}
        user={changingRole}
        isMe={changingRole != null && changingRole.id === myId}
        onClose={() => setChangingRole(null)}
      />
      <DeleteWorkspaceModal
        // A new one per user, so nothing typed for the last one stays.
        key={removing?.id ?? 'none'}
        opened={removing != null}
        onClose={closeRemoval}
        title={`Remove ${removingName}?`}
        workspaceName={removing?.email ?? removingName}
        confirmLabel="Remove user"
        confirmIcon={<IconUserMinus size={16} />}
        errorTitle="Could not remove the user"
        onConfirm={() =>
          removing?.id != null &&
          remove.mutate(removing.id, {
            onSuccess: () => {
              notifications.show({
                color: 'teal',
                message: `${removingName} was removed from the workspace`,
              });
              closeRemoval();
            },
          })
        }
        pending={remove.isPending}
        error={remove.error}
      >
        <DeletionWarning>
          The account of {removingName} is deleted: they can no longer sign in to KnowGauge. The topics,
          documents and tests they created stay in this workspace.
        </DeletionWarning>
      </DeleteWorkspaceModal>
    </div>
  );
}

function InvitationsSection({ readOnly }: { readOnly: boolean }) {
  const { data: invitations, isLoading, error } = useOrganizationInvitations();
  const resend = useResendOrganizationInvitation();
  const revoke = useRevokeOrganizationInvitation();
  // Accepted invitations are the users above; only the open ones are listed here.
  const pending = invitations?.filter((i) => !i.acceptedAt);

  return (
    <Stack gap="sm">
      <Title order={2} fz="lg">
        Invitations
      </Title>
      {isLoading && <PageLoader />}
      {error && <ErrorAlert error={error} title="Could not load the invitations" />}
      {pending && pending.length === 0 && (
        <Paper p="md">
          <EmptyState title="No open invitations" icon={IconMailForward}>
            {readOnly
              ? 'Nobody has been invited to this workspace and not joined yet.'
              : 'Invite people to work in this workspace as an admin, a user or a viewer.'}
          </EmptyState>
        </Paper>
      )}
      {pending && pending.length > 0 && (
        <Paper p={0}>
          <Table.ScrollContainer minWidth={620}>
            <Table verticalSpacing="xs" horizontalSpacing="md">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Email</Table.Th>
                  <Table.Th>Role</Table.Th>
                  <Table.Th>Status</Table.Th>
                  <Table.Th>Last sent</Table.Th>
                  {!readOnly && <Table.Th />}
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {pending.map((inv) => (
                  <Table.Tr key={inv.id}>
                    <Table.Td>
                      <Text size="sm">{inv.email}</Text>
                    </Table.Td>
                    <Table.Td>
                      <RoleBadges roles={inv.role ? [inv.role] : []} />
                    </Table.Td>
                    <Table.Td>
                      <InvitationStatus invitation={inv} />
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm">{inv.sentAt ? formatDateTime(inv.sentAt) : '—'}</Text>
                    </Table.Td>
                    {!readOnly && (
                      <Table.Td>
                        <Group gap={4} justify="flex-end" wrap="nowrap">
                          <CopyButton value={inv.link ?? ''}>
                            {({ copied, copy }) => (
                              <Tooltip label={copied ? 'Copied' : 'Copy the link'}>
                                <ActionIcon
                                  variant="subtle"
                                  color={copied ? 'teal' : undefined}
                                  onClick={copy}
                                  aria-label="Copy the link"
                                >
                                  {copied ? <IconCheck size={16} /> : <IconCopy size={16} />}
                                </ActionIcon>
                              </Tooltip>
                            )}
                          </CopyButton>
                          <Tooltip label="Send the link again">
                            <ActionIcon
                              variant="subtle"
                              aria-label={`Resend the invitation to ${inv.email}`}
                              loading={resend.isPending && resend.variables === inv.id}
                              onClick={() =>
                                resend.mutate(inv.id!, {
                                  onSuccess: (r) =>
                                    notifications.show(
                                      r.sendError
                                        ? { color: 'red', title: 'Not sent', message: r.sendError }
                                        : { color: 'teal', message: `Invitation sent to ${r.email}` },
                                    ),
                                })
                              }
                            >
                              <IconMailForward size={16} />
                            </ActionIcon>
                          </Tooltip>
                          <Tooltip label="Revoke: the link stops working">
                            <ActionIcon
                              variant="subtle"
                              color="red"
                              aria-label={`Revoke the invitation to ${inv.email}`}
                              onClick={() =>
                                confirmDelete({
                                  title: 'Revoke invitation',
                                  message: `Revoke the invitation to ${inv.email}? Their link stops working.`,
                                  confirmLabel: 'Revoke',
                                  onConfirm: () => revoke.mutate(inv.id!),
                                })
                              }
                            >
                              <IconTrash size={16} />
                            </ActionIcon>
                          </Tooltip>
                        </Group>
                      </Table.Td>
                    )}
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        </Paper>
      )}
    </Stack>
  );
}

/** Addresses, one role for all of them, and an optional note for the email. */
function InviteForm({ onDone }: { onDone: () => void }) {
  const invite = useInviteToOrganization();
  const [emails, setEmails] = useState('');
  const [role, setRole] = useState<string>('TENANT_USER');
  const [message, setMessage] = useState('');
  const parsed = parseEmails(emails);
  const unique = countUnique(parsed);

  const send = () =>
    invite.mutate(
      { emails: parsed, role, message: message.trim() || undefined },
      {
        onSuccess: (result) => {
          const failed = result.filter((r) => r.sendError).length;
          const joined = result.filter((r) => r.acceptedAt).length;
          const sent = result.length - failed - joined;
          notifications.show({
            color: failed ? 'orange' : 'teal',
            title: failed ? 'Some invitations were not delivered' : 'Invitations sent',
            message: [
              `${sent} sent as ${roleLabel(role).toLowerCase()}`,
              failed ? `${failed} failed (resend them from the list)` : null,
              joined ? `${joined} already joined` : null,
            ]
              .filter(Boolean)
              .join(' · '),
          });
          onDone();
        },
      },
    );

  return (
    <Stack gap="md">
      <Textarea
        label="Email addresses"
        description="Separate them with commas or new lines. People who were already invited get their link again, with this role."
        placeholder={'ana@example.com\nmarko@example.com'}
        autosize
        minRows={2}
        maxRows={6}
        value={emails}
        onChange={(e) => setEmails(e.currentTarget.value)}
        data-autofocus
      />
      <Stack gap={6}>
        <Text size="sm" fw={500}>
          Role
        </Text>
        <SegmentedControl
          value={role}
          onChange={setRole}
          data={INVITABLE_ROLES.map((r) => ({ value: r, label: ROLES[r].label }))}
        />
        <Text size="xs" c="dimmed">
          {ROLES[role]?.description}
        </Text>
      </Stack>
      <Textarea
        label="Message"
        description="Optional; added to the email."
        autosize
        minRows={2}
        maxRows={5}
        maxLength={2000}
        value={message}
        onChange={(e) => setMessage(e.currentTarget.value)}
      />
      <Text size="xs" c="dimmed">
        Someone who accepts leaves the workspace they work in now and joins this one.
      </Text>
      {invite.error && <ErrorAlert error={invite.error} title="Could not send the invitations" />}
      <Group justify="space-between">
        <Text size="sm" c="dimmed">
          {unique} address{unique === 1 ? '' : 'es'}
        </Text>
        <Group gap="sm">
          <Button variant="default" onClick={onDone}>
            Cancel
          </Button>
          <Button
            variant="gradient"
            leftSection={<IconSend size={16} />}
            disabled={unique === 0}
            loading={invite.isPending}
            onClick={send}
          >
            Send {unique === 1 ? 'invitation' : 'invitations'}
          </Button>
        </Group>
      </Group>
    </Stack>
  );
}
