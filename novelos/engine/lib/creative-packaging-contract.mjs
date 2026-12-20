function required(value,label) {
  const text=String(value??'').trim();
  if (!text) throw new Error(`${label} is required.`);
  return text;
}

function clone(value) {
  return typeof structuredClone==='function'?structuredClone(value):JSON.parse(JSON.stringify(value));
}

export async function executePackaging({
  mode='PREVIEW',target,sourceProseVersion,currentProseVersion,settledProseVersion=null,publicationSafe=false,
  events=[],hookOps=[],nodeUsage={},stateEvents=[],projection={},semanticMutation=false,runtimeOwnedSystemProjection=false,persist,
}={}) {
  const normalizedMode=String(mode).trim().toUpperCase();
  if (!['PREVIEW','PUBLISH_PACKAGE'].includes(normalizedMode)) throw new Error(`Unsupported packaging mode: ${mode}.`);
  if (!target?.type || !target?.id) throw new Error('Packaging target identity is required.');
  const source=required(sourceProseVersion,'sourceProseVersion');
  const current=required(currentProseVersion,'currentProseVersion');
  if (source!==current) throw new Error(`Packaging source is stale: ${source} → ${current}.`);
  if (semanticMutation) throw new Error('Packaging cannot perform semantic story mutation.');
  if (normalizedMode==='PUBLISH_PACKAGE' && !runtimeOwnedSystemProjection) {
    if (String(settledProseVersion??'')!==source) throw new Error('PUBLISH_PACKAGE requires the matching settled prose version.');
    if (publicationSafe!==true) throw new Error('PUBLISH_PACKAGE requires publicationSafe=true.');
  }
  const output={
    schemaVersion:'1.0',mode:normalizedMode,target:clone(target),sourceProseVersion:source,
    events:clone(Array.isArray(events)?events:[]),
    hookOps:clone(Array.isArray(hookOps)?hookOps:[]),
    nodeUsage:clone(nodeUsage&&typeof nodeUsage==='object'?nodeUsage:{}),
    stateEvents:clone(Array.isArray(stateEvents)?stateEvents:[]),
    projection:clone(projection),persisted:false,
  };
  if (normalizedMode==='PUBLISH_PACKAGE') {
    if (typeof persist!=='function') throw new Error('PUBLISH_PACKAGE requires a persistence callback.');
    await persist(clone(output));
    output.persisted=true;
  }
  return output;
}
