export type StorageProviderId = string;

export type StorageProviderFamily = 'device' | 'platform' | 'hosted-cloud';

export interface StorageProviderDefinition {
  id: StorageProviderId;
  family: StorageProviderFamily;
  label: { vi: string; en: string };
  primarySource: boolean;
  syncWith: readonly StorageProviderId[];
  capabilities: {
    explicitPreview: boolean;
    bidirectionalSync: boolean;
    versionHistory: boolean;
    atomicBatch: boolean;
  };
}

export interface StorageProviderSyncAdapter<
  TPreviewInput = unknown,
  TPreview = unknown,
  TExecuteInput = unknown,
  TResult = unknown,
> {
  id: string;
  sourceProviderId: StorageProviderId;
  targetProviderId: StorageProviderId;
  preview(input: TPreviewInput): Promise<TPreview>;
  execute(input: TExecuteInput): Promise<TResult>;
}

export type StorageProviderRegistry<
  TAdapters extends Record<string, StorageProviderSyncAdapter>,
> = {
  getProvider(id: StorageProviderId): StorageProviderDefinition | undefined;
  listProviders(): StorageProviderDefinition[];
  getAdapter<TKey extends keyof TAdapters>(id: TKey): TAdapters[TKey] | undefined;
  listAdapters(): Array<TAdapters[keyof TAdapters]>;
};

export function createStorageProviderRegistry<
  const TAdapters extends Record<string, StorageProviderSyncAdapter>,
>(input: {
  providers?: readonly StorageProviderDefinition[];
  adapters: TAdapters;
}): StorageProviderRegistry<TAdapters>;
