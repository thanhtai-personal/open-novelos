const DEFAULT_ATTEMPTS = 3;
const DEFAULT_RETRY_DELAY_MS = 15;

export function isStaleFileSystemStateError(error) {
  return error instanceof DOMException && error.name === "InvalidStateError";
}

export async function retryStaleFileSystemOperation(
  operation,
  options = {},
) {
  const attempts = normalizeAttempts(options.attempts);
  const wait = options.wait ?? defaultWait;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (!isStaleFileSystemStateError(error) || attempt === attempts) {
        throw error;
      }
      await wait(attempt);
    }
  }

  throw new Error("Không thể hoàn tất thao tác filesystem.");
}

function normalizeAttempts(value) {
  const attempts = Number(value ?? DEFAULT_ATTEMPTS);
  return Number.isInteger(attempts) && attempts > 0
    ? attempts
    : DEFAULT_ATTEMPTS;
}

function defaultWait(attempt) {
  return new Promise((resolve) => {
    setTimeout(resolve, DEFAULT_RETRY_DELAY_MS * attempt);
  });
}
