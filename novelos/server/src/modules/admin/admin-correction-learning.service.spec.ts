import { ForbiddenException } from '@nestjs/common';
import { validate } from 'class-validator';
import { AdminCorrectionLearningService } from '@server/root/modules/admin/admin-correction-learning.service';
import { AdminCorrectionExperienceQueryDto } from '@server/root/modules/admin/dto/admin-correction-experience-query.dto';
import { CorrectionCaptureStatus } from '@server/root/modules/story-workflow/dto/capture-correction-experience.dto';

function createSubject() {
  const auth = {
    requireAdmin: jest
      .fn()
      .mockResolvedValue({ id: 'admin-id', role: 'admin' }),
  };
  const data = {
    listExperiences: jest.fn().mockResolvedValue({ items: [], total: 0 }),
    getExperience: jest.fn().mockResolvedValue({ id: 'experience-id' }),
  };
  return {
    auth,
    data,
    service: new AdminCorrectionLearningService(auth as never, data as never),
  };
}

describe('AdminCorrectionLearningService', () => {
  it('authorizes before forwarding every catalog filter', async () => {
    const { service, auth, data } = createSubject();
    const filters = {
      projectId: '8245f313-3792-5f62-b2dd-6cd1e3b595ec',
      authorUserId: '4b79455a-4b53-544c-aec3-2455fea0bfe0',
      captureStatus: CorrectionCaptureStatus.CAPTURED,
      issueType: 'VOICE',
      provider: 'ollama',
      model: 'qwen3',
      createdFrom: '2026-09-01T00:00:00.000Z',
      createdTo: '2026-09-20T23:59:59.999Z',
      page: 2,
      pageSize: 100,
    };

    await service.list({} as never, filters);

    expect(auth.requireAdmin).toHaveBeenCalledTimes(1);
    expect(data.listExperiences).toHaveBeenCalledWith(filters);
    expect(auth.requireAdmin.mock.invocationCallOrder[0]).toBeLessThan(
      data.listExperiences.mock.invocationCallOrder[0],
    );
  });

  it('does not read the private catalog when admin authorization fails', async () => {
    const { service, auth, data } = createSubject();
    auth.requireAdmin.mockRejectedValue(new ForbiddenException());

    await expect(service.list({} as never, {})).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(data.listExperiences).not.toHaveBeenCalled();
  });

  it('enforces a hard page size maximum of 100', async () => {
    const invalid = Object.assign(new AdminCorrectionExperienceQueryDto(), {
      pageSize: 101,
    });
    const valid = Object.assign(new AdminCorrectionExperienceQueryDto(), {
      pageSize: 100,
    });

    await expect(validate(invalid)).resolves.not.toHaveLength(0);
    await expect(validate(valid)).resolves.toHaveLength(0);
  });
});
