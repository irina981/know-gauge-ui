import {
  ActionIcon,
  Badge,
  Group,
  Menu,
  Paper,
  Select,
  Table,
  Text,
  TextInput,
  Tooltip,
  VisuallyHidden,
} from '@mantine/core';
import { useDebouncedValue } from '@mantine/hooks';
import { modals } from '@mantine/modals';
import { notifications } from '@mantine/notifications';
import {
  IconBuildingWarehouse,
  IconChevronRight,
  IconDots,
  IconPlayerPause,
  IconPlayerPlay,
  IconSearch,
  IconShieldCheck,
  IconShieldOff,
  IconUsers,
} from '@tabler/icons-react';
import { useState, type MouseEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMe } from '@/api/account';
import { OPEN_OWN_WORKSPACE, rememberViewedFrom } from '@/app/viewedWorkspace';
import { useSetUserActive, useSetUserAdmin, useTenantList, useUserList } from '@/api/admin';
import type { UserSummaryDto } from '@/api/types';
import { EmptyState, ErrorAlert, PageHeader, PageLoader } from '@/shared/components';
import { confirmDelete } from '@/shared/confirm';
import { formatDateTime } from '@/shared/format';
import { RoleBadges } from '@/shared/RoleBadges';
import { ROLES } from '@/shared/roles';
import { isDeactivated, USER_STATUSES } from '@/shared/userStatus';
import { UserStatusBadge } from '@/shared/UserStatusBadge';
import { useSort } from '@/shared/table/sorting';
import { ColumnHeader, ColumnPicker, TablePager } from '@/shared/table/TableControls';
import { useTableLayout, type TableColumn } from '@/shared/table/useTableLayout';

/** Workspace types as the UI names them, as on the Workspaces page. */
const TYPE_LABELS: Record<string, string> = {
  PERSONAL: 'Personal',
  ORGANIZATION: 'Organization',
  LIBRARY: 'Shared library',
};

/** The columns; the server sorts by each of them but the roles and the status. */
type ColumnKey =
  'name' | 'email' | 'tenant' | 'roles' | 'status' | 'createdAt' | 'lastSeenAt' | 'tests' | 'usage';

const SORTABLE: ReadonlySet<ColumnKey> = new Set([
  'name',
  'email',
  'tenant',
  'createdAt',
  'lastSeenAt',
  'tests',
  'usage',
]);

const numberFormat = new Intl.NumberFormat();

/** The user's name always shows; their email shows under it unless the Email column is shown. */
const COLUMNS: TableColumn<ColumnKey>[] = [
  { key: 'name', label: 'User', width: 260, min: 140, hideable: false },
  { key: 'email', label: 'Email', width: 240, min: 120, hiddenByDefault: true },
  { key: 'tenant', label: 'Workspace', width: 240, min: 120 },
  { key: 'roles', label: 'Roles', width: 220, min: 100 },
  { key: 'status', label: 'Status', width: 130, min: 90 },
  { key: 'createdAt', label: 'Joined', width: 170, min: 100 },
  { key: 'lastSeenAt', label: 'Last seen', width: 170, min: 100 },
  { key: 'tests', label: 'Tests this month', width: 150, min: 90 },
  { key: 'usage', label: 'AI tokens this month', width: 190, min: 120 },
];

/** The last columns, with the row's actions menu and the arrow, keep their widths. */
const MENU_WIDTH = 52;
const ARROW_WIDTH = 36;
const ACTIONS_WIDTH = MENU_WIDTH + ARROW_WIDTH;

/** The admin filter: everyone, only application admins, or everyone else. */
const ADMIN_FILTER = [
  { value: 'true', label: 'Application admins' },
  { value: 'false', label: 'Not application admins' },
];

/**
 * Why an application admin cannot deactivate this user (KG-73), as the API would refuse it; undefined when they can.
 * An organization's users are deactivated by its own tenant admins.
 */
function deactivationBlockedReason(user: UserSummaryDto, myId?: number) {
  if (user.userId === myId) return 'You cannot deactivate yourself.';
  if (user.roles?.includes('ADMIN')) return 'An application admin cannot be deactivated.';
  if (user.tenantType !== 'PERSONAL') {
    return 'Only users of a personal workspace are deactivated here; an organization’s admins deactivate its users.';
  }
  return undefined;
}

