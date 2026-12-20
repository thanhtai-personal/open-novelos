import { StoryPublicationService } from '@server/root/modules/stories/story-publication.service';

function publicationService() {
  const project = {
    id: 'project-1',
    slug: 'story',
    name: 'Story',
    owner_user_id: 'author-1',
  };
  const story = {
    id: 'story-1',
    project_id: project.id,
    slug: 'story',
    title: 'Story',
    summary: null,
    cover_url: null,
    status: 'published',
    is_public: true,
    show_ai_generated_label: false,
    ai_usage_percent: 0,
    public_published_at: null,
  };
  const storyQuery = {
    select: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    maybeSingle: jest.fn().mockResolvedValue({ data: story, error: null }),
  };
  const chapterQuery = {
    select: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    order: jest.fn().mockResolvedValue({ data: [], error: null }),
  };
  const rpc = jest.fn().mockResolvedValue({ data: {}, error: null });
  const client = {
    from: jest.fn((table: string) =>
      table === 'stories' ? storyQuery : chapterQuery,
    ),
    rpc,
  };
  const findWorkspaceProjectsByRef = jest.fn(
    ({ ownerUserId }: { ownerUserId?: string }) =>
      Promise.resolve(
        !ownerUserId || ownerUserId === project.owner_user_id ? [project] : [],
      ),
  );
  const service = new StoryPublicationService(
    {
      requireAuthor: jest.fn().mockResolvedValue({
        id: 'author-1',
        role: 'editor',
      }),
    } as never,
    { createServiceRoleClient: () => client } as never,
    {} as never,
    {} as never,
    { findWorkspaceProjectsByRef } as never,
  );
  return { service, rpc, findWorkspaceProjectsByRef };
}

describe('chapter publication reader source', () => {
  it('publishes a local author chapter through EDIT and PUBLIC in one RPC', async () => {
    const { service, rpc, findWorkspaceProjectsByRef } = publicationService();
    await service.publishChapters({} as never, 'story', {
      chapters: [{ number: 1, title: 'Chapter 1', content: 'Author prose' }],
    });

    expect(findWorkspaceProjectsByRef).toHaveBeenCalledWith({
      projectRef: 'story',
      ownerUserId: 'author-1',
      includeSyncId: false,
    });

    expect(rpc).toHaveBeenCalledWith(
      'publish_author_chapter_snapshots',
      expect.objectContaining({
        p_project_id: 'project-1',
        p_author_id: 'author-1',
        p_chapters: [
          { number: 1, title: 'Chapter 1', content: 'Author prose' },
        ],
      }),
    );
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it('migrates an explicit legacy Approved selection through EDIT before publication', async () => {
    const { service, rpc } = publicationService();
    await service.publishChapters({} as never, 'story', {
      chapters: [
        {
          number: 2,
          title: 'Chapter 2',
          content: 'Client copy must not become authoritative',
          documentId: 'd0ad992f-0699-5ca5-8576-82b777d32583',
          approvedVersionId: 'fcd857e9-5097-5b89-802e-e23bac131e63',
        },
      ],
    });

    expect(rpc).toHaveBeenCalledWith(
      'publish_author_chapter_snapshots',
      expect.objectContaining({
        p_chapters: [
          {
            documentId: 'd0ad992f-0699-5ca5-8576-82b777d32583',
            approvedVersionId: 'fcd857e9-5097-5b89-802e-e23bac131e63',
          },
        ],
      }),
    );
  });

  it('unpublishes the reader chapter and clears its active PUBLIC pointer together', async () => {
    const { service, rpc } = publicationService();
    await service.unpublishChapter({} as never, 'story', 3);

    expect(rpc).toHaveBeenCalledWith(
      'unpublish_author_chapter_public',
      expect.objectContaining({
        p_project_id: 'project-1',
        p_chapter_number: 3,
        p_author_id: 'author-1',
      }),
    );
  });
});
