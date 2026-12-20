import { IsIn, IsOptional } from 'class-validator';

export class AdminWorkspaceIdeaQueryDto {
  @IsOptional()
  @IsIn(['NEW', 'CANDIDATE', 'ADOPTED', 'PARKED', 'REJECTED', 'DELETED'])
  status?: string;

  @IsOptional()
  @IsIn([
    'ARC',
    'SCENE',
    'FORESHADOW',
    'MYSTERY',
    'CHARACTER',
    'WORLDBUILDING',
    'PAYOFF',
    'CRAFT',
    'OTHER',
  ])
  type?: string;

  @IsOptional()
  @IsIn(['true', 'false'])
  includeArchive?: string;
}