/**
 * Why this user's application admin role cannot be changed (KG-72), as the API would refuse it; undefined when it can.
 */
function adminChangeBlockedReason(user: UserSummaryDto, myId?: number) {
  if (user.roles?.includes('ADMIN')) {
    if (user.defaultAdmin) return 'This is the default application admin, who always keeps the admin role.';
    return user.userId === myId ? 'You cannot revoke your own admin role.' : undefined;
  }
  if (user.tenantType !== 'PERSONAL') {
    return 'Only the user of a personal workspace can become an application admin.';
  }
  if (isDeactivated(user)) return 'This user is deactivated. Reactivate them first.';
  return undefined;
}

/** Stops a click in the actions cell (or in the menu opened from it) from opening the row's workspace. */
const keepInCell = (event: MouseEvent) => event.stopPropagation();

/**
 * Admins only (KG-76): the users of every workspace, filtered, sorted and paged on the server. A row opens the user's
 * workspace, read-only, as on the Workspaces page.
 */
export function UsersPage() {
  const navigate = useNavigate();
  const { data: me } = useMe();
  const [search, setSearch] = useState('');
  const [debouncedSearch] = useDebouncedValue(search.trim(), 300);
  const [tenantId, setTenantId] = useState<string | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [admin, setAdmin] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const setActive = useSetUserActive();
  const setUserAdmin = useSetUserAdmin();
  const [page, setPage] = useState(0);
  // A new filter, order or page size starts at the first page.
  const { sort, changeSort } = useSort<ColumnKey>({ key: 'name', ascending: true }, () => setPage(0));
  const layout = useTableLayout({
    storageKey: 'kg.admin.users',
    columns: COLUMNS,
    actionsWidth: ACTIONS_WIDTH,
  });
  const { shown, truncate } = layout;

  // The workspaces to filter by, by name; libraries have no users.
  const { data: workspaces } = useTenantList({ size: 200, sort: 'name,asc' });
  const workspaceOptions = (workspaces?.content ?? [])
    .filter((t) => t.type !== 'LIBRARY')
    .map((t) => ({ value: String(t.tenantId), label: t.name ?? `Workspace ${t.tenantId}` }));

  const { data, isLoading, isFetching, error } = useUserList({
    search: debouncedSearch,
    tenantId: tenantId ? Number(tenantId) : undefined,
    role: role ?? undefined,
    admin: admin == null ? undefined : admin === 'true',
    status: status ?? undefined,
    page,
    size: layout.pageSize,
    sort: `${sort.key},${sort.ascending ? 'asc' : 'desc'}`,
  });

  const filter =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value);
      setPage(0);
    };

  // The admin's own workspace opens the normal Library; any other its own read-only pages.
  const openWorkspace = (user: UserSummaryDto) => {
    if (user.tenantId === me?.tenantId) {
      navigate('/library', { state: OPEN_OWN_WORKSPACE });
      return;
    }
    rememberViewedFrom(user.tenantId!, 'users');
    navigate(`/admin/workspaces/${user.tenantId}/library`);
  };

  const users = data?.content ?? [];
  const total = data?.page.totalElements ?? 0;
  const filtered = !!debouncedSearch || !!tenantId || !!role || admin != null || status != null;

  const changeActive = (user: UserSummaryDto, active: boolean) => {
    const name = user.displayName || user.email || `User ${user.userId}`;
    setActive.mutate(
      { userId: user.userId!, active },
      {
        onSuccess: () =>
          notifications.show({
            color: 'teal',
            message: active ? `${name} was reactivated and can sign in again` : `${name} was deactivated`,
          }),
      },
    );
  };
  const confirmDeactivation = (user: UserSummaryDto) => {
    const name = user.displayName || user.email || `User ${user.userId}`;
    confirmDelete({
      title: `Deactivate ${name}?`,
      message: `${name} can no longer sign in or use their workspace until you reactivate them. Their account and everything they created stay.`,
      confirmLabel: 'Deactivate',
      onConfirm: () => changeActive(user, false),
    });
  };

  const changeAdmin = (user: UserSummaryDto, makeAdmin: boolean) => {
    const name = user.displayName || user.email || `User ${user.userId}`;
    setUserAdmin.mutate(
      { userId: user.userId!, admin: makeAdmin },
      {
        onSuccess: () =>
          notifications.show({
            color: 'teal',
            message: makeAdmin
              ? `${name} is now an application admin`
              : `${name} is no longer an application admin`,
          }),
      },
    );
  };
  const confirmGrantAdmin = (user: UserSummaryDto) => {
    const name = user.displayName || user.email || `User ${user.userId}`;
    modals.openConfirmModal({
      title: `Make ${name} an application admin?`,
      children: (
        <Text size="sm">
          {name} will be able to see every workspace, manage users, workspaces and system settings, and make
          others admins. Their own workspace will have no limits.
        </Text>
      ),
      labels: { confirm: 'Make admin', cancel: 'Cancel' },
      onConfirm: () => changeAdmin(user, true),
    });
  };
  const confirmRevokeAdmin = (user: UserSummaryDto) => {
    const name = user.displayName || user.email || `User ${user.userId}`;
    confirmDelete({
      title: `Revoke the admin role of ${name}?`,
      message: `${name} can no longer administer KnowGauge. They keep their workspace, with the limits it has now, and everything in it.`,
      confirmLabel: 'Revoke',
      onConfirm: () => changeAdmin(user, false),
    });
  };

  return (
    <div>
      <PageHeader
        eyebrow="Administration"
        title="Users"
        description="Everyone who uses KnowGauge, in every workspace, with their roles and what they did this month. Open a user's workspace to look through it, read-only."
        icon={IconUsers}
      />

      <Group gap="sm" mb="md" align="flex-end">
        <TextInput
          label="Search"
          placeholder="Name or email"
          leftSection={<IconSearch size={16} />}
          value={search}
          onChange={(event) => filter(setSearch)(event.currentTarget.value)}
          style={{ flex: '1 1 240px', maxWidth: 360 }}
        />
        <Select
          label="Workspace"
          placeholder="All workspaces"
          clearable
          searchable
          data={workspaceOptions}
          value={tenantId}
          onChange={filter(setTenantId)}
          w={220}
        />
        <Select
          label="Role"
          placeholder="All roles"
          clearable
          data={Object.entries(ROLES).map(([value, { label }]) => ({ value, label }))}
          value={role}
          onChange={filter(setRole)}
          w={190}
        />
        <Select
          label="Application admin"
          placeholder="Everyone"
          clearable
          data={ADMIN_FILTER}
          value={admin}
          onChange={filter(setAdmin)}
          w={200}
        />
        <Select
          label="Status"
          placeholder="Everyone"
          clearable
          data={USER_STATUSES}
          value={status}
          onChange={filter(setStatus)}
          w={160}
        />
        <ColumnPicker layout={layout} />
      </Group>

      {isLoading && <PageLoader />}
      {error && <ErrorAlert error={error} title="Could not load the users" />}
      {data && users.length === 0 && (
        <EmptyState title={filtered ? 'No matching users' : 'No users yet'}>
          {filtered ? 'Try another search or filter.' : 'Users appear here once they sign in.'}
        </EmptyState>
      )}
      {data && users.length > 0 && (
        <Paper p="sm" style={{ opacity: isFetching ? 0.7 : 1, transition: 'opacity 120ms ease' }}>
          <Table.ScrollContainer minWidth={layout.scrollMinWidth}>
            <Table verticalSpacing="sm" highlightOnHover {...layout.tableProps}>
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
                  {/* Their widths add up to ACTIONS_WIDTH once columns are resized. */}
                  <Table.Th style={{ width: MENU_WIDTH }}>
                    <VisuallyHidden>Actions</VisuallyHidden>
                  </Table.Th>
                  <Table.Th style={{ width: ARROW_WIDTH }} />
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {users.map((user) => {
                  const name = user.displayName || user.email || `User ${user.userId}`;
                  const blocked = deactivationBlockedReason(user, me?.userId);
                  const isAdmin = !!user.roles?.includes('ADMIN');
                  const adminBlocked = adminChangeBlockedReason(user, me?.userId);
                  return (
                    <Table.Tr
                      key={user.userId}
                      className="kg-doc-row"
                      onClick={() => openWorkspace(user)}
                      style={isDeactivated(user) ? { opacity: 0.6 } : undefined}
                    >
                      <Table.Td>
                        <Group gap="xs" wrap="nowrap">
                          <Text size="sm" fw={500} truncate={truncate} title={name}>
                            {name}
                          </Text>
                          {user.userId === me?.userId && (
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
                      {shown('tenant') && (
                        <Table.Td>
                          {/* A personal workspace is named after its user, so its name would only repeat theirs. */}
                          {user.tenantType === 'PERSONAL' ? (
                            <Text size="sm">{TYPE_LABELS.PERSONAL}</Text>
                          ) : (
                            <>
                              <Text size="sm" truncate={truncate} title={user.tenantName}>
                                {user.tenantName}
                              </Text>
                              <Text size="xs" c="dimmed">
                                {TYPE_LABELS[user.tenantType ?? ''] ?? user.tenantType}
                              </Text>
                            </>
                          )}
                        </Table.Td>
                      )}
                      {shown('roles') && (
                        <Table.Td>
                          <RoleBadges roles={user.roles} />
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
                      {shown('tests') && <Table.Td>{numberFormat.format(user.testsThisMonth ?? 0)}</Table.Td>}
                      {shown('usage') && (
                        <Table.Td>{numberFormat.format(user.tokensThisMonth ?? 0)}</Table.Td>
                      )}
                      {/* Portalled menus still bubble their clicks through this cell, which keeps them from the row. */}
                      <Table.Td onClick={keepInCell}>
                        <Menu position="bottom-end" withinPortal>
                          <Menu.Target>
                            <ActionIcon
                              variant="subtle"
                              color="gray"
                              aria-label={`Actions for ${name}`}
                              loading={
                                (setActive.isPending && setActive.variables?.userId === user.userId) ||
                                (setUserAdmin.isPending && setUserAdmin.variables?.userId === user.userId)
                              }
                            >
                              <IconDots size={18} />
                            </ActionIcon>
                          </Menu.Target>
                          <Menu.Dropdown>
                            <Menu.Item
                              leftSection={<IconBuildingWarehouse size={16} />}
                              onClick={() => openWorkspace(user)}
                            >
                              Open their workspace
                            </Menu.Item>
                            {/* A disabled item gets no hover events, so the tooltips sit on wrappers. */}
                            <Tooltip
                              label={adminBlocked}
                              disabled={!adminBlocked}
                              position="left"
                              multiline
                              w={260}
                            >
                              <div>
                                {isAdmin ? (
                                  <Menu.Item
                                    leftSection={<IconShieldOff size={16} />}
                                    disabled={!!adminBlocked}
                                    onClick={() => confirmRevokeAdmin(user)}
                                  >
                                    Revoke application admin
                                  </Menu.Item>
                                ) : (
                                  <Menu.Item
                                    leftSection={<IconShieldCheck size={16} />}
                                    disabled={!!adminBlocked}
                                    onClick={() => confirmGrantAdmin(user)}
                                  >
                                    Make application admin
                                  </Menu.Item>
                                )}
                              </div>
                            </Tooltip>
                            <Tooltip label={blocked} disabled={!blocked} position="left" multiline w={260}>
                              <div>
                                {isDeactivated(user) ? (
                                  <Menu.Item
                                    leftSection={<IconPlayerPlay size={16} />}
                                    disabled={!!blocked}
                                    onClick={() => changeActive(user, true)}
                                  >
                                    Reactivate
                                  </Menu.Item>
                                ) : (
                                  <Menu.Item
                                    leftSection={<IconPlayerPause size={16} />}
                                    disabled={!!blocked}
                                    onClick={() => confirmDeactivation(user)}
                                  >
                                    Deactivate
                                  </Menu.Item>
                                )}
                              </div>
                            </Tooltip>
                          </Menu.Dropdown>
                        </Menu>
                      </Table.Td>
                      <Table.Td>
                        <IconChevronRight size={16} color="var(--mantine-color-dimmed)" />
                      </Table.Td>
                    </Table.Tr>
                  );
                })}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
          <TablePager
            layout={layout}
            page={page}
            pageCount={data.page.totalPages ?? 1}
            onPage={setPage}
            onPageSize={() => setPage(0)}
            summary={`${total} ${total === 1 ? 'user' : 'users'}`}
          />
        </Paper>
      )}
    </div>
  );
}
