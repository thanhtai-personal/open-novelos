import { SetMetadata } from '@nestjs/common';

export const ADMIN_GPT_HARD_DELETE_METADATA = 'admin-gpt-hard-delete';
export const ADMIN_GPT_PROTECTED_INTERNALS_METADATA =
  'admin-gpt-protected-internals';

/** Marks an irreversible resource deletion endpoint. Admin GPT credentials are denied. */
export const HardDelete = () =>
  SetMetadata(ADMIN_GPT_HARD_DELETE_METADATA, true);

/** Keeps human-admin implementation material outside every Admin GPT credential. */
export const ProtectedInternals = () =>
  SetMetadata(ADMIN_GPT_PROTECTED_INTERNALS_METADATA, true);
