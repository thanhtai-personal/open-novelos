export function storyGraphUploadBatches(graph, nodeBatchSize = 200) {
  return {
    nodes: chunk(graph.nodes ?? [], nodeBatchSize),
  };
}

export function storyGraphViewMeta(graph) {
  return {
    status: graph.status,
    counts: graph.counts,
    coverage: graph.coverage,
    linkedLists: graph.linkedLists,
    issues: graph.issues,
  };
}

export function needsStoryGraphUpload(localHash, cloudHash) {
  return !localHash || localHash !== cloudHash;
}

function chunk(values, size) {
  if (!Number.isInteger(size) || size < 1) throw new Error("STORY_GRAPH_BATCH_SIZE_INVALID");
  const output = [];
  for (let index = 0; index < values.length; index += size) {
    output.push(values.slice(index, index + size));
  }
  return output;
}
