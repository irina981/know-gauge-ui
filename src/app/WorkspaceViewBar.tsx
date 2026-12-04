import { Button, Group, Tabs, Text, ThemeIcon } from '@mantine/core';
import {
  IconAdjustments,
  IconArrowLeft,
  IconBooks,
  IconChecklist,
  IconClipboardCheck,
  IconEye,
  IconUsers,
} from '@tabler/icons-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useViewedWorkspace, viewedFrom } from './viewedWorkspace';

/**
 * The pages of another user's workspace (ADR013), read-only: those its own users see in the sidebar. Users and
 * Workspace settings only for an organization, as for its tenant admins.
 */
const VIEWED_PAGES = [
  { path: '/library', label: 'Library', icon: IconBooks },
  { path: '/tests', label: 'Tests', icon: IconChecklist },
  { path: '/attempts', label: 'Attempts', icon: IconClipboardCheck },
  { path: '/users', label: 'Users', icon: IconUsers, organizationOnly: true },
  { path: '/settings', label: 'Workspace settings', icon: IconAdjustments, organizationOnly: true },
];

/** The pages of a viewed workspace of this type. */
function viewedPages(type: string | undefined) {
  return VIEWED_PAGES.filter((page) => !page.organizationOnly || type === 'ORGANIZATION');
}

/**
 * Above every page of another user's workspace (ADR013): whose it is, that it is read-only, the tabs of its pages,
 * and the way back. The sidebar stays the admin's own.
 */
export function WorkspaceViewBar({
  name,
  type,
  basePath,
}: {
  name: string;
  type?: string;
  basePath: string;
}) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const viewed = useViewedWorkspace();
  // Back to the list the workspace was opened from: Users or Workspaces.
  const backToUsers = viewed != null && viewedFrom(viewed.tenantId) === 'users';
  const pages = viewedPages(type);
  const current = pages.find(({ path }) => pathname.startsWith(`${basePath}${path}`))?.path ?? null;

  return (
    <div className="kg-workspace-view-bar">
      <Group justify="space-between" gap="sm" wrap="nowrap">
        <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }}>
          <ThemeIcon variant="light" color="violet" size={32} radius="md">
            <IconEye size={18} />
          </ThemeIcon>
          <Text size="sm" style={{ minWidth: 0 }}>
            Viewing <b>{name}</b>’s workspace as an admin.{' '}
            <Text span c="dimmed">
              Read-only.
            </Text>
          </Text>
        </Group>
        <Button
          component={Link}
          to={backToUsers ? '/admin/users' : '/admin/workspaces'}
          size="xs"
          variant="default"
          leftSection={<IconArrowLeft size={14} />}
          style={{ flexShrink: 0 }}
        >
          {backToUsers ? 'All users' : 'All workspaces'}
        </Button>
      </Group>
      <Tabs
        value={current}
        onChange={(path) => path && navigate(`${basePath}${path}`)}
        variant="pills"
        radius="md"
        mt="sm"
        classNames={{ list: 'kg-workspace-view-tabs' }}
      >
        <Tabs.List>
          {pages.map(({ path, label, icon: Icon }) => (
            <Tabs.Tab key={path} value={path} leftSection={<Icon size={16} stroke={1.7} />}>
              {label}
            </Tabs.Tab>
          ))}
        </Tabs.List>
      </Tabs>
    </div>
  );
}
