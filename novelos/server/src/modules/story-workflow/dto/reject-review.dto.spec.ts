import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  RejectReasonCode,
  RejectReviewDto,
} from '@server/root/modules/story-workflow/dto/reject-review.dto';

describe('RejectReviewDto', () => {
  it('requires a structured rejection reason', async () => {
    const errors = await validate(plainToInstance(RejectReviewDto, {}));
    expect(errors.some((error) => error.property === 'reasonCode')).toBe(true);
  });

  it('accepts author direction changes without forcing resource blame', async () => {
    const input = plainToInstance(RejectReviewDto, {
      reasonCode: RejectReasonCode.AUTHOR_DIRECTION_CHANGE,
      reasonText: 'Đổi hướng arc sau khi xem lại đại cương.',
      resourceFeedback: [],
    });
    expect(await validate(input)).toEqual([]);
  });

  it('validates explicit resource attribution independently', async () => {
    const input = plainToInstance(RejectReviewDto, {
      reasonCode: RejectReasonCode.RESOURCE_MISMATCH,
      resourceFeedback: [
        { resourceType: 'SKILL', resourceId: '', effect: 'NEGATIVE' },
      ],
    });
    const errors = await validate(input);
    expect(errors.some((error) => error.property === 'resourceFeedback')).toBe(
      true,
    );
  });
});
