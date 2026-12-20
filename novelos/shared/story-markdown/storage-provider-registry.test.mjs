import test from 'node:test';
import assert from 'node:assert/strict';
import { createStorageProviderRegistry } from './storage-provider-registry.mjs';

const providers = [
  { id: 'local', family: 'device', label: { vi: 'Local', en: 'Local' } },
  { id: 'cloud', family: 'platform', label: { vi: 'Cloud', en: 'Cloud' } },
  { id: 'notion', family: 'hosted-cloud', label: { vi: 'Notion', en: 'Notion' }, syncWith: [] },
];

test('registry resolves active providers and pair adapters without making planned hosts active', () => {
  const adapter = {
    id: 'local-cloud',
    sourceProviderId: 'local',
    targetProviderId: 'cloud',
    preview: async () => 'preview',
    execute: async () => 'done',
  };
  const registry = createStorageProviderRegistry({
    providers,
    adapters: { 'local-cloud': adapter },
  });

  assert.equal(registry.getProvider('notion')?.id, 'notion');
  assert.equal(registry.getAdapter('local-cloud'), adapter);
  assert.deepEqual(registry.listAdapters().map((item) => item.id), ['local-cloud']);
  assert.equal(registry.getAdapter('cloud-notion'), undefined);
});

test('registry rejects duplicate provider IDs', () => {
  assert.throws(
    () => createStorageProviderRegistry({ providers: [providers[0], providers[0]], adapters: {} }),
    /duplicate provider/u,
  );
});

test('registry rejects adapters whose endpoints are not registered', () => {
  assert.throws(
    () => createStorageProviderRegistry({
      providers,
      adapters: {
        'cloud-notion': {
          id: 'cloud-notion',
          sourceProviderId: 'cloud',
          targetProviderId: 'notion-api',
          preview: async () => null,
          execute: async () => null,
        },
      },
    }),
    /unregistered provider/u,
  );
});

test('registry rejects a pair not declared by both provider capabilities', () => {
  assert.throws(
    () => createStorageProviderRegistry({
      providers,
      adapters: {
        'cloud-notion': {
          id: 'cloud-notion',
          sourceProviderId: 'cloud',
          targetProviderId: 'notion',
          preview: async () => null,
          execute: async () => null,
        },
      },
    }),
    /not allowed by provider capabilities/u,
  );
});
