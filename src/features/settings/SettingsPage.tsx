import {
  Avatar,
  Box,
  Button,
  Group,
  Paper,
  Progress,
  SimpleGrid,
  Stack,
  Tabs,
  Text,
  ThemeIcon,
  Title,
  UnstyledButton,
} from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import {
  IconChartBar,
  IconClipboardCheck,
  IconDeviceDesktop,
  IconDevices,
  IconExternalLink,
  IconFileText,
  IconFolders,
  IconKey,
  IconLogout,
  IconMoon,
  IconPalette,
  IconSettings,
  IconShieldLock,
  IconSparkles,
  IconSun,
  IconTrash,
  IconUser,
  IconUserCircle,
  type Icon as TablerIcon,
} from '@tabler/icons-react';
import { useState, type ReactNode } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { useDeleteOwnWorkspace, useLeaveWorkspace, useMe, useUsage } from '@/api/account';
import type { ThemePreference } from '@/api/types';
import { endDeletedSession, useSession } from '@/app/auth';
import { config } from '@/app/config';
import { ErrorAlert, PageHeader, PageLoader } from '@/shared/components';
import { DeleteWorkspaceModal, DeletionWarning } from '@/shared/DeleteWorkspaceModal';
import { formatBytes, formatUsd } from '@/shared/format';
import { RoleBadges } from '@/shared/RoleBadges';
import { useThemePreference } from '@/shared/themePreference';

type SettingsTab = 'profile' | 'appearance' | 'usage' | 'security';

/** Keycloak's own account pages (account console v3), for what the identity provider owns. */
function keycloakAccountUrl(page = '') {
  return `${config.oidcAuthority}/account/${page}`;
}

/** Settings of the signed-in user, one side tab per category (`/settings/:tab`). */
export function SettingsPage() {
  const session = useSession();
  const navigate = useNavigate();
  const { tab } = useParams();
  // Side tabs from the "sm" breakpoint; a row of tabs above the content on phones.
  const wide = useMediaQuery('(min-width: 48em)', true);

  // Security is Keycloak's: without sign-in there is nothing to manage.
  const tabs: { value: SettingsTab; label: string; icon: TablerIcon }[] = [
    { value: 'profile', label: 'Profile', icon: IconUserCircle },
    { value: 'appearance', label: 'Appearance', icon: IconPalette },
    { value: 'usage', label: 'Usage', icon: IconChartBar },
    ...(session.enabled ? [{ value: 'security' as const, label: 'Security', icon: IconShieldLock }] : []),
  ];
  const active = tabs.find((t) => t.value === tab)?.value;
  if (!active) return <Navigate to="/settings/profile" replace />;

  return (
    <Box maw={1100}>
      <PageHeader
        eyebrow="Account"
        title="Settings"
        description="Your profile, how the app looks, and what your workspace uses."
        icon={IconSettings}
      />
      <Tabs
        value={active}
        onChange={(value) => value && navigate(`/settings/${value}`)}
        orientation={wide ? 'vertical' : 'horizontal'}
        variant="pills"
        radius="md"
        keepMounted={false}
        className="kg-settings-tabs"
      >
        <Tabs.List>
          {tabs.map(({ value, label, icon: Icon }) => (
            <Tabs.Tab key={value} value={value} leftSection={<Icon size={18} stroke={1.7} />}>
              {label}
            </Tabs.Tab>
          ))}
        </Tabs.List>
        <Tabs.Panel value="profile">
          <ProfileTab />
        </Tabs.Panel>
        <Tabs.Panel value="appearance">
          <AppearanceTab />
        </Tabs.Panel>
        <Tabs.Panel value="usage">
          <UsageTab />
        </Tabs.Panel>
        {session.enabled && (
          <Tabs.Panel value="security">
            <SecurityTab />
          </Tabs.Panel>
        )}
      </Tabs>
    </Box>
  );
}

/** A titled block of one settings tab. */
function Section({
  title,
  description,
  children,
  danger,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  danger?: boolean;
}) {
  return (
    <Paper p="lg" className={danger ? 'kg-settings-danger' : undefined}>
      <Title order={3} fz="lg" mb={description ? 4 : 'md'}>
        {title}
      </Title>
      {description && (
        <Text size="sm" c="dimmed" mb="md">
          {description}
        </Text>
      )}
      {children}
    </Paper>
  );
}

