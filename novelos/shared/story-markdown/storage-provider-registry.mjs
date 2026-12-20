export function createStorageProviderRegistry({ providers = [], adapters = {} } = {}) {
  const providersById = new Map();
  for (const provider of providers) {
    if (!provider?.id || typeof provider.id !== 'string') {
      throw new TypeError('storage provider requires a string id');
    }
    if (providersById.has(provider.id)) {
      throw new Error(`duplicate provider: ${provider.id}`);
    }
    providersById.set(provider.id, Object.freeze({ ...provider }));
  }

  const adaptersById = new Map();
  for (const [key, adapter] of Object.entries(adapters)) {
    if (!adapter?.id || adapter.id !== key) {
      throw new Error(`adapter key must match adapter id: ${key}`);
    }
    if (adaptersById.has(adapter.id)) {
      throw new Error(`duplicate storage sync adapter: ${adapter.id}`);
    }
    const source = providersById.get(adapter.sourceProviderId);
    const target = providersById.get(adapter.targetProviderId);
    if (!source || !target) {
      throw new Error(`sync adapter references an unregistered provider: ${adapter.id}`);
    }
    if (
      (Array.isArray(source.syncWith) && !source.syncWith.includes(target.id)) ||
      (Array.isArray(target.syncWith) && !target.syncWith.includes(source.id))
    ) {
      throw new Error(`sync adapter is not allowed by provider capabilities: ${adapter.id}`);
    }
    if (typeof adapter.preview !== 'function' || typeof adapter.execute !== 'function') {
      throw new TypeError(`sync adapter must implement preview and execute: ${adapter.id}`);
    }
    adaptersById.set(adapter.id, Object.freeze(adapter));
  }

  return Object.freeze({
    getProvider(id) {
      return providersById.get(id);
    },
    listProviders() {
      return [...providersById.values()];
    },
    getAdapter(id) {
      return adaptersById.get(id);
    },
    listAdapters() {
      return [...adaptersById.values()];
    },
  });
}
