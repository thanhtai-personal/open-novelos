import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  GITHUB_SYNC_MANIFEST_PATH,
  parseGithubSyncManifest,
  type GithubSyncManifest,
} from '@server/root/modules/github-sync/github-sync-files.util';

export function remoteGithubManifest(
  files: Map<string, string>,
  rootPath: string,
): GithubSyncManifest | null {
  const path = rootPath
    ? `${rootPath}/${GITHUB_SYNC_MANIFEST_PATH}`
    : GITHUB_SYNC_MANIFEST_PATH;
  const content = files.get(path);
  return content ? parseGithubSyncManifest(content) : null;
}

export function requiredGithubManifest(
  files: Map<string, string>,
  rootPath: string,
): GithubSyncManifest {
  const manifest = remoteGithubManifest(files, rootPath);
  if (!manifest) throw new BadRequestException('GITHUB_SYNC_MANIFEST_REQUIRED');
  return manifest;
}

export function assertGithubManifestProject(
  projectSyncId: string,
  manifest: GithubSyncManifest,
): void {
  if (manifest.projectSyncId !== projectSyncId) {
    throw new ConflictException('GITHUB_SYNC_PROJECT_MISMATCH');
  }
}