/** One label/value line of a definition list. */
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Group gap="md" wrap="nowrap" align="baseline">
      <Text size="sm" c="dimmed" w={130} style={{ flexShrink: 0 }}>
        {label}
      </Text>
      <Text component="div" size="sm" fw={500} style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
        {children}
      </Text>
    </Group>
  );
}

function formatDate(value?: string | null) {
  return value ? new Date(value).toLocaleDateString(undefined, { dateStyle: 'long' }) : '—';
}

function ProfileTab() {
  const session = useSession();
  const { data: me, isLoading, error } = useMe();
  if (isLoading) return <PageLoader />;
  if (error) return <ErrorAlert error={error} title="Could not load your profile" />;

  const name = me?.displayName ?? session.name;
  const email = me?.email ?? session.email;

  return (
    <Stack gap="lg">
      <Section title="Profile">
        <Group gap="lg" align="center" mb="lg" wrap="nowrap">
          <Avatar size={64} radius="xl" color="needle" variant="filled" name={name ?? email ?? 'You'} />
          <Box style={{ minWidth: 0 }}>
            <Group gap="xs">
              <Text fw={700} fz="xl" truncate="end">
                {name ?? (session.enabled ? email : 'Local user')}
              </Text>
            </Group>
            {email && name && (
              <Text c="dimmed" size="sm" truncate="end">
                {email}
              </Text>
            )}
          </Box>
        </Group>
        <Stack gap="xs">
          <Field label="Library">{me?.tenantName ?? '—'}</Field>
          {/* What the user may do (ADR012, ADR016); hovering a role explains it. */}
          <Field label="Roles">{me?.roles?.length ? <RoleBadges roles={me.roles} /> : '—'}</Field>
          {session.enabled && <Field label="Member since">{formatDate(me?.createdAt)}</Field>}
          <Field label="Plan">Free beta</Field>
        </Stack>
        {session.enabled ? (
          <Group mt="lg">
            <Button
              variant="default"
              component="a"
              href={keycloakAccountUrl('personal-info')}
              target="_blank"
              rel="noreferrer"
              leftSection={<IconUser size={16} />}
              rightSection={<IconExternalLink size={14} />}
            >
              Edit name and email
            </Button>
          </Group>
        ) : (
          <Text size="sm" c="dimmed" mt="lg">
            Sign-in is off on this server: everyone works as the same local user.
          </Text>
        )}
      </Section>

      {/* Only a personal workspace goes with its account (ADR021); an organization's members keep theirs. An
          application admin's account is never deleted (KG-70). */}
      {session.enabled && me?.tenantType === 'PERSONAL' && !me.roles?.includes('ADMIN') && (
        <DeleteAccountSection workspaceName={me.tenantName} />
      )}
      {/* A member of an organization workspace leaves it with their account; what they made stays (KG-77). */}
      {session.enabled && me?.tenantType === 'ORGANIZATION' && !me.roles?.includes('ADMIN') && (
        <LeaveWorkspaceSection workspaceName={me.tenantName} />
      )}
    </Stack>
  );
}

/** Deletes the user's personal workspace and account (ADR021), then ends the session and opens the home page. */
function DeleteAccountSection({ workspaceName }: { workspaceName?: string }) {
  const [opened, setOpened] = useState(false);
  const remove = useDeleteOwnWorkspace();
  const name = workspaceName ?? 'your workspace';

  return (
    <Section
      title="Delete account"
      description="Deletes your workspace for good: topics, documents, tests, attempts and the sign-in itself."
      danger
    >
      <Group justify="space-between" gap="md">
        <Text size="sm" style={{ flex: '1 1 320px' }}>
          Everything in “{name}” is deleted, and you can no longer sign in with this account. Links to shared
          tests and results stop working.
        </Text>
        <Button
          color="red"
          variant="light"
          leftSection={<IconTrash size={16} />}
          onClick={() => setOpened(true)}
        >
          Delete account
        </Button>
      </Group>
      <DeleteWorkspaceModal
        opened={opened}
        onClose={() => {
          setOpened(false);
          remove.reset();
        }}
        title="Delete your account?"
        workspaceName={name}
        confirmLabel="Delete account"
        onConfirm={() => remove.mutate(undefined, { onSuccess: () => void endDeletedSession() })}
        pending={remove.isPending || remove.isSuccess}
        error={remove.error}
      >
        <DeletionWarning>
          Your workspace “{name}” is deleted with all its topics, documents, tests and attempts, and so is
          your account with its sign-in. You are signed out afterwards.
        </DeletionWarning>
      </DeleteWorkspaceModal>
    </Section>
  );
}

