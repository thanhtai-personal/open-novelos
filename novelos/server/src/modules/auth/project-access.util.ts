import type { AuthUser } from '@server/root/modules/auth/types/AuthUser.type';

export function canAccessAllProjects(): boolean {
  // Admins can inspect the project registry, but project content remains scoped
  // to its author. Registry access is granted by its dedicated admin endpoint.
  return false;
}

export function canAccessStudio(user: Pick<AuthUser, 'role'>): boolean {
  return user.role === 'editor' || user.role === 'admin';
}
