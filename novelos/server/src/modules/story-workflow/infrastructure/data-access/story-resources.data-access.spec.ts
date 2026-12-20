import { StoryResourcesDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-resources.data-access';

describe('StoryResourcesDataAccess skill hydration boundary', () => {
  it('does not select instruction or schema bodies for the skill catalog', async () => {
    let selected = '';
    const query: Record<string, jest.Mock> = {};
    query.select = jest.fn((fields: string) => {
      selected = fields;
      return query;
    });
    query.eq = jest.fn(() => query);
    query.or = jest.fn(() => query);
    query.order = jest.fn(() => query);
    query.range = jest.fn().mockResolvedValue({ data: [], error: null });
    const client = { from: jest.fn(() => query) };
    const dataAccess = new StoryResourcesDataAccess({
      createServiceRoleClient: () => client,
    } as never);

    await dataAccess.listSkillCatalog('9ac4ffc2-a2a1-5735-9a5c-50ec8999e23f');

    expect(selected).toContain('retrieval_json');
    expect(selected).not.toContain('instruction_md');
    expect(selected).not.toContain('input_schema_json');
    expect(selected).not.toContain('output_schema_json');
  });

  it('gets one style directly instead of hydrating the full style catalog', async () => {
    const query = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      is: jest.fn().mockReturnThis(),
      or: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: { id: 'style-1', name: 'Style 1', instruction_md: 'body' },
        error: null,
      }),
    };
    const dataAccess = new StoryResourcesDataAccess({
      createServiceRoleClient: () => ({ from: () => query }),
    } as never);

    const row = await dataAccess.getStyle('project-1', 'style-1');

    expect(row?.id).toBe('style-1');
    expect(query.eq).toHaveBeenCalledWith('id', 'style-1');
    expect(query.maybeSingle).toHaveBeenCalledTimes(1);
  });
  it('persists and reads back a reference-only PROJECT style without conflicting scope columns', async () => {
    const projectId = '9ac4ffc2-a2a1-5735-9a5c-50ec8999e23f';
    const stored = {
      id: 'style-1',
      project_id: projectId,
      owner_user_id: null,
      resource_scope: 'PROJECT',
      name: 'Phong cách viết Phàm Nhân Tu Tiên',
      resource_kind: 'STYLE_PROFILE',
      metadata_json: { referenceOnly: true, activeForProject: false },
      avoid_contexts: ['AUTOMATIC_APPLICATION'],
    };
    const lookup = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
    };
    const write = {
      upsert: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      single: jest.fn().mockResolvedValue({ data: stored, error: null }),
    };
    const read = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      is: jest.fn().mockReturnThis(),
      or: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({ data: stored, error: null }),
    };
    const from = jest
      .fn()
      .mockReturnValueOnce(lookup)
      .mockReturnValueOnce(write)
      .mockReturnValueOnce(read);
    const dataAccess = new StoryResourcesDataAccess({
      createServiceRoleClient: () => ({ from }),
    } as never);

    const result = await dataAccess.createProjectStyle(projectId, {
      name: stored.name,
      summary: 'Chỉ để tham khảo',
      instructionMd: 'Không tự động sử dụng',
      tags: ['tham-khao'],
    });

    expect(write.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        project_id: projectId,
        resource_kind: 'STYLE_PROFILE',
        metadata_json: { referenceOnly: true, activeForProject: false },
        avoid_contexts: ['AUTOMATIC_APPLICATION'],
      }),
      { onConflict: 'project_id,source_key' },
    );
    const inserted = write.upsert.mock.calls[0][0];
    expect(inserted).not.toHaveProperty('owner_user_id');
    expect(inserted).not.toHaveProperty('resource_scope');
    expect(lookup.eq).toHaveBeenCalledWith('project_id', projectId);
    expect(lookup.eq).toHaveBeenCalledWith(
      'source_key',
      expect.stringContaining('author-style:'),
    );
    expect(read.eq).toHaveBeenCalledWith('id', stored.id);
    expect(result).toMatchObject(stored);
  });
});
