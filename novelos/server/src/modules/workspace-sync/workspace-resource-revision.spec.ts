import { ConflictException } from '@nestjs/common';
import { WorkspaceResourcesDataAccess } from '@server/root/modules/workspace-sync/infrastructure/data-access/workspace-resources.data-access';
import { WorkspaceSkillsDataAccess } from '@server/root/modules/workspace-sync/infrastructure/data-access/workspace-skills.data-access';

describe('Workspace resource optimistic concurrency', () => {
  it.each(['syncIdea', 'syncMotif'] as const)(
    '%s treats omitted expectedRevision as create-only',
    async (method) => {
      const query = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({
          data: { id: 'existing', sync_revision: 5 },
          error: null,
        }),
        update: jest.fn(),
      };
      const access = new WorkspaceResourcesDataAccess({
        createServiceRoleClient: () => ({ from: () => query }),
      } as never);
      await expect(
        access[method]({
          projectId: 'project',
          authorId: 'owner',
          syncId: 'record',
          title: 'Title',
          sourceRef: 'ideas/source.md',
          status: 'ACTIVE',
          contentMd: 'new',
          contentJson: null,
        }),
      ).rejects.toThrow(ConflictException);
      expect(query.update).not.toHaveBeenCalled();
    },
  );

  it('reuses the canonical Idea ID instead of inserting a path-key duplicate', async () => {
    const updates: Array<Record<string, unknown>> = [];
    const inserts: Array<Record<string, unknown>> = [];
    const query = resourceQuery({
      canonicalRow: { id: 'canonical-row', sync_revision: 4 },
      updates,
      inserts,
    });
    const access = new WorkspaceResourcesDataAccess({
      createServiceRoleClient: () => ({ from: () => query() }),
    } as never);

    const result = await access.syncIdea({
      projectId: 'project',
      authorId: 'owner',
      syncId: 'local-sync-id',
      title: 'Canonical idea',
      sourceRef: 'ideas/items/IDEA-0007_test.md',
      status: 'CONSIDERED',
      contentMd: '# IDEA-0007 — Canonical idea',
      contentJson: {
        canonicalId: 'IDEA-0007',
        sourceStatus: 'CANDIDATE',
        creativeScope: 'SCENE',
        priority: 'HIGH',
        tags: ['hook'],
        ownerLinks: ['canon/05-dan-y/010.md'],
      },
    });

    expect(result).toEqual({ id: 'canonical-row', sync_revision: 5 });
    expect(inserts).toHaveLength(0);
    expect(updates).toEqual([
      expect.objectContaining({
        sync_id: 'local-sync-id',
        source_key: 'IDEA-0007',
        priority: 'HIGH',
        creative_scope: 'SCENE',
        tags: ['hook'],
        source: 'MARKDOWN_LIBRARY',
      }),
    ]);
  });

  it('reuses the canonical Motif ID and preserves graph metadata', async () => {
    const updates: Array<Record<string, unknown>> = [];
    const inserts: Array<Record<string, unknown>> = [];
    const query = resourceQuery({
      canonicalRow: { id: 'canonical-motif', sync_revision: 2 },
      updates,
      inserts,
    });
    const access = new WorkspaceResourcesDataAccess({
      createServiceRoleClient: () => ({ from: () => query() }),
    } as never);

    await access.syncMotif({
      projectId: 'project',
      authorId: 'owner',
      syncId: 'local-motif-sync',
      title: 'Motif',
      sourceRef: 'motifs/MOTIF-001.md',
      status: 'ACTIVE',
      contentMd: '# Motif',
      contentJson: {
        canonicalId: 'MOTIF-001',
        category: 'FORESHADOWING',
        compatibleMotifs: ['MOTIF-002'],
        conflictingMotifs: ['MOTIF-009'],
        repetitionFamily: 'hidden-cost',
      },
    });

    expect(inserts).toHaveLength(0);
    expect(updates).toEqual([
      expect.objectContaining({
        sync_id: 'local-motif-sync',
        source_key: 'MOTIF-001',
        compatible_motifs: ['MOTIF-002'],
        conflicting_motifs: ['MOTIF-009'],
        repetition_family: 'hidden-cost',
      }),
    ]);
  });

  it('sends one validated project SKILL bundle through the transactional RPC', async () => {
    const rpc = jest.fn().mockResolvedValue({
      data: { id: 'skill-v1', revision: 1 },
      error: null,
    });
    const access = new WorkspaceSkillsDataAccess({
      createServiceRoleClient: () => ({ rpc }),
    } as never);
    const index = {
      schemaVersion: '1.0',
      name: 'quiet-dialogue',
      indexing: {
        category: 'SCENE_WRITING',
        keywords: ['dialogue'],
        triggerPhrases: ['quiet dialogue'],
        negativeTriggers: [],
        taskTypes: ['write_chapter'],
        writingFacets: ['relationship'],
      },
    };

    await access.sync({
      projectId: 'project',
      authorId: 'owner',
      syncId: 'sync-id',
      title: 'quiet-dialogue',
      sourceRef: 'skills/quiet-dialogue/SKILL.md',
      status: 'ACTIVE',
      contentMd:
        '---\nname: quiet-dialogue\ndescription: Quiet dialogue guidance.\n---\n\n# Quiet dialogue\n',
      contentJson: index,
    });

    expect(rpc).toHaveBeenCalledWith(
      'sync_project_skill_from_author',
      expect.objectContaining({
        p_project_id: 'project',
        p_slug: 'quiet-dialogue',
        p_source_ref: 'skills/quiet-dialogue/SKILL.md',
        p_retrieval_json: index,
      }),
    );
  });

  it('hydrates only the newest skill body for each sync identity', async () => {
    const metadataQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      in: jest.fn().mockReturnThis(),
      order: jest.fn().mockReturnThis(),
      range: jest.fn().mockResolvedValue({
        data: [
          { id: 'new', sync_id: 'skill-sync', version: 2, status: 'ACTIVE' },
          { id: 'old', sync_id: 'skill-sync', version: 1, status: 'ARCHIVED' },
        ],
        error: null,
      }),
      returns: jest.fn().mockResolvedValue({
        data: [
          {
            id: 'new',
            sync_id: 'skill-sync',
            version: 2,
            status: 'ACTIVE',
            instruction_md: 'new body',
          },
          {
            id: 'old',
            sync_id: 'skill-sync',
            version: 1,
            status: 'ARCHIVED',
            instruction_md: 'old body',
          },
        ],
        error: null,
      }),
    };
    const bodyQuery = {
      select: jest.fn().mockReturnThis(),
      in: jest.fn().mockResolvedValue({
        data: [
          {
            id: 'new',
            instruction_md: 'new body',
            sync_content_md: '# new',
            retrieval_json: {},
          },
        ],
        error: null,
      }),
    };
    const from = jest
      .fn()
      .mockReturnValueOnce(metadataQuery)
      .mockReturnValueOnce(bodyQuery);
    const access = new WorkspaceSkillsDataAccess({
      createServiceRoleClient: () => ({ from }),
    } as never);

    const rows = await access.list('project');

    expect(metadataQuery.select.mock.calls[0][0]).not.toContain(
      'instruction_md',
    );
    expect(bodyQuery.in).toHaveBeenCalledWith('id', ['new']);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: 'new', instruction_md: 'new body' });
  });

  it('never accepts a system skill path as a project sync destination', async () => {
    const rpc = jest.fn();
    const access = new WorkspaceSkillsDataAccess({
      createServiceRoleClient: () => ({ rpc }),
    } as never);

    await expect(
      access.sync({
        projectId: 'project',
        authorId: 'owner',
        syncId: 'sync-id',
        title: 'system-skill',
        sourceRef: '@novelos/skills/system-skill/SKILL.md',
        status: 'ACTIVE',
        contentMd:
          '---\nname: system-skill\ndescription: Unsafe.\n---\n\n# Unsafe\n',
        contentJson: { name: 'system-skill', indexing: { category: 'STYLE' } },
      }),
    ).rejects.toThrow(ConflictException);
    expect(rpc).not.toHaveBeenCalled();
  });
});

function resourceQuery(input: {
  canonicalRow: { id: string; sync_revision: number };
  updates: Array<Record<string, unknown>>;
  inserts: Array<Record<string, unknown>>;
}) {
  return () => {
    let operation = 'lookup';
    let lookupField = '';
    const query = {
      select() {
        return query;
      },
      eq(field: string) {
        if (field === 'sync_id' || field === 'source_key') lookupField = field;
        return query;
      },
      update(payload: Record<string, unknown>) {
        operation = 'update';
        input.updates.push(payload);
        return query;
      },
      insert(payload: Record<string, unknown>) {
        operation = 'insert';
        input.inserts.push(payload);
        return query;
      },
      maybeSingle() {
        if (operation === 'update') {
          return Promise.resolve({
            data: { id: input.canonicalRow.id, sync_revision: 5 },
            error: null,
          });
        }
        return Promise.resolve({
          data: lookupField === 'source_key' ? input.canonicalRow : null,
          error: null,
        });
      },
      single() {
        return Promise.resolve({
          data: { id: 'inserted', sync_revision: 1 },
          error: null,
        });
      },
    };
    return query;
  };
}
