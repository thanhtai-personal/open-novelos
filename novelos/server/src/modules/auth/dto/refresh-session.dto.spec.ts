import { validate } from 'class-validator';
import { RefreshSessionDto } from '@server/root/modules/auth/dto/refresh-session.dto';

describe('RefreshSessionDto', () => {
  it('accepts an opaque 12-character Supabase refresh token', async () => {
    const dto = Object.assign(new RefreshSessionDto(), {
      refreshToken: 'abcdefghijkl',
    });

    expect(await validate(dto)).toEqual([]);
  });

  it('rejects an empty refresh token', async () => {
    const dto = Object.assign(new RefreshSessionDto(), { refreshToken: '' });

    expect(await validate(dto)).not.toEqual([]);
  });
});
