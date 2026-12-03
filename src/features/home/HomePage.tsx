import {
  Box,
  Button,
  Center,
  Container,
  Group,
  Image,
  Loader,
  Paper,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import { IconLogin2, IconSparkles, IconUserPlus } from '@tabler/icons-react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { SIGN_UP_PATH, START_PATH, useSession } from '@/app/auth';
import { AboutContent } from '@/features/about/AboutPage';
import { ColorSchemeToggle, Wordmark } from '@/shared/components';
import { SiteFooter } from './SiteFooter';

/**
 * The public home page (`/`): what KnowGauge is (the About content), with Sign in (the KnowGauge-styled Keycloak
 * page, which comes back to the app) and Create account (our sign-up page). Signed-in users, and everyone when sign-in is off, go
 * straight to their start page.
 */
export function HomePage() {
  const session = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  // Set by RequireAuth when a signed-out user opened an app page: open it after signing in.
  const returnTo = (location.state as { returnTo?: string } | null)?.returnTo;

  if (!session.enabled) return <Navigate to={START_PATH} replace />;
  if (session.isLoading) {
    return (
      <Center mih="100vh">
        <Loader />
      </Center>
    );
  }
  if (session.isAuthenticated) return <Navigate to={returnTo ?? START_PATH} replace />;

  const signIn = () => session.signIn(returnTo);
  const signUp = () => navigate(SIGN_UP_PATH);

  return (
    <Box mih="100vh">
      <Container size={1200} pt="lg" pb={64}>
        <Group justify="space-between" mb="xl" wrap="nowrap">
          <Group gap="sm" wrap="nowrap">
            <Image src="/favicon.svg" alt="" w={40} h={40} />
            <div>
              <Text fz={24} lh={1.1}>
                <Wordmark />
              </Text>
              <Text size="xs" c="dimmed" fw={600} lh={1.2} tt="uppercase" style={{ letterSpacing: '0.12em' }}>
                Assessment studio
              </Text>
            </div>
          </Group>
          <Group gap="sm" wrap="nowrap">
            <ColorSchemeToggle variant="default" color="gray" size={36} />
            <Button variant="default" leftSection={<IconLogin2 size={18} />} onClick={signIn}>
              Sign in
            </Button>
            <Button
              variant="gradient"
              leftSection={<IconUserPlus size={18} />}
              onClick={signUp}
              visibleFrom="xs"
            >
              Create account
            </Button>
          </Group>
        </Group>

        <AboutContent
          heroScreenshot
          heroAction={
            // Sign in is in the header and the closing card, so the hero only invites new users.
            <Button
              size="md"
              color="white"
              c="brand.7"
              leftSection={<IconSparkles size={18} />}
              onClick={signUp}
            >
              Try it for free
            </Button>
          }
        />

        <Paper p={{ base: 'lg', sm: 'xl' }} mt="xl" className="kg-ai-edge" style={{ overflow: 'hidden' }}>
          <Group justify="space-between" align="center" gap="lg">
            <Stack gap={4} maw={720}>
              <Title order={2} fz={22}>
                Try it with your own documents
              </Title>
              <Text c="dimmed" size="sm">
                KnowGauge is in public beta. Create an account, upload a few PDFs and generate your first test
                in minutes. Please don’t upload confidential documents during the beta.
              </Text>
            </Stack>
            <Group gap="sm">
              <Button variant="default" onClick={signIn}>
                Sign in
              </Button>
              <Button variant="gradient" leftSection={<IconUserPlus size={18} />} onClick={signUp}>
                Create account
              </Button>
            </Group>
          </Group>
        </Paper>
      </Container>
      <SiteFooter onSignIn={signIn} onSignUp={signUp} />
    </Box>
  );
}