/**
 * Leaves the workspace (KG-77): the account is deleted, everything the user created stays in the workspace.
 * The last tenant admin is refused by the server; its message shows in the dialog. Then ends the session.
 */
function LeaveWorkspaceSection({ workspaceName }: { workspaceName?: string }) {
  const [opened, setOpened] = useState(false);
  const leave = useLeaveWorkspace();
  const name = workspaceName ?? 'this workspace';

  return (
    <Section
      title="Leave workspace"
      description="Deletes your account. What you created stays in the workspace."
      danger
    >
      <Group justify="space-between" gap="md">
        <Text size="sm" style={{ flex: '1 1 320px' }}>
          You leave “{name}” and can no longer sign in with this account. The topics, documents, tests and
          attempts you created stay there, marked as created by someone who left.
        </Text>
        <Button
          color="red"
          variant="light"
          leftSection={<IconLogout size={16} />}
          onClick={() => setOpened(true)}
        >
          Leave workspace
        </Button>
      </Group>
      <DeleteWorkspaceModal
        opened={opened}
        onClose={() => {
          setOpened(false);
          leave.reset();
        }}
        title="Leave the workspace?"
        workspaceName={name}
        confirmLabel="Leave workspace"
        confirmIcon={<IconLogout size={16} />}
        errorTitle="Could not leave the workspace"
        onConfirm={() => leave.mutate(undefined, { onSuccess: () => void endDeletedSession() })}
        pending={leave.isPending || leave.isSuccess}
        error={leave.error}
      >
        <DeletionWarning>
          Your account and its sign-in are deleted, and you are signed out. The topics, documents, tests and
          attempts you created stay in “{name}” for its other members. Signing up again with the same email
          starts a new account, not a member of this workspace.
        </DeletionWarning>
        <Text size="sm" c="dimmed">
          If you are the workspace’s last admin, make someone else an admin first. You cannot leave while a
          test you created has attempts.
        </Text>
      </DeleteWorkspaceModal>
    </Section>
  );
}

const THEMES: { value: ThemePreference; label: string; hint: string; icon: TablerIcon }[] = [
  { value: 'LIGHT', label: 'Light', hint: 'Always light', icon: IconSun },
  { value: 'DARK', label: 'Dark', hint: 'Always dark', icon: IconMoon },
  { value: 'SYSTEM', label: 'System', hint: 'Follows your device', icon: IconDeviceDesktop },
];

/** A small sketch of the app (sidebar and two cards) in one colour scheme. */
function ThemeSketch({ scheme }: { scheme: 'light' | 'dark' }) {
  return (
    <Box className={`kg-theme-preview kg-theme-preview-${scheme}`} aria-hidden>
      <span />
      <span />
      <span />
    </Box>
  );
}

