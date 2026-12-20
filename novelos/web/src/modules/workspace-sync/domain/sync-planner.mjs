const ACTIONS = [
  'CREATE_LOCAL',
  'CREATE_CLOUD',
  'DELETE_LOCAL',
  'DELETE_CLOUD',
  'UPDATE_LOCAL',
  'UPDATE_CLOUD',
  'CONFLICT',
  'NOOP',
  'SKIP',
];

export function buildSyncPlan({
  direction,
  localRecords,
  cloudRecords,
  mappings,
  force = false,
}) {
  const forceOneWay = Boolean(force && direction !== 'BIDIRECTIONAL');
  const localById = new Map(localRecords.map((record) => [record.syncId, record]));
  const cloudById = new Map(cloudRecords.map((record) => [record.syncId, record]));
  const mappingById =
    mappings instanceof Map
      ? mappings
      : new Map(Object.values(mappings || {}).map((entry) => [entry.syncId, entry]));
  const syncIds = new Set([
    ...localById.keys(),
    ...cloudById.keys(),
    ...mappingById.keys(),
  ]);
  const items = [];

  for (const syncId of [...syncIds].sort()) {
    const local = localById.get(syncId);
    const cloud = cloudById.get(syncId);
    const mapping = mappingById.get(syncId);
    // A chapter RAW is a review branch, not a workspace document to mirror.
    // Explicit Local-to-Cloud author saves may create/update the separate
    // active Working copy, but no direction may download or delete this RAW.
    if (cloud?.recordType === 'DOCUMENT' && cloud?.subtype === 'CHAPTER'
      && cloud?.versionKind === 'RAW') {
      items.push(item(syncId,
        direction === 'LOCAL_TO_CLOUD' && local ? 'UPDATE_CLOUD' : 'SKIP',
        local, cloud, mapping));
      continue;
    }
    const plannedItem =
      direction === 'LOCAL_TO_CLOUD'
        ? planLocalToCloud(syncId, local, cloud, mapping, forceOneWay)
        : direction === 'CLOUD_TO_LOCAL'
          ? planCloudToLocal(syncId, local, cloud, mapping, forceOneWay)
          : planBidirectional(syncId, local, cloud, mapping);
    items.push(plannedItem);
  }

  return {
    direction,
    force: forceOneWay,
    items,
    counts: Object.fromEntries(
      ACTIONS.map((action) => [
        action,
        items.filter((item) => item.action === action).length,
      ]),
    ),
  };
}

export function summarizeSyncPlan(plan) {
  const cloudWrites = count(plan, 'CREATE_CLOUD')
    + count(plan, 'UPDATE_CLOUD')
    + count(plan, 'DELETE_CLOUD');
  const localWrites = count(plan, 'CREATE_LOCAL')
    + count(plan, 'UPDATE_LOCAL')
    + count(plan, 'DELETE_LOCAL');
  const actionable = cloudWrites + localWrites;
  const conflicts = count(plan, 'CONFLICT');

  return {
    state: actionable > 0 ? 'READY' : conflicts > 0 ? 'CONFLICTS_ONLY' : 'NO_CHANGES',
    actionable,
    cloudWrites,
    localWrites,
    conflicts,
    unchanged: count(plan, 'NOOP'),
    skipped: count(plan, 'SKIP'),
    total: plan.items.length,
  };
}

export function noopMappingIsCurrent(item) {
  if (!item.local || !item.cloud || !item.mapping || item.cloud.deleted) return false;
  return item.mapping.syncId === item.syncId
    && item.mapping.recordType === item.local.recordType
    && item.mapping.localPath === (item.local.localPath ?? item.local.sourceRef)
    && item.mapping.cloudId === item.cloud.cloudId
    && item.mapping.cloudRevision === item.cloud.revision
    && item.mapping.baseHash === item.local.contentHash
    && item.local.contentHash === item.cloud.contentHash;
}

function count(plan, action) {
  return plan.counts[action] ?? 0;
}

