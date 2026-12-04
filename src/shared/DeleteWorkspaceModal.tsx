import { Alert, Button, Group, Modal, Stack, TextInput } from '@mantine/core';
import { IconAlertTriangle, IconTrash } from '@tabler/icons-react';
import { useState, type ReactNode } from 'react';
import { ErrorAlert } from './components';

/** Typed instead of the workspace's name, for a name that is long or hard to type. */
const CONFIRM_WORD = 'DELETE';

/**
 * Asks before a workspace is deleted for good (ADR021): the button works only once the workspace's name or "DELETE"
 * is typed. Shows the API's message when the deletion is refused or fails; the caller closes it on success.
 */
export function DeleteWorkspaceModal({
  opened,
  onClose,
  title,
  workspaceName,
  confirmLabel,
  children,
  onConfirm,
  pending,
  error,
  errorTitle = 'Could not delete the workspace',
  confirmIcon = <IconTrash size={16} />,
}: {
  opened: boolean;
  onClose: () => void;
  title: string;
  workspaceName: string;
  confirmLabel: string;
  /** What is deleted, above the input. */
  children: ReactNode;
  onConfirm: () => void;
  pending: boolean;
  error: unknown;
  /** Above the API's message when the action is refused or fails. */
  errorTitle?: string;
  /** On the confirm button. */
  confirmIcon?: ReactNode;
}) {
  const [typed, setTyped] = useState('');
  const value = typed.trim();
  const confirmed = value === CONFIRM_WORD || (value !== '' && value === workspaceName.trim());

  const close = () => {
    if (pending) return;
    setTyped('');
    onClose();
  };

  return (
    <Modal opened={opened} onClose={close} title={title} centered>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (confirmed && !pending) onConfirm();
        }}
      >
        <Stack>
          {children}
          <TextInput
            label={
              <>
                Type <b>{workspaceName}</b> or <b>{CONFIRM_WORD}</b> to confirm
              </>
            }
            value={typed}
            onChange={(event) => setTyped(event.currentTarget.value)}
            autoComplete="off"
            data-autofocus
          />
          {error != null && <ErrorAlert error={error} title={errorTitle} />}
          <Group justify="flex-end">
            <Button variant="default" onClick={close} disabled={pending}>
              Cancel
            </Button>
            <Button
              type="submit"
              color="red"
              leftSection={confirmIcon}
              disabled={!confirmed}
              loading={pending}
            >
              {confirmLabel}
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}

/** Says that nothing of a deleted workspace can be brought back, as a warning like the join page's. */
export function DeletionWarning({ children }: { children: ReactNode }) {
  return (
    <Alert color="red" variant="light" icon={<IconAlertTriangle size={18} />} title="This cannot be undone">
      {children}
    </Alert>
  );
}
