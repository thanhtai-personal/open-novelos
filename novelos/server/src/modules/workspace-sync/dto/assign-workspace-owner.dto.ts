import { IsUUID } from 'class-validator';

export class AssignWorkspaceOwnerDto {
  @IsUUID()
  ownerUserId!: string;
}
