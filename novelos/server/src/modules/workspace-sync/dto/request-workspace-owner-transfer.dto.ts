import { IsUUID } from 'class-validator';

export class RequestWorkspaceOwnerTransferDto {
  @IsUUID()
  requestedOwnerUserId!: string;
}
