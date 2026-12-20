import { IsIn } from 'class-validator';

export class DecideWorkspaceOwnerTransferDto {
  @IsIn(['APPROVE', 'REJECT'])
  decision!: 'APPROVE' | 'REJECT';
}
