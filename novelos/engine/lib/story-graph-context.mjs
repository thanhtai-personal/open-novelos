import { PROJECT_STYLE_NODE_ID } from '@novelos/root/engine/lib/story-graph-runtime.mjs';

function uniq(values=[]) {
  return [...new Set((values??[]).map((value)=>String(value??'').trim()).filter(Boolean))];
}

function normalize(value) {
  return String(value??'')
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g,'')
    .replace(/đ/g,'d')
    .replace(/[^a-z0-9]+/g,' ')
    .trim();
}

function chapterNumberForNode(node) {
  if (node?.kind!=='chapter') return null;
  const explicit=Number(node?.data?.chapter??0);
  if (Number.isFinite(explicit) && explicit>0) return Math.trunc(explicit);
  const match=String(node?.id??'').match(/^CHAPTER-(\d+)$/);
  return match ? Number(match[1]) : null;
}

function edgeVisibleAtChapter(edge, chapter) {
  if (!Number.isFinite(chapter) || chapter<=0) return true;
  // These fields mean "do not expose this relationship/state before this
  // chapter". activeToChapter is intentionally not an exclusion bound:
  // a concluded relationship can remain relevant as historical context later.
  const lowerBounds=[
    Number(edge?.asOfChapter??0),
    Number(edge?.activeFromChapter??0),
    Number(edge?.availableFromChapter??0),
  ].filter((value)=>Number.isFinite(value)&&value>0);
  return !lowerBounds.length || Math.max(...lowerBounds)<=chapter;
}

function styleScore(node,facets,taskType) {
  const source=String(node?.provenance?.sourceFile??'').replaceAll('\\','/');
  const haystack=normalize(`${source} ${node?.label??''} ${node?.subtype??''} ${node?.data?.writingCategory??''}`);
  let score=0;
  if (source==='writing-profile/WRITING_INTELLIGENCE.md') score+=1000;
  if (/writing-profile\/Ho_So_Tieu_Chi_Sang_Tac\.md$/i.test(source)) score+=900;
  for (const facet of facets) if (haystack.includes(normalize(facet))) score+=120;
  const category=String(node?.data?.writingCategory??node?.subtype??'');
  if (category==='style') score+=70;
  if (category==='writing-rule') score+=65;
  if (taskType==='write_chapter' && ['writing-craft','writing-genre'].includes(category)) score+=45;
  if (taskType==='prose_revise' && ['writing-rubric','writing-anti-pattern'].includes(category)) score+=50;
  if (taskType==='outline_edit' && category==='writing-genre') score+=45;
  return score;
}


function semanticEvidenceData(data={}) {
  const omit=new Set(['ownerSource','ownerSources','semanticCoverage','semanticOwnerCoverage']);
  const out={};
  let chars=0;
  for (const [key,value] of Object.entries(data??{})) {
    if (omit.has(key) || value==null) continue;
    let encoded;
    try { encoded=JSON.stringify(value); } catch { continue; }
    if (!encoded || encoded.length>1200 || chars+encoded.length>3600) continue;
    out[key]=value;
    chars+=encoded.length;
  }
  return out;
}

