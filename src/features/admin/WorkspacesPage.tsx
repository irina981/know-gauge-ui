import {
  ActionIcon,
  Badge,
  Button,
  Checkbox,
  Group,
  Menu,
  Paper,
  Progress,
  Select,
  Table,
  Text,
  TextInput,
  Tooltip,
  VisuallyHidden,
} from '@mantine/core';
import { useDebouncedValue } from '@mantine/hooks';
import {
  IconAdjustmentsHorizontal,
  IconBuildingWarehouse,
  IconChevronRight,
  IconDots,
  IconMailPlus,
  IconPlus,
  IconSearch,
  IconTrash,
} from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { useState, type MouseEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMe } from '@/api/account';
import { useDeleteTenant, useTenantList } from '@/api/admin';
import type { TenantSummaryDto } from '@/api/types';
import { EmptyState, ErrorAlert, PageHeader, PageLoader } from '@/shared/components';
import { DeleteWorkspaceModal, DeletionWarning } from '@/shared/DeleteWorkspaceModal';
import { formatBytes, formatDateTime } from '@/shared/format';
import { useSort } from '@/shared/table/sorting';
import { ColumnHeader, ColumnPicker, TablePager } from '@/shared/table/TableControls';
import { useTableLayout, type TableColumn } from '@/shared/table/useTableLayout';
import { NewWorkspaceModal } from './NewWorkspaceModal';
import { WorkspaceInvitationsModal } from './WorkspaceInvitationsModal';
import { WorkspaceLimitsModal } from './WorkspaceLimitsModal';

/** Tenant types as the UI names them (a tenant is a "library" there, its owner's "workspace"). */
const TYPE_LABELS: Record<string, string> = {
  PERSONAL: 'Personal',
  ORGANIZATION: 'Organization',
  LIBRARY: 'Shared library',
};

/** The columns; the server sorts by each of them. */
type ColumnKey = 'name' | 'type' | 'owner' | 'topics' | 'documents' | 'storage' | 'usage' | 'createdAt';

const numberFormat = new Intl.NumberFormat();

/** The workspace name always shows. */
const COLUMNS: TableColumn<ColumnKey>[] = [
  { key: 'name', label: 'Workspace', width: 260, min: 140, hideable: false },
  { key: 'type', label: 'Type', width: 130, min: 80 },
  { key: 'owner', label: 'Owner', width: 220, min: 100, hiddenByDefault: true },
  { key: 'topics', label: 'Topics', width: 100, min: 70 },
  { key: 'documents', label: 'Documents', width: 120, min: 70 },
  { key: 'storage', label: 'Storage', width: 160, min: 120 },
  { key: 'usage', label: 'AI tokens this month', width: 190, min: 120 },
  { key: 'createdAt', label: 'Created', width: 170, min: 100 },
];

/** The row's checkbox and its last columns (the actions menu, the arrow) keep their widths. */
const SELECT_WIDTH = 44;
const MENU_WIDTH = 52;
const ARROW_WIDTH = 36;
const ACTIONS_WIDTH = SELECT_WIDTH + MENU_WIDTH + ARROW_WIDTH;

/**
 * Whether a row offers its invitations (ADR015): where some were sent, and where one can still be sent (an
 * organization, a personal workspace without an owner). Workspaces made at sign-up and libraries have none.
 */
function hasInvitations(tenant: TenantSummaryDto): boolean {
  if ((tenant.invitations ?? 0) > 0) return true;
  return tenant.type === 'ORGANIZATION' || (tenant.type === 'PERSONAL' && tenant.ownerUserId == null);
}

/**
 * Why a workspace cannot be deleted here, or null when it can: only personal workspaces can (ADR021), and the admin's
 * own goes with their account from Settings → Profile.
 */
function whyNotDeletable(tenant: TenantSummaryDto, ownTenantId: number | undefined): string | null {
  if (tenant.type === 'ORGANIZATION') return 'Organizations cannot be deleted yet';
  if (tenant.type === 'LIBRARY') return 'Shared libraries cannot be deleted';
  if (tenant.type !== 'PERSONAL') return 'Only personal workspaces can be deleted';
  if (tenant.tenantId === ownTenantId)
    return 'Your own workspace: delete it with your account in Settings → Profile';
  return null;
}

/** Stops a click in a cell (or in a menu opened from it) from opening the row's workspace. */
const keepInCell = (event: MouseEvent) => event.stopPropagation();

/**
 * An amount against its limit: red once the limit is reached (the work it limits is refused then), yellow from 80 %.
 * Without a limit just the amount.
 */
