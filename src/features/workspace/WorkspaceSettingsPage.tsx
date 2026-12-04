import { Button, Fieldset, Group, Paper, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconAdjustments, IconTrash } from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import { useDeleteOwnWorkspace, useMe } from '@/api/account';
import {
  useOrganizationSettings,
  useOrganizationUsers,
  useResetOrganizationSettings,
  useSaveOrganizationSettings,
} from '@/api/organization';
import type { TenantSettingDto } from '@/api/types';
import { SettingInput } from '@/features/settings/SettingInput';
import { groupSettings, settingHint } from '@/features/settings/settingValues';
import { endDeletedSession } from '@/app/auth';
import { useViewedWorkspace } from '@/app/viewedWorkspace';
import { ErrorAlert, PageHeader, PageLoader } from '@/shared/components';
import { DeleteWorkspaceModal, DeletionWarning } from '@/shared/DeleteWorkspaceModal';

/** Both panels share a width wide enough for the settings' two columns. */
const PANEL_WIDTH = 1040;

/**
 * The configuration of an organization workspace, for its tenant admins (ADR016): the models and the defaults of
 * new tests, which win over the System settings for everyone in it. Its limits are not here: an application admin
 * sets them (later the billing plan will). An admin viewing an organization (ADR013) sees the same values,
 * read-only.
 */
export function WorkspaceSettingsPage() {
  const { data: me, isLoading: meLoading } = useMe();
  const viewed = useViewedWorkspace();
  // An application admin's account is never deleted, so neither is a workspace they are in (KG-70).
  const deletable = !viewed && !meLoading && !me?.roles?.includes('ADMIN');
  const settings = useOrganizationSettings();
  const users = useOrganizationUsers(deletable);
  // Both panels wait for all they show, so the page appears in its final layout at once.
  const loading = meLoading || settings.isLoading || (deletable && users.isLoading);
  const workspaceName = viewed ? viewed.name : me?.tenantName;
  return (
    <>
      <PageHeader
        eyebrow={`${workspaceName ? `${workspaceName} workspace` : 'Workspace'}${viewed ? ' · read-only' : ''}`}
        title="Workspace settings"
        description="Used for new tests of everyone in this workspace when the request does not choose them."
        icon={IconAdjustments}
      />
      {loading ? (
        <PageLoader />
      ) : (
        <Stack gap="lg">
          {settings.error || !settings.data ? (
            <ErrorAlert error={settings.error} title="Could not load the settings" />
          ) : (
            <ConfigurationForm settings={settings.data} readOnly={!!viewed} />
          )}
          {deletable && (
            <DeleteWorkspaceSection workspaceName={workspaceName} memberCount={users.data?.length} />
          )}
        </Stack>
      )}
    </>
  );
}

