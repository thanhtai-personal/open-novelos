const PREFIX = '@@NOVEL_PROGRESS@@';

export function emitProgress(stage, message, meta = {}) {
  if (process.env.NOVEL_OS_PROGRESS !== '1') return;
  const payload = {
    stage: String(stage || 'running'),
    message: String(message || ''),
    at: new Date().toISOString(),
    ...(process.env.NOVEL_OS_AI_JOB_ID ? { jobId: process.env.NOVEL_OS_AI_JOB_ID } : {}),
    ...meta,
  };
  process.stderr.write(`${PREFIX}${JSON.stringify(payload)}\n`);
}
