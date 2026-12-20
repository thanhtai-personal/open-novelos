import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  InternalServerErrorException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';

type DatabaseErrorLike = {
  code?: string | null;
  message?: string | null;
  details?: string | null;
};

export function workspaceSyncDatabaseError(error: DatabaseErrorLike): Error {
  const message = String(error.message ?? 'Workspace sync database error');
  const details = String(error.details ?? '');
  if (
    (error.code === 'PGRST202' || error.code === '42883') &&
    `${message} ${details}`.includes('novelos_resource_explorer_page')
  ) {
    return new ServiceUnavailableException({
      code: 'RESOURCE_EXPLORER_MIGRATION_REQUIRED',
      message:
        'Resource Explorer database migrations 154/155 must be applied before this endpoint is available',
    });
  }
  if (
    error.code === '23505' &&
    (message.includes('idx_projects_owner_slug_unique') ||
      details.includes('(owner_user_id, slug)'))
  ) {
    return new ConflictException({
      code: 'CLOUD_WORKSPACE_SLUG_TAKEN',
      message: 'This slug is already used by one of your Cloud projects',
    });
  }
  if (
    error.code === '23505' &&
    (message.includes('idx_projects_sync_id_unique') ||
      details.includes('(sync_id)'))
  ) {
    return new ConflictException({
      code: 'CLOUD_WORKSPACE_SYNC_ID_TAKEN',
      message:
        'This Local Workspace identity already belongs to another Cloud project; connect to that project instead of creating a new one',
    });
  }
  if (message.includes('CHAPTER_OWNER_AMBIGUOUS')) {
    return new ConflictException({
      code: 'CHAPTER_OWNER_AMBIGUOUS',
      message:
        'More than one Cloud chapter owner matches this chapter; review them before syncing.',
    });
  }
  if (message.includes('AMBIGUOUS_WORKSPACE_REF')) {
    return new ConflictException({
      code: 'AMBIGUOUS_WORKSPACE_REF',
      message:
        'Workspace reference matches more than one legacy project; use a project id or sync id',
    });
  }
  if (
    message.includes('SYNC_CONFLICT') ||
    message.includes('AUTHOR_VERSION_CONFLICT') ||
    message.includes('AUTHOR_VERSION_HISTORICAL_CONFIRMATION_REQUIRED') ||
    message.includes('WORKSPACE_OWNER_TRANSFER_NOT_PENDING') ||
    message.includes('WORKSPACE_OWNER_TRANSFER_OWNER_CHANGED') ||
    error.code === '23505'
  ) {
    return new ConflictException({
      code: message.includes('AUTHOR_VERSION_HISTORICAL_CONFIRMATION_REQUIRED')
        ? 'AUTHOR_VERSION_HISTORICAL_CONFIRMATION_REQUIRED'
        : message.includes('AUTHOR_VERSION_CONFLICT')
          ? 'AUTHOR_VERSION_CONFLICT'
          : message.includes('WORKSPACE_OWNER_TRANSFER')
            ? 'WORKSPACE_OWNER_TRANSFER_CONFLICT'
            : 'SYNC_CONFLICT',
      message: message.includes('WORKSPACE_OWNER_TRANSFER')
        ? 'This ownership request is no longer current'
        : error.code === '23505'
          ? 'A workspace record with the same identity already exists'
          : 'Cloud data changed after the sync preview',
    });
  }
  if (
    message.includes('WORKSPACE_OWNER_TRANSFER_TARGET_INVALID') ||
    message.includes('WORKSPACE_OWNER_TRANSFER_TARGET_UNCHANGED')
  ) {
    return new BadRequestException({
      code: message.includes('TARGET_INVALID')
        ? 'WORKSPACE_OWNER_MUST_BE_AUTHOR'
        : 'WORKSPACE_OWNER_UNCHANGED',
      message: message.includes('TARGET_INVALID')
        ? 'The proposed owner must be an active editor or admin'
        : 'The selected author is already this project owner',
    });
  }
  if (message.includes('WORKSPACE_OWNER_TRANSFER_ADMIN_REQUIRED')) {
    return new ForbiddenException({
      code: 'WORKSPACE_OWNER_TRANSFER_ADMIN_REQUIRED',
      message:
        'An active administrator is required to request an ownership transfer',
    });
  }
  if (message.includes('WORKSPACE_OWNER_TRANSFER_FORBIDDEN')) {
    return new ForbiddenException({
      code: 'WORKSPACE_OWNER_TRANSFER_FORBIDDEN',
      message: 'Only the current project owner can decide this request',
    });
  }
  if (message.includes('PROJECT_ACCESS_DENIED')) {
    return new ForbiddenException({
      code: 'PROJECT_ACCESS_DENIED',
      message: 'You do not own this cloud workspace',
    });
  }
  if (message.includes('NOT_FOUND') || message.includes('PROJECT_NOT_FOUND')) {
    return new NotFoundException({
      code: 'NOT_FOUND',
      message: 'Workspace record was not found',
    });
  }
  return new InternalServerErrorException({
    code: 'WORKSPACE_SYNC_DATABASE_ERROR',
    message,
  });
}
