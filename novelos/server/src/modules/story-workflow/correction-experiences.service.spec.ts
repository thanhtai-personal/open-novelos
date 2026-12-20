import { BadRequestException, NotFoundException } from '@nestjs/common';
import { CorrectionExperiencesController } from '@server/root/modules/story-workflow/correction-experiences.controller';
import { CorrectionExperiencesService } from '@server/root/modules/story-workflow/correction-experiences.service';
import { CorrectionCaptureStatus } from '@server/root/modules/story-workflow/dto/capture-correction-experience.dto';

const captureDto = {
  requestId: 'author:request-1',
  taskType: 'prose_revise',
  documentKind: 'CHAPTER_PROSE',
  sourceRef: 'chapters/chapter-0001.md',
  provider: 'ollama',
  model: 'qwen3',
  authorPrompt: 'Sửa giọng kể đoạn này.',
  analysis: {
    summary: 'Giọng kể thiếu nhất quán.',
    issueTypes: ['VOICE'],
    lessons: ['Giữ điểm nhìn ổn định trong cùng một cảnh.'],
  },
  changeSet: [
    {
      type: 'VOICE',
      location: 'đoạn 1',
      before: 'Hắn nhìn thấy.',
      after: 'Ta nhìn thấy.',
      reason: 'Khớp ngôi kể.',
    },
  ],
  captureStatus: CorrectionCaptureStatus.CAPTURED,
  isTruncated: false,
  failureCode: null,
};

function createSubject() {
  const auth = {
    requireAuthor: jest
      .fn()
      .mockResolvedValue({ id: 'author-id', role: 'editor' }),
  };
  const projects = {
    resolveForUser: jest.fn().mockResolvedValue({ id: 'project-id' }),
  };
  const data = {
    upsert: jest.fn().mockResolvedValue({
      id: 'experience-id',
      requestId: captureDto.requestId,
      captureStatus: captureDto.captureStatus,
      updatedAt: '2026-09-20T00:00:00.000Z',
    }),
  };
  const learning = { isEnabled: jest.fn().mockResolvedValue(true) };
  return {
    auth,
    projects,
    data,
    learning,
    service: new CorrectionExperiencesService(
      auth as never,
      projects as never,
      data as never,
      learning as never,
    ),
  };
}

describe('CorrectionExperiencesService', () => {
  it('derives author and resolved project instead of trusting payload identity', async () => {
    const { service, auth, projects, data } = createSubject();
    const request = {} as never;

    await service.capture(request, 'project-id', captureDto);

    expect(auth.requireAuthor).toHaveBeenCalledWith(request);
    expect(projects.resolveForUser).toHaveBeenCalledWith(
      'author-id',
      'project-id',
      false,
    );
    expect(data.upsert).toHaveBeenCalledTimes(1);
    expect(data.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: 'project-id',
        authorUserId: 'author-id',
        requestId: captureDto.requestId,
      }),
    );
  });

  it('fails inaccessible projects before writing private experience data', async () => {
    const { service, projects, data } = createSubject();
    projects.resolveForUser.mockRejectedValue(new NotFoundException());

    await expect(
      service.capture({} as never, 'missing-project', captureDto),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(data.upsert).not.toHaveBeenCalled();
  });

  it('acknowledges but does not persist captures when the project opted out', async () => {
    const { service, data, learning } = createSubject();
    learning.isEnabled.mockResolvedValue(false);

    const result = await service.capture({} as never, 'project-id', captureDto);

    expect(result).toMatchObject({ skipped: true, reason: 'AUTHOR_OPTED_OUT' });
    expect(data.upsert).not.toHaveBeenCalled();
  });

  it('does not expose an author list method', () => {
    expect(
      (
        CorrectionExperiencesController.prototype as unknown as {
          list?: unknown;
        }
      ).list,
    ).toBeUndefined();
  });

  it.each([
    [
      'analysis',
      {
        ...captureDto,
        analysis: {
          summary: '界'.repeat(4_000),
          issueTypes: Array.from({ length: 20 }, () => '界'.repeat(100)),
          lessons: Array.from({ length: 20 }, () => '界'.repeat(1_000)),
        },
      },
    ],
    [
      'change set',
      {
        ...captureDto,
        changeSet: Array.from({ length: 50 }, () => ({
          type: 'VOICE',
          location: '界'.repeat(2_000),
          before: '界'.repeat(4_000),
          after: '界'.repeat(4_000),
          reason: '界'.repeat(2_000),
        })),
      },
    ],
  ])('rejects an oversized serialized %s', async (_label, dto) => {
    const { service, data } = createSubject();
    await expect(
      service.capture({} as never, 'project-id', dto),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(data.upsert).not.toHaveBeenCalled();
  });
});
