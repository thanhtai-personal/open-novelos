import { IsIn } from 'class-validator';
import type { AuthUser } from '@server/root/modules/auth/types/AuthUser.type';

export class UpdateUserRoleDto {
  @IsIn(['reader', 'editor', 'admin'])
  role!: AuthUser['role'];
}
