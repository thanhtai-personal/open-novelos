import type { Request } from 'express';
import type { AuthUser } from '@server/root/modules/auth/types/AuthUser.type';

const ADMIN_GPT_PRINCIPAL = Symbol('admin-gpt-principal');
const ADMIN_GPT_USER = Symbol('admin-gpt-user');

export function markAdminGptRequest(request: Request, user: AuthUser): void {
  Reflect.set(request, ADMIN_GPT_PRINCIPAL, true);
  Reflect.set(request, ADMIN_GPT_USER, user);
}

export function isAdminGptRequest(request: Request): boolean {
  return Reflect.get(request, ADMIN_GPT_PRINCIPAL) === true;
}

export function getAdminGptUser(request: Request): AuthUser | null {
  const user = Reflect.get(request, ADMIN_GPT_USER);
  return user && typeof user === 'object' ? (user as AuthUser) : null;
}
