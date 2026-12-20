export function buildImportMetadata(
  sourceRef,
  sourceHash,
  classification,
  structured,
) {
  const outline = structured?.outline;
  return {
    sourcePath: sourceRef,
    lastSeenSourceHash: sourceHash,
    sourceAuthority: classification.authority || 'CANON',
    sourceLifecycle: classification.status || 'APPROVED',
    ...(outline
      ? {
          outlineLevel: outline.level ?? null,
          isPrimaryOutline: Boolean(outline.isPrimary),
        }
      : {}),
  };
}

export function attachImportSourceHash(structured, kind, sourceHash) {
  if (kind === 'ENTITY') {
    structured._source = { ...(structured._source || {}), hash: sourceHash };
    return;
  }
  structured.source = { ...(structured.source || {}), hash: sourceHash };
}

export function importVersionStatus(sourceStatus, activeVersionId) {
  if (sourceStatus !== 'APPROVED') return sourceStatus;
  return activeVersionId ? 'PENDING_REVIEW' : 'APPROVED';
}

export function dryRunImportReport(options, items) {
  return {
    dryRun: true,
    projectRoot: options.projectRoot,
    counts: { planned: items.length, imported: 0, skipped: 0, failed: 0 },
    targets: countBy(
      items,
      (item) => `${item.classification.kind}:${item.classification.type}`,
    ),
    lifecycles: countBy(
      items,
      (item) => item.classification.status || 'APPROVED',
    ),
    items: items.map((item) => ({
      sourceRef: item.sourceRef,
      target: `${item.classification.kind}:${item.classification.type}`,
      lifecycle: item.classification.status,
      authority: item.classification.authority,
      status: 'planned',
    })),
  };
}

export function countImportStatuses(report) {
  return report.reduce((counts, row) => {
    counts[row.status] = (counts[row.status] || 0) + 1;
    return counts;
  }, {});
}

function countBy(items, selector) {
  return items.reduce((counts, item) => {
    const key = selector(item);
    counts[key] = (counts[key] || 0) + 1;
    return counts;
  }, {});
}