function LimitCell({
  used,
  limit,
  format,
  limitName,
  reachedHint,
}: {
  used: number;
  limit: number | null;
  format: (value: number) => string;
  limitName: string;
  reachedHint: string;
}) {
  if (limit == null) {
    return (
      <div>
        <Text size="sm">{format(used)}</Text>
        <Text size="xs" c="dimmed">
          no limit
        </Text>
      </div>
    );
  }
  const share = limit > 0 ? (used / limit) * 100 : 100;
  const reached = used >= limit;
  const color = reached ? 'red' : share >= 80 ? 'yellow' : undefined;
  // "<1 %" rather than "0 %" while something is used, so a small amount does not read as none.
  const percent = used > 0 && share < 1 ? '<1 %' : `${Math.round(share)} %`;
  // Any amount above zero shows at least a sliver of the bar.
  const bar = used > 0 ? Math.max(2, Math.min(100, share)) : 0;
  return (
    <Tooltip label={reached ? reachedHint : `${percent} of the ${limitName}`}>
      <div style={{ minWidth: 120 }}>
        <Group gap={6} wrap="nowrap">
          <Text size="sm" fw={reached ? 700 : undefined} c={reached ? 'red' : undefined}>
            {format(used)}
          </Text>
          {reached && (
            <Badge size="xs" color="red" variant="light">
              Limit
            </Badge>
          )}
        </Group>
        <Text size="xs" c="dimmed">
          of {format(limit)} · {percent}
        </Text>
        <Progress value={bar} color={color ?? 'teal'} size={4} mt={4} />
      </div>
    </Tooltip>
  );
}

/**
 * Admins only (ADR013): every workspace (tenant), filtered, sorted and paged on the server. Opening another user's
 * workspace shows their library, tests and attempts, read-only, on pages of their own. The admin's own and the
 * shared library open the normal Library.
 */