function planLocalToCloud(syncId, local, cloud, mapping, force) {
  const presentCloud = cloud && !cloud.deleted ? cloud : undefined;
  if (!local) {
    if (!presentCloud) {
      return item(syncId, 'NOOP', local, cloud, mapping);
    }
    if (force) {
      return item(syncId, 'DELETE_CLOUD', local, cloud, mapping);
    }
    if (mapping?.localPath && presentCloud) {
      const isMappedCloud = Boolean(
        mapping.cloudId
        && mapping.cloudId === presentCloud.cloudId,
      );
      const cloudUnchanged = Boolean(
        mapping.baseHash
        && mapping.baseHash === presentCloud.contentHash,
      );
      if (isMappedCloud && cloudUnchanged) {
        return item(syncId, 'DELETE_CLOUD', local, cloud, mapping);
      }
      return conflict(syncId, 'LOCAL_DELETED', local, cloud, mapping);
    }
    return item(syncId, 'SKIP', local, cloud, mapping);
  }
  if (!presentCloud) {
    if (cloud?.deleted && mapping?.cloudId) {
      if (force) {
        return item(syncId, 'UPDATE_CLOUD', local, cloud, mapping);
      }
      return conflict(syncId, 'CLOUD_DELETED', local, cloud, mapping);
    }
    return item(syncId, 'CREATE_CLOUD', local, cloud, mapping);
  }
  if (same(local, presentCloud)) {
    return item(syncId, 'NOOP', local, cloud, mapping);
  }

  const baseHash = mapping?.baseHash;
  if (!baseHash) {
    return item(syncId, 'UPDATE_CLOUD', local, cloud, mapping);
  }
  const localChanged = local.contentHash !== baseHash;
  const cloudChanged = presentCloud.contentHash !== baseHash;

  if (cloudChanged) {
    if (force) {
      return item(syncId, 'UPDATE_CLOUD', local, cloud, mapping);
    }
    return conflict(
      syncId,
      localChanged ? 'BOTH_CHANGED' : 'TARGET_CHANGED',
      local,
      cloud,
      mapping,
    );
  }
  return item(syncId, 'UPDATE_CLOUD', local, cloud, mapping);
}

function planCloudToLocal(syncId, local, cloud, mapping, force) {
  const presentCloud = cloud && !cloud.deleted ? cloud : undefined;
  if (!presentCloud) {
    if (!local) {
      return item(syncId, 'NOOP', local, cloud, mapping);
    }
    if (force) {
      return item(syncId, 'DELETE_LOCAL', local, cloud, mapping);
    }
    if (cloud?.deleted && local && mapping?.cloudId) {
      return conflict(syncId, 'CLOUD_DELETED', local, cloud, mapping);
    }
    return item(syncId, 'SKIP', local, cloud, mapping);
  }
  if (!local) {
    if (force) {
      return item(syncId, 'CREATE_LOCAL', local, cloud, mapping);
    }
    if (mapping?.localPath) {
      return conflict(syncId, 'LOCAL_DELETED', local, cloud, mapping);
    }
    return item(syncId, 'CREATE_LOCAL', local, cloud, mapping);
  }
  if (same(local, presentCloud)) {
    return item(syncId, 'NOOP', local, cloud, mapping);
  }

  const baseHash = mapping?.baseHash;
  if (!baseHash) {
    return item(syncId, 'UPDATE_LOCAL', local, cloud, mapping);
  }
  const localChanged = local.contentHash !== baseHash;
  const cloudChanged = presentCloud.contentHash !== baseHash;

  if (localChanged) {
    if (force) {
      return item(syncId, 'UPDATE_LOCAL', local, cloud, mapping);
    }
    return conflict(
      syncId,
      cloudChanged ? 'BOTH_CHANGED' : 'TARGET_CHANGED',
      local,
      cloud,
      mapping,
    );
  }
  return item(syncId, 'UPDATE_LOCAL', local, cloud, mapping);
}

function planBidirectional(syncId, local, cloud, mapping) {
  const presentCloud = cloud && !cloud.deleted ? cloud : undefined;

  if (!local && !presentCloud) {
    return item(syncId, 'NOOP', local, cloud, mapping);
  }
  if (local && !presentCloud) {
    if (cloud?.deleted && mapping?.cloudId) {
      return conflict(syncId, 'CLOUD_DELETED', local, cloud, mapping);
    }
    return item(syncId, 'CREATE_CLOUD', local, cloud, mapping);
  }
  if (!local && presentCloud) {
    if (mapping?.localPath) {
      return conflict(syncId, 'LOCAL_DELETED', local, cloud, mapping);
    }
    return item(syncId, 'CREATE_LOCAL', local, cloud, mapping);
  }
  if (!local || !presentCloud) {
    return item(syncId, 'NOOP', local, cloud, mapping);
  }
  if (same(local, presentCloud)) {
    return item(syncId, 'NOOP', local, cloud, mapping);
  }

  const baseHash = mapping?.baseHash;
  if (!baseHash) {
    return conflict(syncId, 'UNRELATED_COPIES', local, cloud, mapping);
  }
  const localChanged = local.contentHash !== baseHash;
  const cloudChanged = presentCloud.contentHash !== baseHash;

  if (localChanged && cloudChanged) {
    return conflict(syncId, 'BOTH_CHANGED', local, cloud, mapping);
  }
  if (localChanged) {
    return item(syncId, 'UPDATE_CLOUD', local, cloud, mapping);
  }
  if (cloudChanged) {
    return item(syncId, 'UPDATE_LOCAL', local, cloud, mapping);
  }

  // Hashes differ from each other while neither differs from base should be
  // impossible, but treat it as a conflict instead of guessing.
  return conflict(syncId, 'UNRELATED_COPIES', local, cloud, mapping);
}

function same(left, right) {
  return left.contentHash === right.contentHash;
}

function conflict(syncId, reason, local, cloud, mapping) {
  return { syncId, action: 'CONFLICT', reason, local, cloud, mapping };
}

function item(syncId, action, local, cloud, mapping) {
  return { syncId, action, local, cloud, mapping };
}
