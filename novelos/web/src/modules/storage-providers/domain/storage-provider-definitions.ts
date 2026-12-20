import type { StorageProviderDefinition } from "@story-markdown/storage-provider-registry.mjs";

export const STORAGE_PROVIDER_DEFINITIONS = [
  {
    id: "local",
    family: "device",
    label: { vi: "Local", en: "Local" },
    primarySource: true,
    syncWith: ["cloud"],
    capabilities: {
      explicitPreview: true,
      bidirectionalSync: true,
      versionHistory: true,
      atomicBatch: false,
    },
  },
  {
    id: "cloud",
    family: "platform",
    label: { vi: "Cloud", en: "Cloud" },
    primarySource: true,
    syncWith: ["local", "github", "notion"],
    capabilities: {
      explicitPreview: true,
      bidirectionalSync: true,
      versionHistory: true,
      atomicBatch: false,
    },
  },
  {
    id: "github",
    family: "hosted-cloud",
    label: { vi: "GitHub", en: "GitHub" },
    primarySource: false,
    syncWith: ["cloud"],
    capabilities: {
      explicitPreview: true,
      bidirectionalSync: true,
      versionHistory: true,
      atomicBatch: true,
    },
  },
  {
    id: "notion",
    family: "hosted-cloud",
    label: { vi: "Notion", en: "Notion" },
    primarySource: false,
    syncWith: ["cloud"],
    capabilities: {
      explicitPreview: true,
      bidirectionalSync: true,
      versionHistory: false,
      atomicBatch: false,
    },
  },
] as const satisfies readonly StorageProviderDefinition[];

export type RegisteredStorageProviderId =
  (typeof STORAGE_PROVIDER_DEFINITIONS)[number]["id"];

export function primaryStorageProviders() {
  return STORAGE_PROVIDER_DEFINITIONS.filter((provider) => provider.primarySource);
}
