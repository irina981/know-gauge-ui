import { Center, Loader } from '@mantine/core';
import type { ReactNode } from 'react';
import { AuthProvider } from 'react-oidc-context';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { isOrganizationAdmin, useMe } from '@/api/account';
import { AccountDeactivatedPage } from './AccountDeactivatedPage';
import { START_PATH, useAccountDeactivated, userManager, useSession } from './auth';

/** Keeps the signed-in user (sign-in on); passes children through unchanged when sign-in is off. */
export function KgAuthProvider({ children }: { children: ReactNode }) {
  if (!userManager) return <>{children}</>;
  return (
    <AuthProvider
      userManager={userManager}
      // Drop ?code=…&state=… from the address; AuthCallbackPage then opens the page the user wanted.
      onSigninCallback={() => window.history.replaceState({}, document.title, window.location.pathname)}
    >
      {children}
    </AuthProvider>
  );
}

function FullPageLoader() {
  return (
    <Center mih="100vh">
      <Loader />
    </Center>
  );
}

/** Pages behind this need a signed-in user; others are sent to the home page, which offers to sign in. */
export function RequireAuth() {
  const session = useSession();
  const location = useLocation();
  const deactivated = useAccountDeactivated();
  if (session.isLoading) return <FullPageLoader />;
  if (!session.isAuthenticated) {
    return <Navigate to="/" replace state={{ returnTo: location.pathname + location.search }} />;
  }
  if (deactivated) return <AccountDeactivatedPage />;
  return <Outlet />;
}

/**
 * Admin pages (ADR013), for users with the ADMIN role only; the API refuses everyone else (403). Others go to their
 * Library, e.g. a user who registered from a sign-in that an admin's expired session had started on an admin page.
 */
export function RequireAdmin() {
  const { data: me, isPending } = useMe();
  if (isPending) {
    return (
      <Center mih={200}>
        <Loader />
      </Center>
    );
  }
  if (!me?.roles?.includes('ADMIN')) return <Navigate to="/library" replace />;
  return <Outlet />;
}

/**
 * Pages of an organization workspace for its tenant admins (sidebar → Users, Workspace settings). Others go to
 * their Library.
 */
export function RequireOrganizationAdmin() {
  const { data: me, isPending } = useMe();
  if (isPending) {
    return (
      <Center mih={200}>
        <Loader />
      </Center>
    );
  }
  if (!isOrganizationAdmin(me)) return <Navigate to="/library" replace />;
  return <Outlet />;
}

/**
 * Where a user starts after signing in, unless they wanted a certain page: admins at the list of workspaces, everyone
 * else at their Library.
 */
export function StartPage() {
  const { data: me, isPending } = useMe();
  if (isPending) return <FullPageLoader />;
  return <Navigate to={me?.roles?.includes('ADMIN') ? '/admin/workspaces' : '/library'} replace />;
}

/** Keycloak redirects here after signing in; the provider exchanges the code, then this opens the wanted page. */
export function AuthCallbackPage() {
  const session = useSession();
  if (session.isLoading) return <FullPageLoader />;
  if (!session.isAuthenticated) return <Navigate to="/" replace />;
  const returnTo = session.returnTo;
  return <Navigate to={returnTo && returnTo.startsWith('/') ? returnTo : START_PATH} replace />;
}