export function buildGraphContextEnvelope({
  graph,
  taskType='research_lookup',
  anchorNodeIds=[],
  outlineNodeIds=[],
  writingFacets=[],
  knowledgeVersion=null,
  maxStyleNodes=6,
}={}) {
  const nodes=graph?.nodes??[];
  const edges=graph?.edges??[];
  const byId=new Map(nodes.map((node)=>[String(node.id),node]));
  const requestedAnchors=uniq(anchorNodeIds);
  const errors=[];
  for (const id of requestedAnchors) if (!byId.has(id)) errors.push(`Graph context anchor không tồn tại: ${id}.`);
  const validAnchors=requestedAnchors.filter((id)=>byId.has(id));
  if (!requestedAnchors.length) errors.push('Graph context cần ít nhất một anchor node.');
  const anchorChapters=validAnchors
    .map((id)=>chapterNumberForNode(byId.get(id)))
    .filter((value)=>Number.isFinite(value)&&value>0);
  // For a multi-chapter envelope, gate against the earliest chapter to avoid
  // leaking a later state into an earlier chapter that shares the same context.
  const contextChapter=anchorChapters.length ? Math.min(...anchorChapters) : null;

  const resolvedOutlines=new Set(uniq(outlineNodeIds).filter((id)=>byId.get(id)?.kind==='outline'));
  for (const id of validAnchors) {
    if (byId.get(id)?.kind==='outline') resolvedOutlines.add(id);
    for (const edge of edges) {
      if (edge.from===id && ['chapter_candidate_outline','chapter_uses_outline'].includes(edge.kind) && byId.get(edge.to)?.kind==='outline') {
        resolvedOutlines.add(edge.to);
      }
    }
  }

  const canonIds=new Set();
  const primaryCanonIds=new Set();
  const usedEdges=[];
  for (const edge of edges) {
    if (edge.kind==='outline_links_canon' && resolvedOutlines.has(edge.from)) {
      canonIds.add(String(edge.to));
      primaryCanonIds.add(String(edge.to));
      usedEdges.push(edge);
    } else if (edge.kind==='chapter_uses_canon' && validAnchors.includes(String(edge.from))) {
      canonIds.add(String(edge.to));
      primaryCanonIds.add(String(edge.to));
      usedEdges.push(edge);
    }
  }

  // Explicit authoring-context edges are traversed bidirectionally with a
  // bounded depth. This lets a chapter anchor discover semantic facts that
  // point *to* the chapter (for example "Khí Linh awakens in Ch. 2") without
  // turning the graph walk into an unbounded canon crawl.
  const contextNodeIds=new Set([...validAnchors,...resolvedOutlines,...canonIds]);
  const semanticDistance=new Map();
  const contextEdges=[];
  const maxSemanticContextNodes=32;
  for (let depth=0; depth<2; depth+=1) {
    let changed=false;
    for (const edge of edges) {
      if (edge?.context!==true || !edgeVisibleAtChapter(edge,contextChapter)) continue;
      const from=String(edge.from);
      const to=String(edge.to);
      let candidate=null;
      if (contextNodeIds.has(from) && byId.has(to)) candidate=to;
      else if (contextNodeIds.has(to) && byId.has(from)) candidate=from;
      if (!candidate || contextNodeIds.has(candidate)) continue;
      if (contextNodeIds.size>=maxSemanticContextNodes) break;
      contextNodeIds.add(candidate);
      semanticDistance.set(candidate,Math.min(semanticDistance.get(candidate)??99,depth+1));
      contextEdges.push(edge);
      changed=true;
    }
    if (!changed || contextNodeIds.size>=maxSemanticContextNodes) break;
  }
  usedEdges.push(...contextEdges);

  // Any selected semantic node must pull its real story owner source into the
  // envelope. Editor JSON provenance is useful for audit, but it is not a
  // substitute for the canon/character file that actually owns the truth.
  for (const id of [...contextNodeIds]) {
    const node=byId.get(id);
    if (!node) continue;
    if (['canon','character','world','geography','faction'].includes(node.kind)) canonIds.add(id);
    for (const edge of edges) {
      if (edge.kind!=='semantic_owner_source' || edge.from!==id || !byId.has(edge.to)) continue;
      canonIds.add(String(edge.to));
      contextNodeIds.add(String(edge.to));
      usedEdges.push(edge);
    }
  }


  const evidenceNodeIds=[...contextNodeIds]
    .filter((id)=>{
      const node=byId.get(id);
      if (!node || String(id).startsWith('SRC--')) return false;
      if (!['canon','character','world','geography','faction'].includes(node.kind)) return false;
      return Boolean(node?.data?.ownerSource || (Array.isArray(node?.data?.ownerSources)&&node.data.ownerSources.length) || node?.data?.semanticCoverage);
    })
    .sort((a,b)=>(semanticDistance.get(a)??9)-(semanticDistance.get(b)??9)||String(a).localeCompare(String(b)))
    .slice(0,16);
  const requiredSemanticEvidence=evidenceNodeIds.map((id)=>{
    const node=byId.get(id);
    const ownerSources=uniq([
      node?.data?.ownerSource,
      ...(Array.isArray(node?.data?.ownerSources)?node.data.ownerSources:[]),
    ]);
    return {
      id,
      kind:node.kind,
      subtype:node.subtype??null,
      label:node.label??id,
      distance:semanticDistance.get(id)??null,
      ownerSources,
      data:semanticEvidenceData(node.data??{}),
    };
  });
  const requiredSourcePaths=uniq(requiredSemanticEvidence.flatMap((item)=>item.ownerSources));

  const styleEdges=edges.filter((edge)=>edge.kind==='style_includes'&&edge.from===PROJECT_STYLE_NODE_ID&&byId.has(edge.to));
  const rankedStyleChildren=styleEdges
    .map((edge,index)=>({edge,node:byId.get(edge.to),index,score:styleScore(byId.get(edge.to),writingFacets,taskType)}))
    .sort((a,b)=>b.score-a.score||a.index-b.index)
    .slice(0,Math.max(0,Number(maxStyleNodes)-1));
  const styleNodeIds=byId.has(PROJECT_STYLE_NODE_ID)
    ? [PROJECT_STYLE_NODE_ID,...rankedStyleChildren.map((item)=>String(item.node.id))]
    : [];
  if (!styleNodeIds.length) errors.push(`Graph thiếu singleton phong cách ${PROJECT_STYLE_NODE_ID}.`);
  usedEdges.push(...rankedStyleChildren.map((item)=>item.edge));

  const selectedNodeIds=uniq([
    ...validAnchors,
    ...resolvedOutlines,
    ...canonIds,
    ...contextNodeIds,
    ...styleNodeIds,
  ]);
  const dirtyNodeIds=selectedNodeIds.filter((id)=>byId.get(id)?.data?.dirty===true);
  const sourcePaths=uniq(selectedNodeIds.flatMap((id)=>{
    const node=byId.get(id);
    return [
      node?.provenance?.sourceFile,
      node?.data?.ownerSource,
      ...(Array.isArray(node?.data?.ownerSources)?node.data.ownerSources:[]),
    ];
  }));

  return {
    schemaVersion:'1.2',
    taskType,
    anchorNodeIds:validAnchors,
    outlineNodeIds:[...resolvedOutlines],
    primaryCanonNodeIds:[...primaryCanonIds],
    contextCanonNodeIds:[...canonIds].filter((id)=>!primaryCanonIds.has(id)),
    canonNodeIds:[...canonIds],
    contextNodeIds:[...contextNodeIds],
    styleNodeIds,
    sourcePaths,
    requiredSourcePaths,
    requiredSemanticEvidence,
    epistemicPolicy:{
      authorTruth:true,
      povGated:true,
      observerLabelsAreCanonicalAliases:false,
      dirtyNodesAreUnverified:true,
    },
    contextPolicy:{
      priority:'LINKED_PARENT_CONTEXT_FIRST',
      canonRole:'CONSISTENCY_CONSTRAINT_NOT_SCRIPT',
      additionalDiscovery:'ON_DEMAND_PROJECT_KNOWLEDGE_OR_WEB',
      externalResearchRole:'REFERENCE_ONLY_NOT_CANON',
      recordOnlyActuallyUsedCanonLinks:true,
      creativityLimitedToLinkedCanon:false,
    },
    dirtyNodeIds,
    edgeIds:uniq(usedEdges.map((edge)=>edge.id)),
    knowledgeVersion,
    contextChapter,
    errors,
    valid:errors.length===0,
  };
}