/** The settings' inputs; `readOnly` shows them disabled, without the buttons that change them. */
function ConfigurationForm({ settings, readOnly }: { settings: TenantSettingDto[]; readOnly: boolean }) {
  const save = useSaveOrganizationSettings();
  const reset = useResetOrganizationSettings();
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  // Start from the workspace's own values (empty where it uses the system value).
  useEffect(() => {
    setDrafts(Object.fromEntries(settings.map((s) => [s.key ?? '', s.ownValue ?? ''])));
  }, [settings]);

  const draftOf = (s: TenantSettingDto) => (drafts[s.key ?? ''] ?? '').trim();
  const changed = settings.filter((s) => draftOf(s) !== (s.ownValue ?? ''));
  const hasOwnValues = settings.some((s) => s.ownValue != null);
  const groups = [...groupSettings(settings).entries()];

  const submit = () =>
    // Errors are shown as a notification by the global handler.
    save.mutate(Object.fromEntries(changed.map((s) => [s.key ?? '', draftOf(s)])), {
      onSuccess: () => notifications.show({ color: 'teal', message: 'Workspace settings saved' }),
    });

  return (
    <Paper p="lg" maw={PANEL_WIDTH}>
      <Stack gap="lg">
        {/* Read-only, every field is gray; each field's hint says whether it is the workspace's own value. */}
        {!readOnly && (
          <Text size="sm" c="dimmed">
            Values in gray are the system values. Clear a field to use the system value again.
          </Text>
        )}
        {/* The groups side by side, so the page stays short enough to show the delete panel too. */}
        <Fieldset variant="unstyled" disabled={readOnly} p={0}>
          <SimpleGrid cols={{ base: 1, md: Math.min(groups.length, 2) }} spacing="xl" verticalSpacing="lg">
            {groups.map(([group, groupItems]) => (
              <Stack key={group} gap="md">
                {groups.length > 1 && (
                  <Title order={3} fz="md">
                    {group}
                  </Title>
                )}
                {groupItems.map((setting) => {
                  const key = setting.key ?? '';
                  const draft = drafts[key] ?? '';
                  return (
                    <Stack key={key} gap={4}>
                      <SettingInput
                        setting={setting}
                        draft={draft}
                        onChange={(value) => setDrafts((d) => ({ ...d, [key]: value }))}
                      />
                      <Text size="xs" c="dimmed">
                        {settingHint(setting, draft.trim())} {setting.description}
                      </Text>
                    </Stack>
                  );
                })}
              </Stack>
            ))}
          </SimpleGrid>
        </Fieldset>
        {!readOnly && (
          <Group justify="space-between" mt="sm">
            <Button
              variant="default"
              onClick={() => reset.mutate()}
              loading={reset.isPending}
              disabled={!hasOwnValues || save.isPending}
            >
              Use system values
            </Button>
            <Group gap="sm">
              <Button
                variant="default"
                disabled={changed.length === 0}
                onClick={() =>
                  setDrafts(Object.fromEntries(settings.map((s) => [s.key ?? '', s.ownValue ?? ''])))
                }
              >
                Discard changes
              </Button>
              <Button
                variant="gradient"
                onClick={submit}
                loading={save.isPending}
                disabled={changed.length === 0}
              >
                Save
              </Button>
            </Group>
          </Group>
        )}
      </Stack>
    </Paper>
  );
}

/**
 * Deletes the organization with every member's account, the signed-in tenant admin's included (ADR021), then ends the
 * session and opens the home page.
 */
function DeleteWorkspaceSection({
  workspaceName,
  memberCount,
}: {
  workspaceName?: string;
  memberCount?: number;
}) {
  const [opened, setOpened] = useState(false);
  const remove = useDeleteOwnWorkspace();
  const name = workspaceName ?? 'this workspace';
  const others = memberCount != null ? memberCount - 1 : undefined;

  return (
    <Paper p="lg" maw={PANEL_WIDTH} className="kg-settings-danger">
      <Title order={3} fz="lg" mb={4}>
        Delete workspace
      </Title>
      <Text size="sm" c="dimmed" mb="md">
        Deletes the workspace for good, with the accounts of everyone in it.
      </Text>
      <Group justify="space-between" gap="md">
        <Text size="sm" style={{ flex: '1 1 320px' }}>
          Everything in “{name}” is deleted: topics, documents, tests and attempts. You
          {others ? ` and the ${others} other ${others === 1 ? 'member' : 'members'}` : ''} can no longer sign
          in. Links to shared tests and results stop working.
        </Text>
        <Button
          color="red"
          variant="light"
          leftSection={<IconTrash size={16} />}
          onClick={() => setOpened(true)}
        >
          Delete workspace
        </Button>
      </Group>
      <DeleteWorkspaceModal
        opened={opened}
        onClose={() => {
          setOpened(false);
          remove.reset();
        }}
        title="Delete this workspace?"
        workspaceName={name}
        confirmLabel="Delete workspace"
        onConfirm={() => remove.mutate(undefined, { onSuccess: () => void endDeletedSession() })}
        pending={remove.isPending || remove.isSuccess}
        error={remove.error}
      >
        <DeletionWarning>
          The workspace “{name}” is deleted with all its topics, documents, tests and attempts, and so is the
          account of every member{others ? ` (${others + 1} people, you included)` : ', yours included'}, with
          their sign-ins. You are signed out afterwards.
        </DeletionWarning>
      </DeleteWorkspaceModal>
    </Paper>
  );
}
