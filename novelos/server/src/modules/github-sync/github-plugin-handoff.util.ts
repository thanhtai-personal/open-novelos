import { BadRequestException, ConflictException } from '@nestjs/common';
import { parseGithubSyncManifest } from '@server/root/modules/github-sync/github-sync-files.util';
import type { GithubBindingRow } from '@server/root/modules/github-sync/github-sync.data-access';

export const MAX_HANDOFF_JSON_BYTES = 2_000_000;

export function assertHandoffBinding(
  payload: Record<string, unknown>,
  binding: GithubBindingRow,
): void {
  if (
    payload.repositoryId !== binding.repository_id ||
    payload.repository !== binding.repository_full_name ||
    payload.branch !== binding.branch ||
    payload.rootPath !== binding.root_path
  ) {
    throw new ConflictException('GITHUB_PROJECT_BINDING_CHANGED');
  }
}

export function handoffPayloadFiles(
  payload: Record<string, unknown>,
): Map<string, string> {
  const value = payload.files;
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new BadRequestException('GITHUB_PLUGIN_HANDOFF_PAYLOAD_INVALID');
  }
  return pluginFiles(value as Record<string, unknown>);
}

export function handoffSyncBaseSha(
  payload: Record<string, unknown>,
): string | null {
  const value = payload.syncBaseSha;
  if (value === null) return null;
  if (typeof value === 'string' && /^[0-9a-f]{40}$/u.test(value)) return value;
  throw new BadRequestException('GITHUB_PLUGIN_HANDOFF_PAYLOAD_INVALID');
}

export function storedGithubManifest(binding: GithubBindingRow) {
  if (!binding.last_manifest_json?.formatVersion) return null;
  try {
    return parseGithubSyncManifest(JSON.stringify(binding.last_manifest_json));
  } catch {
    return null;
  }
}

export function pluginFiles(
  value: Record<string, unknown> | undefined,
): Map<string, string> {
  if (!value) throw new BadRequestException('GITHUB_PLUGIN_FILES_REQUIRED');
  const entries = Object.entries(value);
  if (entries.length > 2_000) {
    throw new BadRequestException('GITHUB_SYNC_TOO_MANY_FILES');
  }
  let totalBytes = 0;
  const files = new Map<string, string>();
  for (const [path, content] of entries) {
    if (typeof content !== 'string' || !path || path.includes('\0')) {
      throw new BadRequestException('GITHUB_PLUGIN_FILES_INVALID');
    }
    totalBytes += Buffer.byteLength(content, 'utf8');
    if (totalBytes > MAX_HANDOFF_JSON_BYTES) {
      throw new BadRequestException('GITHUB_PLUGIN_HANDOFF_TOO_LARGE');
    }
    files.set(path, content);
  }
  return files;
}
