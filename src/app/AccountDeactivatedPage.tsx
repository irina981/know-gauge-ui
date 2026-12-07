import { Button, Center, Container, Paper, Stack, Text, ThemeIcon, Title } from '@mantine/core';
import { IconUserOff } from '@tabler/icons-react';
import { endDeactivatedSession } from './auth';

/**
 * Shown instead of the app to a signed-in user whose account was deactivated (KG-73): the API refuses all their
 * requests, and Keycloak no longer lets them sign in, until an admin reactivates them.
 */
export function AccountDeactivatedPage() {
  return (
    <Center mih="100vh" py="xl">
      <Container size={460} w="100%">
        <Paper p="xl" withBorder>
          <Stack align="center" gap="md" ta="center">
            <ThemeIcon size={48} radius="xl" variant="light" color="gray">
              <IconUserOff size={26} />
            </ThemeIcon>
            <Title order={2} fz="xl">
              Your account was deactivated
            </Title>
            <Text size="sm" c="dimmed">
              You can no longer use KnowGauge with this account. Ask an admin of your workspace to reactivate
              it; everything you created is kept.
            </Text>
            <Button variant="default" onClick={() => void endDeactivatedSession()}>
              Sign out
            </Button>
          </Stack>
        </Paper>
      </Container>
    </Center>
  );
}
