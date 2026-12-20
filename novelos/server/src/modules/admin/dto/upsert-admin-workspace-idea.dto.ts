import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import type {
  IdeaPriority,
  IdeaStatus,
  IdeaType,
} from '@server/root/modules/admin/admin-workspace-ideas.types';

export class UpsertAdminWorkspaceIdeaDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(300)
  title?: string;

  @IsOptional()
  @IsIn(['NEW', 'CANDIDATE', 'ADOPTED', 'PARKED', 'REJECTED', 'DELETED'])
  status?: IdeaStatus;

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
  type?: IdeaType;

  @IsOptional() @IsString() @MaxLength(300) scope?: string;
  @IsOptional()
  @IsIn(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'])
  priority?: IdeaPriority;
  @IsOptional() @IsString() @MaxLength(500) origin?: string;
  @IsOptional() @IsString() @MaxLength(1000) tags?: string;
  @IsOptional() @IsString() @MaxLength(2000) ownerLinks?: string;
  @IsOptional() @IsString() @MaxLength(10000) summary?: string;
  @IsOptional() @IsString() @MaxLength(10000) storyValue?: string;
  @IsOptional() @IsString() @MaxLength(10000) constraints?: string;
  @IsOptional() @IsString() @MaxLength(12000) notes?: string;
  @IsOptional() @IsString() @MaxLength(200) createdProjectId?: string;
}