export function selectStrategicOutlineNodeIds({outlineGraph,graph,from=1,to=from,requestedNodeIds=[]}={}) {
  const allOutlineIds=new Set(uniq([
    ...(outlineGraph?.nodes??[]).map((node)=>String(node.id)),
    ...(outlineGraph?.lists??[]).flatMap((list)=>list?.nodeIds??[]),
    ...(outlineGraph?.readyNodeIds??[]),
  ]));
  const requested=uniq(requestedNodeIds);
  if (requested.length) return requested.filter((id)=>allOutlineIds.has(id));

  const chapterNodes=(graph?.nodes??[]).filter((node)=>node.kind==='chapter');
  const chapterById=new Map(chapterNodes.map((node)=>[String(node.id),Number(node?.data?.chapter??0)]));
  const outlineEdges=(graph?.edges??[]).filter((edge)=>
    ['chapter_candidate_outline','chapter_uses_outline'].includes(edge.kind) && allOutlineIds.has(String(edge.to))
  );
  const inRange=uniq(outlineEdges
    .filter((edge)=>{
      const chapter=chapterById.get(String(edge.from))??0;
      return chapter>=Number(from)&&chapter<=Number(to);
    })
    .map((edge)=>edge.to));
  if (inRange.length) return inRange;

  const order=uniq((outlineGraph?.lists??[]).flatMap((list)=>list.nodeIds??[])).filter((id)=>allOutlineIds.has(id));
  const previousChapterIds=new Set(chapterNodes
    .filter((node)=>Number(node?.data?.chapter??0)<Number(from))
    .sort((a,b)=>Number(b?.data?.chapter??0)-Number(a?.data?.chapter??0))
    .slice(0,1)
    .map((node)=>String(node.id)));
  const previousOutlineIds=uniq(outlineEdges.filter((edge)=>previousChapterIds.has(String(edge.from))).map((edge)=>edge.to));
  if (previousOutlineIds.length) {
    const terminal=[...previousOutlineIds].sort((a,b)=>order.indexOf(b)-order.indexOf(a))[0];
    const index=order.indexOf(terminal);
    return uniq([terminal,index>=0?order[index+1]:null]).filter((id)=>allOutlineIds.has(id)).slice(0,2);
  }

  return order.slice(0,Math.min(2,order.length));
}
