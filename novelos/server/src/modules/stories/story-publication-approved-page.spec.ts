import { NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { StoryPublicationService } from '@server/root/modules/stories/story-publication.service';
import { PublicChapterSnapshotDto } from '@server/root/modules/stories/dto/public-chapter-snapshot.dto';

function fixture(owner = 'qa-editor', user = 'qa-editor') {
  const project = {
    id: 'qa-project',
    owner_user_id: owner,
    slug: 'qa-sandbox',
    name: 'QA sandbox',
  };
  const pageRows = [
    {
      id: 'doc-1',
      title: 'QA chapter 1',
      metadata_json: { chapterNumber: 1 },
      current_approved_version_id: 'approved-1',
    },
    {
      id: 'doc-2',
      title: 'QA chapter 2',
      metadata_json: { chapterNumber: 2 },
      current_approved_version_id: 'approved-2',
    },
  ];
  const chapterLookup = {
    select: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    is: jest.fn().mockReturnThis(),
    not: jest.fn().mockReturnThis(),
    order: jest.fn().mockReturnThis(),
    range: jest
      .fn()
      .mockResolvedValue({ data: pageRows, count: 62, error: null }),
  };
  const from = jest.fn(() => chapterLookup);
  const findWorkspaceProjectsByRef = jest.fn(
    ({ ownerUserId }: { ownerUserId?: string }) =>
      Promise.resolve(!ownerUserId || ownerUserId === owner ? [project] : []),
  );
  const service = new StoryPublicationService(
    {
      requireAuthor: jest.fn().mockResolvedValue({ id: user, role: 'editor' }),
    } as never,
    { createServiceRoleClient: jest.fn().mockReturnValue({ from }) } as never,
    {} as never,
    {} as never,
    { findWorkspaceProjectsByRef } as never,
  );
  return { service, from, chapterLookup, findWorkspaceProjectsByRef };
}

describe('PERF-02 approved chapter metadata pages', () => {
  it('paginates in SQL and returns only approved pointers, never Markdown', async () => {
    const { service, from, chapterLookup } = fixture();
    const page = await service.listApprovedChapterPage(
      {} as never,
      'qa-sandbox',
      '2',
    );
    expect(from).toHaveBeenCalledWith('story_documents');
    expect(chapterLookup.select).toHaveBeenCalledWith(
      'id,title,metadata_json,current_approved_version_id',
      { count: 'exact' },
    );
    expect(chapterLookup.not).toHaveBeenCalledWith(
      'current_approved_version_id',
      'is',
      null,
    );
    expect(chapterLookup.range).toHaveBeenCalledWith(30, 59);
    expect(page.total).toBe(62);
    expect(page.chapters).toHaveLength(2);
    expect(page.chapters[0]).toMatchObject({
      documentId: 'doc-1',
      approvedVersionId: 'approved-1',
      number: 1,
    });
    expect(JSON.stringify(page)).not.toMatch(
      /content_md|contentMd|content_json|contentJson/u,
    );
  });

  it("denies access to someone else's QA project before listing chapters", async () => {
    const { service, from, findWorkspaceProjectsByRef } = fixture(
      'owner-other',
      'qa-editor',
    );
    // Owner-filtered lookup hides the project entirely: 404, no existence leak.
    await expect(
      service.listApprovedChapterPage({} as never, 'qa-sandbox'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(findWorkspaceProjectsByRef).toHaveBeenCalledWith({
      projectRef: 'qa-sandbox',
      ownerUserId: 'qa-editor',
      includeSyncId: false,
    });
    expect(from).not.toHaveBeenCalledWith('story_documents');
  });

  it('accepts Cloud version references without prose but still requires local prose', () => {
    const cloud = plainToInstance(PublicChapterSnapshotDto, {
      number: 1,
      title: 'QA chapter',
      documentId: 'd0ad992f-0699-5ca5-8576-82b777d32583',
      approvedVersionId: 'fcd857e9-5097-5b89-802e-e23bac131e63',
    });
    const local = plainToInstance(PublicChapterSnapshotDto, {
      number: 1,
      title: 'QA chapter',
    });
    expect(validateSync(cloud)).toHaveLength(0);
    expect(
      validateSync(local).some((issue) => issue.property === 'content'),
    ).toBe(true);
  });
});
