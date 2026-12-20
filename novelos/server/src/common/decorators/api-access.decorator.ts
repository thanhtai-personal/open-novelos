import { SetMetadata } from '@nestjs/common';
import type { AuthUser } from '@server/root/modules/auth/types/AuthUser.type';

export const API_PUBLIC_METADATA = 'novelos.api.public';
export const API_ROLES_METADATA = 'novelos.api.roles';

export type ApiRole = AuthUser['role'];

export const PublicApi = () => SetMetadata(API_PUBLIC_METADATA, true);

export const ApiRoles = (...roles: ApiRole[]) =>
  SetMetadata(API_ROLES_METADATA, roles);
