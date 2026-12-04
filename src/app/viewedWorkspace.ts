import { createContext, useCallback, useContext } from 'react';

/**
 * Another user's workspace an admin is looking at (ADR013): their library, tests and attempts, read-only, under
 * `/admin/workspaces/{tenantId}/...`. The admin's own pages (`/library`, `/tests`, ...) never change.
 */
export interface ViewedWorkspace {
  tenantId: number;
  name: string;
  /** PERSONAL or ORGANIZATION. */
  type?: string;
  /** Prefix of this workspace's pages, e.g. `/admin/workspaces/11`. */
  basePath: string;
}

export const ViewedWorkspaceContext = createContext<ViewedWorkspace | null>(null);

/** The workspace being viewed, or null on the user's own pages. */
export function useViewedWorkspace(): ViewedWorkspace | null {
  return useContext(ViewedWorkspaceContext);
}

/**
 * Turns an app path of the own workspace (`/tests/5`) into the same page of the viewed one
 * (`/admin/workspaces/11/tests/5`), so pages link within the workspace they show.
 */
export function useWorkspacePath(): (path: string) => string {
  const viewed = useViewedWorkspace();
  return useCallback((path: string) => (viewed ? `${viewed.basePath}${path}` : path), [viewed]);
}

/** The admin list a viewed workspace was opened from; its bar leads back there. */
export type ViewedFrom = 'workspaces' | 'users';

const VIEWED_FROM_KEY = 'kg.admin.viewed-from';

/**
 * Remembers, for this browser tab, which list opened the workspace, so its bar leads back there while the admin moves
 * between its pages or reloads one. Without storage (private mode) the way back is the Workspaces list.
 */
export function rememberViewedFrom(tenantId: number, from: ViewedFrom) {
  try {
    sessionStorage.setItem(VIEWED_FROM_KEY, JSON.stringify({ tenantId, from }));
  } catch {
    // Not remembered: the bar leads to the Workspaces list.
  }
}

/** The list the workspace was opened from; the Workspaces list unless the Users list opened this very workspace. */
export function viewedFrom(tenantId: number): ViewedFrom {
  try {
    const saved = JSON.parse(sessionStorage.getItem(VIEWED_FROM_KEY) ?? 'null') as {
      tenantId?: number;
      from?: string;
    } | null;
    return saved?.tenantId === tenantId && saved.from === 'users' ? 'users' : 'workspaces';
  } catch {
    return 'workspaces';
  }
}

/**
 * Navigation state for opening the admin's own workspace from an admin list (Workspaces, Users): the sidebar then
 * expands their workspace, so its page shows as selected (Layout).
 */
export const OPEN_OWN_WORKSPACE = { openOwnWorkspace: true } as const;
