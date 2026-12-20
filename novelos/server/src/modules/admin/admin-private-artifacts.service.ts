import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const PRIVATE_ARTIFACTS = {
  'author-skills': {
    fileName: 'novelos-author-skills.zip',
    contentType: 'application/zip',
  },
  'author-claude-plugin': {
    fileName: 'novelos-author-claude-plugin.zip',
    contentType: 'application/zip',
  },
  'author-grok-skill': {
    fileName: 'novelos-author-grok-skill.zip',
    contentType: 'application/zip',
  },
} as const;

export type PrivateArtifact = {
  bytes: Buffer;
  contentType: string;
  fileName: string;
};

@Injectable()
export class AdminPrivateArtifactsService {
  constructor(
    @Optional()
    private readonly artifactsDir: string = join(
      __dirname,
      'private-artifacts',
    ),
  ) {}

  async get(id: string): Promise<PrivateArtifact> {
    const artifact = PRIVATE_ARTIFACTS[id as keyof typeof PRIVATE_ARTIFACTS];
    if (!artifact) throw new NotFoundException('Private artifact not found');

    return {
      ...artifact,
      bytes: await readFile(join(this.artifactsDir, artifact.fileName)),
    };
  }
}
