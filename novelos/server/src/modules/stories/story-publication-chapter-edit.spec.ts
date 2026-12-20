import { StoryPublicationService } from '@server/root/modules/stories/story-publication.service';

function setup(ownerId = 'author-1', actorId = 'author-1') {
  const projectQuery = {
    select: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    maybeSingle: jest.fn().mockResolvedValue({
      data: {
        id: 'project-1',
        slug: 'story',
        owner_user_id: ownerId,
      },
      error: null,
    }),
  };
  const rpc = jest.fn().mockResolvedValue({
    data: { versionId: 'version-2' },
    error: null,
  });
  const chapterQuery = {
    select: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    is: jest.fn().mockReturnThis(),
    order: jest.fn().mockReturnThis(),
    range: jest.fn().mockResolvedValue({
      data: [
        {
          id: 'raw-owner',
          title: 'Chapter 1',
          metadata_json: { chapterNumber: 1 },
          current_raw_version_id: 'raw-v1',
          current_edit_version_id: null,
          current_public_version_id: null,
        },
      ],
      count: 1,
      error: null,
    }),
  };
  const service = new StoryPublicationService(
    {
      requireAuthor: jest.fn().mockResolvedValue({
        id: actorId,
        role: 'author',
      }),
    } as never,
    {
      createServiceRoleClient: () => ({
        from: (table: string) =>
          table === 'projects' ? projectQuery : chapterQuery,
        rpc,
      }),
    } as never,
  );
  return { service, rpc, chapterQuery };
}

describe('StoryPublicationService chapter EDIT lifecycle', () => {
  it('lists RAW-only Cloud chapters without requiring a workspace sync id', async () => {
    const { service, chapterQuery } = setup();
    await expect(
      service.listCloudChapterOwners({} as never, 'story', '1'),
    ).resolves.toMatchObject({
      total: 1,
      chapters: [
        {
          documentId: 'raw-owner',
          chapterNumber: 1,
          rawVersionId: 'raw-v1',
          activePublicVersionId: null,
        },
      ],
    });
    expect(chapterQuery.range).toHaveBeenCalledWith(0, 29);
  });

  it('routes create, save, publish, and activation to distinct author-only transactions', async () => {
    const { service, rpc } = setup();
    const request = {} as never;

    await service.createChapterEdit(request, 'story', 'chapter-owner', {
      sourceVersionId: 'raw-v1',
    });
    await service.saveChapterEdit(request, 'story', 'edit-v1', {
      contentMd: 'Revised prose',
      expectedUpdatedAt: '2026-10-16T00:00:00.000Z',
    });
    await service.publishChapterEdit(request, 'story', 'chapter-owner', {
      editVersionId: 'edit-v1',
    });
    await service.activateChapterPublic(request, 'story', 'chapter-owner', {
      publicVersionId: 'public-v1',
    });

    expect(rpc.mock.calls).toEqual([
      [
        'create_author_chapter_edit',
        expect.objectContaining({
          p_project_id: 'project-1',
          p_document_id: 'chapter-owner',
          p_source_version_id: 'raw-v1',
          p_author_id: 'author-1',
        }),
      ],
      [
        'save_author_chapter_edit',
        expect.objectContaining({
          p_project_id: 'project-1',
          p_edit_version_id: 'edit-v1',
          p_content_md: 'Revised prose',
          p_expected_updated_at: '2026-10-16T00:00:00.000Z',
        }),
      ],
      [
        'publish_author_chapter_edit',
        expect.objectContaining({
          p_project_id: 'project-1',
          p_document_id: 'chapter-owner',
          p_edit_version_id: 'edit-v1',
          p_author_id: 'author-1',
        }),
      ],
      [
        'activate_author_chapter_public',
        expect.objectContaining({
          p_project_id: 'project-1',
          p_document_id: 'chapter-owner',
          p_public_version_id: 'public-v1',
          p_author_id: 'author-1',
        }),
      ],
    ]);
  });

  it('keeps author ACTIVE selection separate from PUBLIC activation', async () => {
    const { service, rpc } = setup();
    await service.activateChapterAuthorView({} as never, 'story', 'chapter-owner', {
      versionId: 'cf7b0c4f-4073-5ef0-8f7d-1d9e81af3475',
    });
    expect(rpc).toHaveBeenCalledWith('select_author_chapter_view_version',
      expect.objectContaining({ p_document_id: 'chapter-owner',
        p_version_id: 'cf7b0c4f-4073-5ef0-8f7d-1d9e81af3475' }));
  });
  it('rejects publication by an author outside the project', async () => {
    const { service, rpc } = setup('owner-1', 'other-author');
    await expect(
      service.publishChapterEdit({} as never, 'story', 'chapter-owner', {
        editVersionId: 'edit-v1',
      }),
    ).rejects.toThrow('Project access denied');
    expect(rpc).not.toHaveBeenCalled();
  });
});
