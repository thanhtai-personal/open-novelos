import { BadRequestException } from '@nestjs/common';
import { GptTaskDispatcherService } from '@server/root/modules/story-workflow/gpt-task-dispatcher.service';

describe('GptTaskDispatcherService', () => {
  const projectId = '9ac4ffc2-a2a1-5735-9a5c-50ec8999e23f';

  function setup() {
    const resources = {
      prepareToolset: jest.fn().mockResolvedValue({ recommendedSkills: [] }),
      searchStyles: jest.fn().mockResolvedValue({ styles: ['search'] }),
      listStyles: jest.fn().mockResolvedValue({ styles: ['list'] }),
      getStyle: jest.fn().mockResolvedValue({ id: 'style-1' }),
      getIdea: jest.fn().mockResolvedValue({
        id: 'idea-1',
        contentMd: 'part',
        nextContentOffset: 4,
      }),
      getMotif: jest.fn().mockResolvedValue({
        id: 'motif-1',
        descriptionMd: 'part',
        nextContentOffset: 4,
      }),
    };
    const referenceRetrieval = {
      retrieve: jest.fn().mockResolvedValue({ references: [] }),
    };
    const conceptBank = {
      review: jest.fn().mockResolvedValue({ candidates: ['packet'] }),
    };
    const styleData = {
      createProjectStyle: jest.fn().mockResolvedValue({
        id: 'style-2',
        project_id: projectId,
        name: 'Phong cách viết Phàm Nhân Tu Tiên',
        resource_scope: 'PROJECT',
        metadata_json: { referenceOnly: true },
      }),
      getStyle: jest.fn().mockResolvedValue({
        id: 'd0ad992f-0699-5ca5-8576-82b777d32583',
        instruction_md: 'a'.repeat(28_132),
      }),
    };
    return {
      resources,
      referenceRetrieval,
      conceptBank,
      styleData,
      service: new GptTaskDispatcherService(
        resources as never,
        referenceRetrieval as never,
        conceptBank as never,
        styleData as never,
      ),
    };
  }

  it('dispatches all resource preparation and style tasks through one endpoint contract', async () => {
    const { service, resources, referenceRetrieval } = setup();
    const writingPayload = {
      taskType: 'write_chapter',
      query: 'mountain duel',
    };

    await expect(
      service.dispatch(projectId, {
        type: 'PREPARE_WRITING_TOOLSET',
        payload: writingPayload,
      }),
    ).resolves.toEqual({
      recommendedSkills: [],
      referenceRetrieval: { references: [] },
    });
    await expect(
      service.dispatch(projectId, {
        type: 'RETRIEVE_STORY_REFERENCES',
        payload: writingPayload,
      }),
    ).resolves.toEqual({ references: [] });
    await expect(
      service.dispatch(projectId, {
        type: 'SEARCH_STORY_STYLES',
        payload: {
          query: 'restrained prose',
          kinds: ['STYLE_PROFILE'],
          limit: 4,
        },
      }),
    ).resolves.toEqual({ styles: ['search'] });
    await expect(
      service.dispatch(projectId, {
        type: 'LIST_STORY_STYLES',
        payload: { page: 2, pageSize: 10 },
      }),
    ).resolves.toEqual({ styles: ['list'] });
    await expect(
      service.dispatch(projectId, {
        type: 'GET_STORY_STYLE',
        payload: { id: 'style-1' },
      }),
    ).resolves.toEqual({ id: 'style-1' });

    expect(resources.prepareToolset).toHaveBeenCalledWith(
      projectId,
      writingPayload,
    );
    expect(referenceRetrieval.retrieve).toHaveBeenCalledTimes(2);
    expect(resources.searchStyles).toHaveBeenCalledWith(
      projectId,
      'restrained prose',
      ['STYLE_PROFILE'],
      4,
    );
    expect(resources.listStyles).toHaveBeenCalledWith(projectId, {
      page: 2,
      pageSize: 10,
    });
    expect(resources.getStyle).toHaveBeenCalledWith(projectId, 'style-1');
  });

  it('dispatches paged idea and motif reads to their project-scoped services', async () => {
    const { service, resources } = setup();
    await expect(
      service.dispatch(projectId, {
        type: 'GET_STORY_IDEA_PAGE',
        payload: { id: 'idea-1', contentOffset: 16000, maxChars: 8000 },
      }),
    ).resolves.toMatchObject({ nextContentOffset: 4 });
    await expect(
      service.dispatch(projectId, {
        type: 'GET_STORY_MOTIF_PAGE',
        payload: { id: 'motif-1', contentOffset: 12000, maxChars: 6000 },
      }),
    ).resolves.toMatchObject({ nextContentOffset: 4 });
    expect(resources.getIdea).toHaveBeenCalledWith(projectId, 'idea-1', {
      contentOffset: 16000,
      maxChars: 8000,
      expectedRevision: undefined,
    });
    expect(resources.getMotif).toHaveBeenCalledWith(projectId, 'motif-1', {
      contentOffset: 12000,
      maxChars: 6000,
      expectedRevision: undefined,
    });
  });

  it('creates a reference-only PROJECT style via the compatible task route', async () => {
    const { service, styleData } = setup();
    const payload = {
      name: 'Phong cách viết Phàm Nhân Tu Tiên',
      summary: 'Tài liệu tham khảo, không kích hoạt tự động.',
      instructionMd: 'Phân tích đặc điểm kể chuyện để tham khảo.',
      tags: ['tham-khao', 'tien-hiep'],
    };
    await expect(
      service.dispatch(projectId, {
        type: 'CREATE_PROJECT_STYLE',
        payload,
      }),
    ).resolves.toMatchObject({
      name: payload.name,
      resource_scope: 'PROJECT',
      metadata_json: { referenceOnly: true },
    });
    expect(styleData.createProjectStyle).toHaveBeenCalledWith(
      projectId,
      payload,
    );
  });

  it('accepts reference writing profiles substantially longer than the old 32768-character limit', async () => {
    const { service, styleData } = setup();
    const longInstructionMd =
      '# Example\\n' + 'Tài liệu tham khảo.\\n'.repeat(6_000);
    expect(longInstructionMd.length).toBeGreaterThan(32_768);
    const payload = {
      name: 'Phong cách viết Tru Tiên',
      summary: 'Tài liệu tham khảo dài',
      instructionMd: longInstructionMd,
      tags: ['tham-khao'],
    };
    await expect(
      service.dispatch(projectId, {
        type: 'CREATE_PROJECT_STYLE',
        payload,
      }),
    ).resolves.toMatchObject({ resource_scope: 'PROJECT' });
    expect(styleData.createProjectStyle).toHaveBeenCalledWith(
      projectId,
      payload,
    );
  });

  it('rejects invalid create-style requests without writing data', async () => {
    const { service, styleData } = setup();
    await expect(
      service.dispatch(projectId, {
        type: 'CREATE_PROJECT_STYLE',
        payload: { name: '', summary: '', instructionMd: '', tags: [] },
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(styleData.createProjectStyle).not.toHaveBeenCalled();
  });

  it('reads long project style text in bounded chunks without truncating the tail', async () => {
    const { service, styleData } = setup();
    const id = 'd0ad992f-0699-5ca5-8576-82b777d32583';
    const first = await service.dispatch(projectId, {
      type: 'GET_STORY_STYLE_CHUNK',
      payload: { id, offset: 0, maxChars: 10_000 },
    });
    const last = await service.dispatch(projectId, {
      type: 'GET_STORY_STYLE_CHUNK',
      payload: { id, offset: 20_000, maxChars: 10_000 },
    });
    expect(first).toMatchObject({
      totalChars: 28_132,
      nextOffset: 10_000,
      hasMore: true,
    });
    expect(last).toMatchObject({
      totalChars: 28_132,
      offset: 20_000,
      nextOffset: 28_132,
      hasMore: false,
    });
    expect((last as { contentMd: string }).contentMd).toHaveLength(8_132);
    expect(styleData.getStyle).toHaveBeenCalledWith(projectId, id);
  });

  it('rejects invalid style text ranges before loading any data', async () => {
    const { service, styleData } = setup();
    await expect(
      service.dispatch(projectId, {
        type: 'GET_STORY_STYLE_CHUNK',
        payload: { id: 'd0ad992f-0699-5ca5-8576-82b777d32583', offset: -1 },
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(styleData.getStyle).not.toHaveBeenCalled();
  });

  it('dispatches chapter concept-bank review through its validated task contract', async () => {
    const { service, conceptBank } = setup();
    const payload = {
      chapterId: 'd0ad992f-0699-5ca5-8576-82b777d32583',
      candidates: ['Hư Môn', 'Phủ Thế'],
    };

    await expect(
      service.dispatch(projectId, {
        type: 'REVIEW_CHAPTER_CONCEPT_BANK',
        payload,
      }),
    ).resolves.toEqual({ candidates: ['packet'] });

    expect(conceptBank.review).toHaveBeenCalledWith(projectId, payload);
  });

  it('rejects a payload that does not satisfy the selected task DTO', async () => {
    const { service } = setup();

    await expect(
      service.dispatch(projectId, {
        type: 'SEARCH_STORY_STYLES',
        payload: { query: 42 },
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects task names outside the registered handler keys', async () => {
    const { service } = setup();

    await expect(
      service.dispatch(projectId, {
        type: '__proto__' as never,
        payload: {},
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
