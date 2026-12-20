import { ForbiddenException } from '@nestjs/common';
import { AuthorWorkspaceIdeasService } from '@server/root/modules/workspace-ideas/author-workspace-ideas.service';

describe('AuthorWorkspaceIdeasService', () => {
  const request = {} as never;

  it('scopes idea listing to the authenticated author', async () => {
    const auth = {
      requireAuthor: jest
        .fn()
        .mockResolvedValue({ id: 'author-1', role: 'editor' }),
    };
    const ideas = { listOwned: jest.fn().mockResolvedValue([]) };
    const service = new AuthorWorkspaceIdeasService(
      auth as never,
      ideas as never,
    );

    await service.list(request, {});

    expect(ideas.listOwned).toHaveBeenCalledWith('author-1', {
      status: undefined,
      type: undefined,
      includeArchive: false,
    });
  });

  it('creates an idea using the authenticated user as its owner', async () => {
    const auth = {
      requireAuthor: jest
        .fn()
        .mockResolvedValue({ id: 'author-1', role: 'editor' }),
    };
    const ideas = {
      createOwned: jest.fn().mockResolvedValue({ id: 'WIDEA-0001' }),
    };
    const service = new AuthorWorkspaceIdeasService(
      auth as never,
      ideas as never,
    );

    await service.create(request, {
      title: 'First idea',
      createdProjectId: 'someone-elses-project',
    });

    expect(ideas.createOwned).toHaveBeenCalledWith(
      { title: 'First idea' },
      'author-1',
    );
  });

  it('rejects access before querying ideas if the user is not an author', async () => {
    const auth = {
      requireAuthor: jest.fn().mockRejectedValue(new ForbiddenException()),
    };
    const ideas = { listOwned: jest.fn() };
    const service = new AuthorWorkspaceIdeasService(
      auth as never,
      ideas as never,
    );

    await expect(service.list(request, {})).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(ideas.listOwned).not.toHaveBeenCalled();
  });

  it('creates a Cloud project only from an idea owned by the authenticated author', async () => {
    const auth = {
      requireAuthor: jest
        .fn()
        .mockResolvedValue({ id: 'author-1', role: 'editor' }),
    };
    const ideas = {
      createProjectOwned: jest.fn().mockResolvedValue('project-1'),
    };
    const service = new AuthorWorkspaceIdeasService(
      auth as never,
      ideas as never,
    );

    await expect(
      service.createProjectFromIdea(request, 'WIDEA-0001'),
    ).resolves.toEqual({ id: 'project-1' });
    expect(ideas.createProjectOwned).toHaveBeenCalledWith(
      'WIDEA-0001',
      'author-1',
    );
  });
});