function AppearanceTab() {
  const session = useSession();
  const { theme, setTheme } = useThemePreference();
  return (
    <Section
      title="Theme"
      description={
        session.enabled
          ? 'Saved to your account, so it follows you to every device.'
          : 'Remembered in this browser.'
      }
    >
      <SimpleGrid cols={3} spacing={{ base: 'xs', sm: 'md' }}>
        {THEMES.map(({ value, label, hint, icon: Icon }) => (
          <UnstyledButton
            key={value}
            className="kg-theme-choice"
            data-checked={theme === value || undefined}
            onClick={() => setTheme(value)}
            aria-pressed={theme === value}
          >
            {value === 'SYSTEM' ? (
              // Light and dark sketches on top of each other, the dark one cut diagonally.
              <Box className="kg-theme-preview-system" aria-hidden>
                <ThemeSketch scheme="light" />
                <ThemeSketch scheme="dark" />
              </Box>
            ) : (
              <ThemeSketch scheme={value === 'DARK' ? 'dark' : 'light'} />
            )}
            <Group gap="xs" mt="sm" wrap="nowrap">
              <Icon size={18} stroke={1.7} />
              <div>
                <Text size="sm" fw={600}>
                  {label}
                </Text>
                <Text size="xs" c="dimmed">
                  {hint}
                </Text>
              </div>
            </Group>
          </UnstyledButton>
        ))}
      </SimpleGrid>
    </Section>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  detail,
  extra,
  tone,
}: {
  icon: TablerIcon;
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  /** Shown under the detail, e.g. a progress bar. */
  extra?: ReactNode;
  tone: 'doc' | 'ai' | 'check' | 'people';
}) {
  return (
    <Paper p="md" withBorder className="kg-stat">
      <Group gap="sm" wrap="nowrap" align="flex-start">
        <ThemeIcon size={36} radius="md" className={`kg-tone kg-tone-${tone}`}>
          <Icon size={20} stroke={1.7} />
        </ThemeIcon>
        <div style={{ minWidth: 0, flex: 1 }}>
          <Text size="xs" c="dimmed" fw={600} tt="uppercase" style={{ letterSpacing: '0.06em' }}>
            {label}
          </Text>
          <Text fz={24} fw={700} lh={1.2}>
            {value}
          </Text>
          {detail && (
            <Text size="xs" c="dimmed">
              {detail}
            </Text>
          )}
          {extra}
        </div>
      </Group>
    </Paper>
  );
}

const numberFormat = new Intl.NumberFormat();
const count = (value?: number) => numberFormat.format(value ?? 0);

/** A bar of how much of a limit is used: yellow from 80%, red at the limit. */
function LimitBar({ used, limit, label }: { used: number; limit: number; label: string }) {
  const share = Math.min(100, (used / limit) * 100);
  return (
    <Progress
      value={share}
      color={share >= 100 ? 'red' : share >= 80 ? 'yellow' : 'teal'}
      size="sm"
      mt={8}
      aria-label={`${Math.round(share)}% of ${label} used`}
    />
  );
}

/** What the tokens cost, with the token prices an admin set (System settings). */
function CostDetail({ costUsd, unpriced }: { costUsd: number; unpriced: string[] }) {
  return (
    <>
      <Text span display="block" size="sm" fw={600} c="var(--mantine-color-text)" mt={4}>
        {formatUsd(costUsd)} spent
      </Text>
      {unpriced.length > 0 && (
        <Text span display="block" size="xs" c="dimmed">
          Not included: {unpriced.join(', ')} (no price set)
        </Text>
      )}
    </>
  );
}

/**
 * What was used this month. In an organization the numbers are the user's own part; what the limits count, the whole
 * workspace's storage and tokens, is shown apart, because everyone shares it.
 */
