import { Alert, Anchor, Button, Group, Paper, Stack, Text, TextInput, Title } from '@mantine/core';
import {
  IconAlertCircle,
  IconCircleCheck,
  IconLogin2,
  IconMailForward,
  IconUserPlus,
} from '@tabler/icons-react';
import { useState, type FormEvent } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useSignUp } from '@/api/public';
import { START_PATH, useSession } from '@/app/auth';
import { PageLoader } from '@/shared/components';

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/**
 * Creating an account (ADR018), /sign-up: name and email only. The backend creates the user and Keycloak emails a link
 * to confirm the address and choose a password, so no password passes through KnowGauge. The answer never tells whether
 * the email already has an account.
 */
export function SignUpPage() {
  const session = useSession();
  const location = useLocation();
  const signUp = useSignUp();
  // Set by the join page: the invited address.
  const [email, setEmail] = useState((location.state as { email?: string } | null)?.email ?? '');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [touched, setTouched] = useState(false);

  if (session.isLoading) return <PageLoader />;
  if (session.isAuthenticated) return <Navigate to={START_PATH} replace />;

  const valid = firstName.trim() !== '' && lastName.trim() !== '' && EMAIL.test(email.trim());
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (!valid || signUp.isPending) return;
    signUp.mutate({ firstName: firstName.trim(), lastName: lastName.trim(), email: email.trim() });
  };

  if (signUp.isSuccess) {
    return (
      <Paper p={{ base: 'lg', sm: 'xl' }} className="kg-ai-edge" style={{ overflow: 'hidden' }}>
        <Group gap="sm" mb="xs" wrap="nowrap">
          <IconMailForward size={26} color="var(--mantine-primary-color-filled)" />
          <Title order={1} fz={24} lh={1.25}>
            Check your email
          </Title>
        </Group>
        <Text c="dimmed" mb="sm">
          If <b>{email.trim()}</b> can be used to create an account, an invitation is on its way. Open the
          link to confirm the address and choose your password.
        </Text>
        <Text c="dimmed" mb="lg">
          Nothing after a few minutes? Check the spam folder and the address. If you already have an account,
          sign in instead.
        </Text>
        <Group grow>
          <Button variant="default" onClick={() => signUp.reset()}>
            Back to the form
          </Button>
          <Button variant="default" leftSection={<IconLogin2 size={18} />} onClick={() => session.signIn()}>
            Sign in
          </Button>
        </Group>
      </Paper>
    );
  }

  return (
    <Paper p={{ base: 'lg', sm: 'xl' }} className="kg-ai-edge" style={{ overflow: 'hidden' }}>
      <Title order={1} fz={24} lh={1.25} mb="xs">
        Create your account
      </Title>
      <Text c="dimmed" mb="lg">
        We email you an invitation with a link to confirm your address and choose your password.
      </Text>
      <form onSubmit={submit} noValidate>
        <Stack gap="sm">
          <TextInput
            label="First name"
            value={firstName}
            onChange={(e) => setFirstName(e.currentTarget.value)}
            error={touched && !firstName.trim() ? 'Please enter your first name' : undefined}
            maxLength={100}
            required
            autoComplete="given-name"
          />
          <TextInput
            label="Last name"
            value={lastName}
            onChange={(e) => setLastName(e.currentTarget.value)}
            error={touched && !lastName.trim() ? 'Please enter your last name' : undefined}
            maxLength={100}
            required
            autoComplete="family-name"
          />
          <TextInput
            label="Email"
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.currentTarget.value)}
            error={touched && !EMAIL.test(email.trim()) ? 'Please enter a valid email address' : undefined}
            maxLength={320}
            required
            autoComplete="email"
          />
          {signUp.error && (
            <Alert color="red" icon={<IconAlertCircle size={18} />}>
              {signUp.error.message}
            </Alert>
          )}
          <Button
            type="submit"
            variant="gradient"
            size="md"
            mt="xs"
            loading={signUp.isPending}
            leftSection={<IconUserPlus size={18} />}
          >
            Create account
          </Button>
          <Text size="sm" c="dimmed" ta="center">
            Already have an account?{' '}
            <Anchor component="button" type="button" size="sm" onClick={() => session.signIn()}>
              Sign in
            </Anchor>
          </Text>
        </Stack>
      </form>
    </Paper>
  );
}

/** Where the emailed link leads once the password is set, /sign-up/complete. */
export function SignUpCompletePage() {
  const session = useSession();
  if (session.isLoading) return <PageLoader />;
  if (session.isAuthenticated) return <Navigate to={START_PATH} replace />;
  return (
    <Paper p={{ base: 'lg', sm: 'xl' }} className="kg-ai-edge" style={{ overflow: 'hidden' }}>
      <Group gap="sm" mb="xs" wrap="nowrap">
        <IconCircleCheck size={26} color="var(--mantine-color-teal-6)" />
        <Title order={1} fz={24} lh={1.25}>
          Your account is ready
        </Title>
      </Group>
      <Text c="dimmed" mb="lg">
        Sign in with your email address and the password you chose.
      </Text>
      <Button
        variant="gradient"
        size="md"
        fullWidth
        leftSection={<IconLogin2 size={18} />}
        onClick={() => session.signIn()}
      >
        Sign in
      </Button>
    </Paper>
  );
}
