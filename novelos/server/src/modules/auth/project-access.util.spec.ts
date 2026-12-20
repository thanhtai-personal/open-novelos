import {
  canAccessAllProjects,
  canAccessStudio,
} from '@server/root/modules/auth/project-access.util';

describe('canAccessAllProjects', () => {
  it('keeps all project content owner-scoped, including for admins', () => {
    expect(canAccessAllProjects()).toBe(false);
  });
});

describe('canAccessStudio', () => {
  it.each(['editor', 'admin'] as const)('allows %s accounts', (role) => {
    expect(canAccessStudio({ role })).toBe(true);
  });

  it('denies reader accounts', () => {
    expect(canAccessStudio({ role: 'reader' })).toBe(false);
  });
});
