import { Anchor, Center, Container, Group, Image, Stack, Text } from '@mantine/core';
import { Link, Outlet } from 'react-router-dom';
import { Wordmark } from '@/shared/components';

/**
 * Frame of the sign-up pages: the logo above a card, centred, like Keycloak's sign-in pages (src/login/KgTemplate.tsx),
 * so that moving between the two does not shift anything.
 */
export function AuthLayout() {
  return (
    <Center mih="100vh" py="xl">
      <Container size={460} w="100%">
        <Stack gap="lg">
          <Anchor component={Link} to="/" underline="never" c="inherit" style={{ alignSelf: 'center' }}>
            <Group gap="sm" wrap="nowrap">
              <Image src="/favicon.svg" alt="" w={44} h={44} />
              <div>
                <Text fz={26} lh={1.1}>
                  <Wordmark />
                </Text>
                <Text
                  size="xs"
                  c="dimmed"
                  fw={600}
                  lh={1.2}
                  tt="uppercase"
                  style={{ letterSpacing: '0.12em' }}
                >
                  Assessment studio
                </Text>
              </div>
            </Group>
          </Anchor>
          <Outlet />
          <Anchor component={Link} to="/" size="sm" ta="center" c="dimmed">
            ← Back to KnowGauge
          </Anchor>
        </Stack>
      </Container>
    </Center>
  );
}