export function WorkspacesPage() {
  const navigate = useNavigate();
  const { data: me } = useMe();
  const [search, setSearch] = useState('');
  const [debouncedSearch] = useDebouncedValue(search.trim(), 300);
  const [type, setType] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  // A new filter, order or page size starts at the first page.
  const { sort, changeSort } = useSort<ColumnKey>({ key: 'name', ascending: true }, () => setPage(0));
  const [limitsOf, setLimitsOf] = useState<TenantSummaryDto | null>(null);
  const [invitationsOf, setInvitationsOf] = useState<TenantSummaryDto | null>(null);
  const [deleting, setDeleting] = useState<TenantSummaryDto | null>(null);
  // The selected rows' tenant ids; they stay selected across pages until the filter changes.
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const deleteTenant = useDeleteTenant();
  const [creating, setCreating] = useState(false);
  const layout = useTableLayout({
    storageKey: 'kg.admin.workspaces',
    columns: COLUMNS,
    actionsWidth: ACTIONS_WIDTH,
  });
  const { shown, truncate } = layout;

  const { data, isLoading, isFetching, error } = useTenantList({
    search: debouncedSearch,
    type: type ?? undefined,
    page,
    size: layout.pageSize,
    sort: `${sort.key},${sort.ascending ? 'asc' : 'desc'}`,
  });

  const changeSearch = (value: string) => {
    setSearch(value);
    setPage(0);
    setSelected(new Set());
  };
  const changeType = (value: string | null) => {
    setType(value);
    setPage(0);
    setSelected(new Set());
  };

  // The own and the shared library open the normal Library; any other workspace its own read-only pages.
  const open = (tenant: TenantSummaryDto) =>
    navigate(
      tenant.type === 'LIBRARY' || tenant.tenantId === me?.tenantId
        ? '/library'
        : `/admin/workspaces/${tenant.tenantId}/library`,
    );

  const tenants = data?.content ?? [];
  const total = data?.page.totalElements ?? 0;
  const filtered = !!debouncedSearch || !!type;

  const pageIds = tenants.map((tenant) => tenant.tenantId!);
  const selectedOnPage = pageIds.filter((id) => selected.has(id)).length;
  const toggle = (id: number) =>
    setSelected((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const togglePage = () =>
    setSelected((current) => {
      const next = new Set(current);
      if (selectedOnPage === pageIds.length) pageIds.forEach((id) => next.delete(id));
      else pageIds.forEach((id) => next.add(id));
      return next;
    });

  const closeDelete = () => {
    setDeleting(null);
    deleteTenant.reset();
  };
  const confirmDelete = (tenant: TenantSummaryDto) =>
    deleteTenant.mutate(tenant.tenantId!, {
      onSuccess: () => {
        notifications.show({ color: 'teal', message: `Deleted the workspace ${tenant.name}` });
        setSelected((current) => {
          const next = new Set(current);
          next.delete(tenant.tenantId!);
          return next;
        });
        // The last row of a later page: show the page before, which still has rows.
        if (tenants.length === 1 && page > 0) setPage(page - 1);
        closeDelete();
      },
    });

  return (
    <div>
      <PageHeader
        eyebrow="Administration"
        title="Workspaces"
        description="Every workspace: users' personal ones, organizations and the shared libraries. Open one to look through its library, tests and attempts, read-only, or create a new one and invite people to it."
        icon={IconBuildingWarehouse}
        actions={
          <Button variant="gradient" leftSection={<IconPlus size={16} />} onClick={() => setCreating(true)}>
            New workspace
          </Button>
        }
      />

      <Group gap="sm" mb="md" align="flex-end">
        <TextInput
          label="Search"
          placeholder="Name or owner's email"
          leftSection={<IconSearch size={16} />}
          value={search}
          onChange={(event) => changeSearch(event.currentTarget.value)}
          style={{ flex: '1 1 260px', maxWidth: 420 }}
        />
        <Select
          label="Type"
          placeholder="All types"
          clearable
          data={Object.entries(TYPE_LABELS).map(([value, label]) => ({ value, label }))}
          value={type}
          onChange={changeType}
          w={200}
        />
        <ColumnPicker layout={layout} />
      </Group>

      {selected.size > 0 && (
        <Group gap="sm" mb="xs">
          <Text size="sm" fw={500}>
            {selected.size} selected
          </Text>
          <Button variant="subtle" size="compact-sm" onClick={() => setSelected(new Set())}>
            Clear selection
          </Button>
        </Group>
      )}

      {isLoading && <PageLoader />}
      {error && <ErrorAlert error={error} title="Could not load the workspaces" />}
      {data && tenants.length === 0 && (
        <EmptyState title={filtered ? 'No matching workspaces' : 'No workspaces yet'}>
          {filtered
            ? 'Try another search or type.'
            : 'Create one with New workspace, or wait for someone to sign in.'}
        </EmptyState>
      )}
      {data && tenants.length > 0 && (
        <Paper p="sm" style={{ opacity: isFetching ? 0.7 : 1, transition: 'opacity 120ms ease' }}>
          <Table.ScrollContainer minWidth={layout.scrollMinWidth}>
            <Table verticalSpacing="sm" highlightOnHover {...layout.tableProps}>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th style={{ width: SELECT_WIDTH }}>
                    <Checkbox
                      aria-label="Select the workspaces on this page"
                      checked={selectedOnPage > 0 && selectedOnPage === pageIds.length}
                      indeterminate={selectedOnPage > 0 && selectedOnPage < pageIds.length}
                      onChange={togglePage}
                    />
                  </Table.Th>
                  {layout.visibleColumns.map((c) => (
                    <ColumnHeader key={c.key} column={c} layout={layout} sort={sort} onSort={changeSort} />
                  ))}
                  {/* With the checkbox column, their widths add up to ACTIONS_WIDTH once columns are resized. */}
                  <Table.Th style={{ width: MENU_WIDTH }}>
                    <VisuallyHidden>Actions</VisuallyHidden>
                  </Table.Th>
                  <Table.Th style={{ width: ARROW_WIDTH }} />
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {tenants.map((tenant) => {
                  const notDeletable = whyNotDeletable(tenant, me?.tenantId);
                  return (
                    <Table.Tr
                      key={tenant.tenantId}
                      className="kg-doc-row"
                      onClick={() => open(tenant)}
                      bg={selected.has(tenant.tenantId!) ? 'var(--mantine-primary-color-light)' : undefined}
                    >
                      <Table.Td onClick={keepInCell}>
                        <Checkbox
                          aria-label={`Select ${tenant.name}`}
                          checked={selected.has(tenant.tenantId!)}
                          onChange={() => toggle(tenant.tenantId!)}
                        />
                      </Table.Td>
                      <Table.Td>
                        <Group gap="xs" wrap="nowrap">
                          <Text size="sm" fw={500} truncate={truncate} title={tenant.name}>
                            {tenant.name}
                          </Text>
                          {tenant.tenantId === me?.tenantId && (
                            <Badge variant="light" size="sm" style={truncate ? { flexShrink: 0 } : undefined}>
                              You
                            </Badge>
                          )}
                          {tenant.ownLimits && (
                            <Tooltip label="This workspace has limits of its own, which win over the System settings">
                              <Badge
                                variant="light"
                                color="violet"
                                size="sm"
                                style={truncate ? { flexShrink: 0 } : undefined}
                              >
                                Own limits
                              </Badge>
                            </Tooltip>
                          )}
                        </Group>
                      </Table.Td>
                      {shown('type') && (
                        <Table.Td>
                          <Badge
                            variant="light"
                            color={
                              tenant.type === 'LIBRARY'
                                ? 'gray'
                                : tenant.type === 'ORGANIZATION'
                                  ? 'violet'
                                  : 'brand'
                            }
                            size="sm"
                          >
                            {TYPE_LABELS[tenant.type ?? ''] ?? tenant.type}
                          </Badge>
                        </Table.Td>
                      )}
                      {shown('owner') && (
                        <Table.Td>
                          {tenant.ownerName || tenant.ownerEmail ? (
                            <>
                              <Text
                                size="sm"
                                truncate={truncate}
                                title={tenant.ownerName ?? tenant.ownerEmail}
                              >
                                {tenant.ownerName ?? tenant.ownerEmail}
                              </Text>
                              {tenant.ownerName && tenant.ownerEmail && (
                                <Text size="xs" c="dimmed" truncate={truncate} title={tenant.ownerEmail}>
                                  {tenant.ownerEmail}
                                </Text>
                              )}
                            </>
                          ) : (
                            <Text size="sm" c="dimmed">
                              —
                            </Text>
                          )}
                        </Table.Td>
                      )}
                      {shown('topics') && <Table.Td>{tenant.topics}</Table.Td>}
                      {shown('documents') && <Table.Td>{tenant.documents}</Table.Td>}
                      {shown('storage') && (
                        <Table.Td>
                          <LimitCell
                            used={tenant.storageBytes ?? 0}
                            limit={tenant.storageLimitBytes ?? null}
                            format={formatBytes}
                            limitName="storage limit"
                            reachedHint="Storage limit reached: new uploads are refused until documents are deleted"
                          />
                        </Table.Td>
                      )}
                      {shown('usage') && (
                        <Table.Td>
                          <LimitCell
                            used={tenant.tokensThisMonth ?? 0}
                            limit={tenant.tokenLimit ?? null}
                            format={numberFormat.format}
                            limitName="monthly limit"
                            reachedHint="Monthly limit reached: new tests and regenerations are refused until next month"
                          />
                        </Table.Td>
                      )}
                      {shown('createdAt') && (
                        <Table.Td style={{ whiteSpace: 'nowrap' }}>
                          <Text size="sm">{formatDateTime(tenant.createdAt)}</Text>
                        </Table.Td>
                      )}
                      {/* Portalled menus still bubble their clicks through this cell, which keeps them from the row. */}
                      <Table.Td onClick={keepInCell}>
                        <Menu position="bottom-end" withinPortal>
                          <Menu.Target>
                            <ActionIcon
                              variant="subtle"
                              color="gray"
                              aria-label={`Actions for ${tenant.name}`}
                            >
                              <IconDots size={18} />
                            </ActionIcon>
                          </Menu.Target>
                          <Menu.Dropdown>
                            <Menu.Item
                              leftSection={<IconAdjustmentsHorizontal size={16} />}
                              onClick={() => setLimitsOf(tenant)}
                            >
                              Settings
                            </Menu.Item>
                            {hasInvitations(tenant) && (
                              <Menu.Item
                                leftSection={<IconMailPlus size={16} />}
                                onClick={() => setInvitationsOf(tenant)}
                              >
                                Invitations
                              </Menu.Item>
                            )}
                            <Menu.Divider />
                            {notDeletable ? (
                              // data-disabled instead of disabled, so the tooltip still gets hover events.
                              <Tooltip label={notDeletable} position="left" withinPortal>
                                <Menu.Item
                                  data-disabled
                                  closeMenuOnClick={false}
                                  leftSection={<IconTrash size={16} />}
                                  onClick={(event) => event.preventDefault()}
                                >
                                  Delete workspace
                                </Menu.Item>
                              </Tooltip>
                            ) : (
                              <Menu.Item
                                color="red"
                                leftSection={<IconTrash size={16} />}
                                onClick={() => setDeleting(tenant)}
                              >
                                Delete workspace
                              </Menu.Item>
                            )}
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
            summary={`${total} ${total === 1 ? 'workspace' : 'workspaces'}`}
          />
        </Paper>
      )}
      <WorkspaceLimitsModal tenant={limitsOf} onClose={() => setLimitsOf(null)} />
      <WorkspaceInvitationsModal tenant={invitationsOf} onClose={() => setInvitationsOf(null)} />
      <NewWorkspaceModal opened={creating} onClose={() => setCreating(false)} />
      <DeleteWorkspaceModal
        // A new one for each workspace, so nothing typed for one carries over to the next.
        key={deleting?.tenantId}
        opened={deleting != null}
        onClose={closeDelete}
        title="Delete this workspace?"
        workspaceName={deleting?.name ?? ''}
        confirmLabel="Delete workspace"
        onConfirm={() => deleting && confirmDelete(deleting)}
        pending={deleteTenant.isPending}
        error={deleteTenant.error}
      >
        <DeletionWarning>
          The personal workspace “{deleting?.name}” is deleted with all its topics, documents, tests and
          attempts
          {deleting?.ownerEmail ? (
            <>, and so is the account of {deleting.ownerEmail} with its sign-in</>
          ) : null}
          . Links to its shared tests and results stop working.
        </DeletionWarning>
      </DeleteWorkspaceModal>
    </div>
  );
}