function UsageTab() {
  const { data: usage, isLoading, error } = useUsage();
  const { data: me } = useMe();
  if (isLoading) return <PageLoader />;
  if (error || !usage) return <ErrorAlert error={error} title="Could not load your usage" />;

  const month = new Date(usage.periodStart!).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const shared = me?.tenantType === 'ORGANIZATION';
  const mine = shared ? usage.mine : undefined;
  const own = mine ?? usage;
  const ownTokens = (own.llmInputTokens ?? 0) + (own.llmOutputTokens ?? 0);
  const tokens = (usage.llmInputTokens ?? 0) + (usage.llmOutputTokens ?? 0);
  const limit = usage.llmTokenLimit ?? null;
  const storage = usage.storageBytes ?? 0;
  const storageLimit = usage.storageLimitBytes ?? null;

  const storageStat = (
    <Stat
      icon={IconFileText}
      tone="doc"
      label="Storage"
      value={formatBytes(storage)}
      detail={storageLimit ? `of ${formatBytes(storageLimit)}` : undefined}
      extra={storageLimit ? <LimitBar used={storage} limit={storageLimit} label="the storage" /> : undefined}
    />
  );

  const library = (
    <Section
      title={shared ? `${me?.tenantName} workspace` : 'Your library'}
      description={
        shared
          ? 'Everyone in the workspace shares these and their limits.'
          : 'What you keep in My library. The shared library is not counted.'
      }
    >
      <SimpleGrid cols={shared ? { base: 1, xs: 2, lg: 4 } : { base: 1, xs: 3 }} spacing="md">
        <Stat icon={IconFolders} tone="doc" label="Topics" value={count(usage.topics)} />
        <Stat
          icon={IconFileText}
          tone="doc"
          label="Documents"
          value={count(usage.documents)}
          detail={`${count(usage.ingestedDocuments)} ready for tests`}
        />
        {storageStat}
        {shared && (
          <Stat
            icon={IconChartBar}
            tone="check"
            label="AI tokens this month"
            value={count(tokens)}
            detail={limit ? `of ${count(limit)}` : undefined}
            extra={limit ? <LimitBar used={tokens} limit={limit} label="the monthly AI tokens" /> : undefined}
          />
        )}
      </SimpleGrid>
    </Section>
  );

  const activity = (
    <Section
      title={shared ? `Your usage · ${month}` : `This month · ${month}`}
      description="Counts reset on the first day of each month (UTC)."
    >
      <SimpleGrid cols={{ base: 1, xs: 2, lg: 4 }} spacing="md">
        <Stat
          icon={IconSparkles}
          tone="ai"
          label="Tests"
          value={count(own.tests)}
          detail={shared ? 'created by you' : undefined}
        />
        <Stat
          icon={IconSparkles}
          tone="ai"
          label="Questions"
          value={count(own.questions)}
          detail={shared ? 'written by the AI for your tests' : 'written by the AI, regenerations included'}
        />
        <Stat
          icon={IconClipboardCheck}
          tone="people"
          label="Attempts"
          value={count(own.submittedAttempts)}
          detail={shared ? 'submitted on your tests' : 'submitted by participants'}
        />
        <Stat
          icon={IconChartBar}
          tone="check"
          label="AI tokens"
          value={count(ownTokens)}
          detail={
            <>
              {!shared && limit ? `of ${count(limit)} this month` : 'tests and document processing'}
              <CostDetail costUsd={own.llmCostUsd ?? 0} unpriced={own.unpricedModels ?? []} />
            </>
          }
          extra={
            !shared && limit ? (
              <LimitBar used={ownTokens} limit={limit} label="the monthly AI tokens" />
            ) : undefined
          }
        />
      </SimpleGrid>
      {!shared && (
        <Text size="xs" c="dimmed" mt="md">
          {limit
            ? `Each workspace may use ${count(limit)} AI tokens per month.`
            : 'The free beta has no limits yet. Monthly allowances will show here once they apply.'}
        </Text>
      )}
    </Section>
  );

  return (
    <Stack gap="lg">
      {shared ? (
        <>
          {activity}
          {library}
        </>
      ) : (
        <>
          {library}
          {activity}
        </>
      )}
    </Stack>
  );
}

/** A row that opens one of Keycloak's account pages. */
function KeycloakLink({
  icon: Icon,
  title,
  description,
  page,
}: {
  icon: TablerIcon;
  title: string;
  description: string;
  page: string;
}) {
  return (
    <Group justify="space-between" gap="md" wrap="nowrap" className="kg-settings-row">
      <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }}>
        <ThemeIcon variant="light" size={36} radius="md">
          <Icon size={20} stroke={1.7} />
        </ThemeIcon>
        <div style={{ minWidth: 0 }}>
          <Text size="sm" fw={600}>
            {title}
          </Text>
          <Text size="xs" c="dimmed">
            {description}
          </Text>
        </div>
      </Group>
      <Button
        variant="default"
        size="xs"
        component="a"
        href={keycloakAccountUrl(page)}
        target="_blank"
        rel="noreferrer"
        rightSection={<IconExternalLink size={14} />}
        style={{ flexShrink: 0 }}
      >
        Open
      </Button>
    </Group>
  );
}

function SecurityTab() {
  const session = useSession();
  return (
    <Stack gap="lg">
      <Section
        title="Sign-in and security"
        description="Your password and sessions are kept by the KnowGauge sign-in service. These open its pages in a new tab."
      >
        <Stack gap={0}>
          <KeycloakLink
            icon={IconKey}
            title="Password"
            description="Change your password."
            page="account-security/signing-in"
          />
          <KeycloakLink
            icon={IconDevices}
            title="Devices and sessions"
            description="See where you are signed in, and sign out other devices."
            page="account-security/device-activity"
          />
        </Stack>
      </Section>
      <Section title="Sign out" description="Ends your session on this device.">
        <Button variant="default" leftSection={<IconLogout size={16} />} onClick={session.signOut}>
          Sign out
        </Button>
      </Section>
    </Stack>
  );
}
