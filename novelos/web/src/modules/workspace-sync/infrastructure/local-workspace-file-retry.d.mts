export interface StaleFileSystemRetryOptions {
  attempts?: number;
  wait?: (attempt: number) => Promise<void>;
}

export declare function isStaleFileSystemStateError(error: unknown): boolean;

export declare function retryStaleFileSystemOperation<T>(
  operation: () => Promise<T>,
  options?: StaleFileSystemRetryOptions,
): Promise<T>;
