import { createHash } from 'node:crypto';

/** A refresh keeps its Supabase session ID, so one record blocks every access JWT from that session. */
export function sessionFingerprint(accessToken: string): string {
  let identity = accessToken;
  try {
    const payload = JSON.parse(
      Buffer.from(accessToken.split('.')[1] ?? '', 'base64url').toString(
        'utf8',
      ),
    ) as Record<string, unknown>;
    if (
      typeof payload.session_id === 'string' &&
      payload.session_id.length > 0
    ) {
      identity = `session:${payload.session_id}`;
    }
  } catch {
    // Legacy tokens without a session claim are blocked by their exact JWT.
  }
  return createHash('sha256').update(identity).digest('hex');
}
