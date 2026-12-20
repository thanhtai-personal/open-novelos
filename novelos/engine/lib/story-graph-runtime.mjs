import fs from 'node:fs';
import path from 'node:path';
import {
  RUNTIME, ensureDir, fileHash, nowIso, readJson, rel, safeResolve, sha256, writeJson
} from '@novelos/root/engine/lib/core.mjs';
import { applyStoryGraphSourceEdits } from '@novelos/root/engine/lib/story-graph-source-edits.mjs';
import { projectTimelineProjectionNodes } from '@novelos/root/engine/lib/chapter-state-timeline.mjs';
import { embedNodeLinks, projectNodeLinks } from '@novelos/root/shared/story-graph/node-links.mjs';
import { withDirtyNodeState } from '@novelos/root/engine/lib/story-dirty-runtime.mjs';
import { writingCategoryFor } from '@novelos/root/engine/lib/writing-runtime.mjs';

export const STORY_GRAPH_FILE = path.join(RUNTIME, 'state', 'graph', 'story-graph.json');
export const STORY_GRAPH_DIRTY_FILE = path.join(RUNTIME, 'state', 'graph', 'dirty-nodes.json');
export const PROJECT_STYLE_NODE_ID = 'STYLE--PROJECT';

function normalize(value) {
  return String(value ?? '')
    .normalize('NFKD').toLowerCase()
    .replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')
    .replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim();
}

function isReadyChapterizationGate(value) {
  return /^\s*READY(?:\b|_)/i.test(String(value ?? ''));
}

function uniq(values=[]) {
  return [...new Set((values ?? []).map((value)=>String(value ?? '').trim()).filter(Boolean))];
}

function slug(value) {
  return String(value ?? '')
    .normalize('NFC')
    .replace(/\.[^.\/]+$/,'')
    .replaceAll('\\','/')
    .replace(/[^A-Za-z0-9._/-]+/g,'-')
    .replace(/[\/]+/g,'--')
    .replace(/-+/g,'-')
    .replace(/^-+|-+$/g,'') || sha256(String(value ?? '')).slice(0,12);
}

export function sourceNodeId(relative) {
  return `SRC--${slug(String(relative ?? '').replaceAll('\\','/'))}`;
}

export function chapterNodeId(chapter) {
  return `CHAPTER-${String(Math.max(1,Math.trunc(Number(chapter)||0))).padStart(4,'0')}`;
}

function resolveRelativeLink(source, target) {
  if (!target || /^(?:https?:|mailto:|#)/i.test(target)) return null;
  const clean = String(target).split('#')[0].trim().replaceAll('\\','/');
  if (!clean) return null;
  if (clean.startsWith('/')) return clean.replace(/^\/+/,'');
  return path.posix.normalize(path.posix.join(path.posix.dirname(source), clean));
}

function markdownLinks(source, value) {
  return [...String(value ?? '').matchAll(/\[[^\]]+\]\(([^)]+)\)/g)]
    .map((match)=>resolveRelativeLink(source,match[1]))
    .filter(Boolean);
}

function cleanScalar(value) {
  const text=String(value??'').trim().replace(/^`|`$/g,'').trim();
  if (!text || /^(?:none|null|khong)$/i.test(normalize(text))) return null;
  return text;
}

function extractFields(block) {
  const fields={};
  let current=null;
  for (const line of String(block??'').split(/\r?\n/)) {
    const boldColon=line.match(/^\s*\*\*([^*:]+?)\s*:\*\*\s*(.*)$/);
    const outsideColon=line.match(/^\s*\*\*([^*]+?)\*\*\s*:\s*(.*)$/);
    const match=boldColon ?? outsideColon;
    if (match) {
      current=normalize(match[1]);
      fields[current]=match[2].trim();
      continue;
    }
    if (/^\s*(?:-{3,}|#{1,6}\s|<\/?details>|<\/?summary>)/i.test(line)) {
      current=null;
      continue;
    }
    if (current && line.trim()) {
      fields[current]=`${fields[current]}\n${line.trim()}`.trim();
    }
  }
  return fields;
}

function markdownSection(block, aliases) {
  const source=String(block??'');
  const headings=[...source.matchAll(/^(#{1,6})\s+(.+?)\s*$/gmi)];
  const wanted=new Set((aliases??[]).map(normalize));
  for (let index=0; index<headings.length; index+=1) {
    const heading=headings[index];
    if (!wanted.has(normalize(heading[2]))) continue;
    const level=heading[1].length;
    const start=(heading.index??0)+heading[0].length;
    const next=headings.slice(index+1).find((candidate)=>candidate[1].length<=level);
    const end=next?.index??source.length;
    return source.slice(start,end).trim();
  }
  return '';
}

function field(fields, aliases) {
  for (const alias of aliases) {
    const key=normalize(alias);
    if (Object.prototype.hasOwnProperty.call(fields,key)) return fields[key];
  }
  return '';
}

function refList(source,value) {
  return uniq(markdownLinks(source,value));
}

function idList(value) {
  const text=String(value??'');
  const ids=[...text.matchAll(/`([A-Za-z0-9][A-Za-z0-9._-]*)`/g)].map((m)=>m[1]);
  if (ids.length) return uniq(ids);
  return uniq(text.split(/[,;\s]+/).map((x)=>x.trim()).filter((x)=>/^[A-Za-z][A-Za-z0-9._-]*$/.test(x) && !/^(?:NONE|READY|BLOCKED)$/i.test(x)));
}

function chapterList(value) {
  return uniq([...String(value??'').matchAll(/\b(?:Chương\s*)?(\d{1,6})\b/giu)].map((m)=>String(Number(m[1]))))
    .map(Number).filter((x)=>Number.isInteger(x)&&x>0);
}

export function parseOutlineNodesFromSource(relative, content) {
  if (!relative.startsWith('canon/05-dan-y/')) return [];
  const matches=[...String(content??'').matchAll(/^(#{2,5})\s+\[OUTLINE-NODE:([A-Za-z0-9._-]+)\]\s+(.+?)\s*$/gmi)];
  const nodes=[];
  for (let index=0; index<matches.length; index+=1) {
    const match=matches[index];
    const start=(match.index??0)+match[0].length;
    const end=matches[index+1]?.index ?? content.length;
    const block=content.slice(start,end).trim();
    const fields=extractFields(block);
    const story=markdownSection(block,['chuyện diễn ra','mach truyen','mạch truyện']);
    const node={
      id:match[2],
      title:match[3].trim(),
      sourceFile:relative,
      line:content.slice(0,match.index??0).split(/\r?\n/).length,
      type:cleanScalar(field(fields,['type','loai','resolution','do phan giai'])) ?? '',
      status:cleanScalar(field(fields,['status','trang thai'])) ?? '',
      parentId:cleanScalar(field(fields,['parent','cha'])),
      previousId:cleanScalar(field(fields,['previous','truoc'])),
      nextId:cleanScalar(field(fields,['next','sau'])),
      summary:field(fields,['summary','tom tat']) || story,
      story,
      storyPromise:field(fields,['story promise','loi hua truyen']),
      emotionalPromise:field(fields,['emotional promise','loi hua cam xuc']),
      marketingHooks:field(fields,['marketing hooks','hook quang cao']),
      spoilerSafeHooks:field(fields,['spoiler-safe hooks','spoiler safe hooks','hook khong spoiler']),
      toneBeforeRupture:field(fields,['tone before rupture','tone truoc diem gay']),
      toneAfterRupture:field(fields,['tone after rupture','tone sau diem gay']),
      childIntent:field(fields,['child intent','huong ha tang']),
      arcRole:field(fields,['arc role','vai tro arc']),
      startState:field(fields,['start state','diem bat dau']),
      nearDesire:field(fields,['near desire','mong muon gan']),
      stakes:field(fields,['stakes','cai gia','stakes arc']),
      opposition:field(fields,['opposition','doi khang']),
      actionChain:field(fields,['action chain','chuoi hanh dong']) || story,
      resistance:field(fields,['resistance','luc can']),
      turningPoint:field(fields,['turning point','diem doi']),
      climax:field(fields,['climax','cao trao','lua chon quyet dinh']),
      endState:field(fields,['end state','diem ket','cái giá / hậu quả']),
      relationshipMovement:field(fields,['relationship movement','bien dong quan he']),
      capabilityMovement:field(fields,['capability movement','bien dong nang luc']),
      worldMovement:field(fields,['world movement','bien dong the gioi']),
      readerFeeling:field(fields,['reader feeling','cam giac nguoi doc']),
      mustDescribe:field(fields,['must describe','mieu ta bat buoc']),
      describeLightly:field(fields,['describe lightly','mieu ta tiet che']),
      povKnowledge:field(fields,['pov knowledge','muc biet pov']),
      authorSecret:field(fields,['author secret','bi mat tac gia']),
      characterRefs:refList(relative,field(fields,['characters','nhan vat'])),
      worldRefs:refList(relative,field(fields,['world','the gioi'])),
      canonRefs:refList(relative,field(fields,['canon bundle'])),
      continuityIn:field(fields,['continuity in','lien tuc vao']),
      continuityOut:field(fields,['continuity out','lien tuc ra','moc noi sang chang sau']),
      foreshadowIntent:field(fields,['foreshadow intent','y do phuc but']),
      chapterizationGate:field(fields,['chapterization gate','gate chapterization']),
      bugAudit:field(fields,['bug audit']),
      canonAudit:field(fields,['canon audit']),
      flowAudit:field(fields,['flow audit','natural flow audit']),
      reviewState:cleanScalar(field(fields,['review state','trang thai review'])) ?? '',
      openDecisions:field(fields,['open decisions','quyet dinh mo']),
      raw:block,
    };
    nodes.push(node);
  }
  return nodes;
}

export function parseForeshadowNodesFromSource(relative, content) {
  if (!relative.startsWith('canon/07-phuc-but/')) return [];
  const matches=[...String(content??'').matchAll(/^(#{2,5})\s+\[FORESHADOW-NODE:([A-Za-z0-9._-]+)\]\s+(.+?)\s*$/gmi)];
  const nodes=[];
  for (let index=0; index<matches.length; index+=1) {
    const match=matches[index];
    const start=(match.index??0)+match[0].length;
    const end=matches[index+1]?.index ?? content.length;
    const block=content.slice(start,end).trim();
    const fields=extractFields(block);
    nodes.push({
      id:match[2],
      title:match[3].trim(),
      sourceFile:relative,
      line:content.slice(0,match.index??0).split(/\r?\n/).length,
      declaredStatus:cleanScalar(field(fields,['status','trang thai'])),
      placementOutlineIds:idList(field(fields,['placement outline','outline dat','node dan y dat','dat tai outline'])),
      payoffOutlineIds:idList(field(fields,['payoff outline','outline tra','node dan y tra','giai thich tai outline'])),
      placementChapters:chapterList(field(fields,['placement chapters','chapters dat','chuong dat'])),
      payoffChapters:chapterList(field(fields,['payoff chapters','chapters tra','chuong tra','chuong giai thich'])),
      note:field(fields,['note','ghi chu','intent','y do']),
      raw:block,
    });
  }
  return nodes;
}


export function parseFactionNodesFromSource(relative, content) {
  if (!String(relative ?? '').startsWith('canon/')) return [];
  const matches=[...String(content??'').matchAll(/^(#{2,5})\s+\[FACTION-NODE:([A-Za-z0-9._-]+)\]\s+(.+?)\s*$/gmi)];
  const nodes=[];
  for (let index=0; index<matches.length; index+=1) {
    const match=matches[index];
    const start=(match.index??0)+match[0].length;
    const end=matches[index+1]?.index ?? content.length;
    const block=content.slice(start,end).trim();
    const fields=extractFields(block);
    nodes.push({
      id:match[2],
      title:match[3].trim(),
      sourceFile:relative,
      line:content.slice(0,match.index??0).split(/\r?\n/).length,
      status:cleanScalar(field(fields,['status','trang thai'])) ?? 'CURRENT',
      aliases:uniq(String(field(fields,['aliases','bi danh','ten goi khac'])??'').split(/[,;|]/).map((x)=>x.trim())),
      parentFactionIds:idList(field(fields,['parent factions','faction cha','thuoc the luc'])),
      note:field(fields,['note','ghi chu','vai tro']),
    });
  }
  return nodes;
}

export function parseCharacterGraphRelationsFromSource(relative, content) {
  if (!String(relative ?? '').startsWith('characters/')) return {sourceType:null,sourceTypes:[],relations:[]};
  const typeMatch=String(content??'').match(/^\s*\*\*(?:Loại node|Node type)\s*:\*\*\s*(.+?)\s*$/mi);
  const rawType=String(typeMatch?.[1]??'').replace(/`/g,'').trim().toLowerCase();
  const sourceTypes=rawType
    ? rawType.split(/\s*(?:\+|\/|\|)\s*/).map((value)=>value.trim()).filter(Boolean)
    : [];
  const sourceType=sourceTypes[0]??null;
  const relations=[];
  for (const match of String(content??'').matchAll(/^\s*[-*]\s*`?(member_of|affiliated_with)`?\s*(?:→|->|:)\s*`?([A-Za-z0-9._-]+)`?\s*$/gmi)) {
    relations.push({kind:match[1].toLowerCase(),factionId:match[2]});
  }
  return {sourceType,sourceTypes,relations};
}

const CHARACTER_FOLDER_FACTIONS = [
  ['characters/thien-nam-dao-vien/','FACTION-THIEN-NAM-DAO-VIEN'],
  ['characters/lac-hong-tien-mon/','FACTION-LAC-HONG-TIEN-MON'],
  ['characters/thien-dinh/','FACTION-THIEN-DINH'],
  ['characters/phat-mon/','FACTION-PHAT-MON'],
  ['characters/dao-mon/','FACTION-DAO-MON'],
  ['characters/yeu-gioi/','FACTION-YEU-GIOI'],
  ['characters/thanh-giao/','FACTION-THANH-GIAO'],
  ['characters/dai-duong/','FACTION-DAI-DUONG'],
];

const CHARACTER_SUBFOLDER_FACTIONS = [
  ['characters/dao-mon/quan-giang-khau/','FACTION-QUAN-GIANG-KHAU'],
  ['characters/dao-mon/xien-giao/','FACTION-XIEN-GIAO'],
  ['characters/dao-mon/nhan-giao/','FACTION-NHAN-GIAO'],
  ['characters/dao-mon/tiet-giao/','FACTION-TIET-GIAO'],
];

function inferredCharacterFactionRelations(relative) {
  const pathName=String(relative??'').replaceAll('\\','/');
  const relations=[];
  for (const [prefix,factionId] of CHARACTER_FOLDER_FACTIONS) {
    if (pathName.startsWith(prefix)) relations.push({kind:'member_of',factionId});
  }
  for (const [prefix,factionId] of CHARACTER_SUBFOLDER_FACTIONS) {
    if (pathName.startsWith(prefix)) relations.push({kind:'member_of',factionId});
  }
  return relations;
}

function canonClassificationSignal(relative) {
  const p=String(relative??'').replaceAll('\\','/');
  const parts=p.split('/').filter(Boolean);
  const name=path.posix.basename(p).replace(/\.[^.]+$/,'');
  // The first folder under canon/ is an editorial bucket (for example
  // `03-the-luc-ky-nghe`). It must not leak a semantic kind into every file
  // below it. Only the file name and deeper, genuinely semantic subfolders
  // participate in classification.
  const semanticSubdirs=parts.slice(2,-1);
  return normalize([...semanticSubdirs,name].join(' ').replace(/[_/.-]+/g,' '));
}

function sourceKind(relative, graphMeta=null) {
  const p=String(relative??'').replaceAll('\\','/');
  const name=path.posix.basename(p).toLowerCase();
  const plain=normalize(p.replace(/[_/.-]+/g,' '));
  if (p.startsWith('characters/')) {
    const explicit=String(graphMeta?.sourceType??'').trim().toLowerCase();
    const explicitList=uniq([
      ...(Array.isArray(graphMeta?.sourceTypes)?graphMeta.sourceTypes:[]),
      explicit,
    ].map((value)=>String(value??'').trim().toLowerCase()).filter(Boolean));
    const explicitTypes={
      'character':{kind:'character',subtype:'character'},
      'character-collection':{kind:'character-collection',subtype:'character-collection'},
      'character-owner-registry':{kind:'supporting-data',subtype:'character-owner-registry'},
      'character-owner-index':{kind:'supporting-data',subtype:'character-owner-index'},
      'character-system-projection':{kind:'supporting-data',subtype:'character-system-projection'},
      'character-projection':{kind:'supporting-data',subtype:'character-projection'},
      'character-routing':{kind:'governance',subtype:'character-routing'},
      'source-routing-rule':{kind:'governance',subtype:'source-routing-rule'},
      'character-template':{kind:'governance',subtype:'character-template'},
      'military-system':{kind:'supporting-data',subtype:'military-system'},
      'historical-lineage':{kind:'supporting-data',subtype:'historical-lineage'},
      'regional-mythic-registry':{kind:'supporting-data',subtype:'regional-mythic-registry'},
    };
    for (const value of explicitList) if (explicitTypes[value]) return explicitTypes[value];
    if (explicitList.length) return {kind:'supporting-data',subtype:explicitList[0]};

    // Fallback only reads the basename. Parent folders are editorial/routing
    // context and must not turn every child into a collection or system node.
    // README files without an explicit semantic sourceType are routers/indexes,
    // not synthetic characters or collections.
    const baseName=path.posix.basename(p);
    if (/^README\.md$/i.test(baseName)) return {kind:'supporting-data',subtype:'character-routing-index'};
    const nameSignal=normalize(baseName.replace(/\.[^.]+$/,'').replace(/[_/.-]+/g,' '));
    const collectionHint=/^(?:.*bach khoa.*|.*he thong nhan vat.*|.*ban do mo rong cast.*|.*gia toc.*|.*that dai thanh yeu gioi.*|.*nhan vat .*|.*cu dan tan du.*|.*the luc co.*|.*sinh linh bi quy hoa.*|.*tong quan.*|.*danh sach.*)$/.test(nameSignal);
    return {kind:collectionHint?'character-collection':'character',subtype:collectionHint?'character-collection':'character'};
  }
  if (p.startsWith('canon/07-phuc-but/')) return {kind:'foreshadow-source',subtype:'foreshadow-registry'};
  if (p.startsWith('canon/06-danh-sach-chuong/') && /^000_gate_canon_/.test(name)) return {kind:'canon',subtype:'canon-gate'};
  if (p.startsWith('canon/06-danh-sach-chuong/')) return {kind:'chapter-source',subtype:'chapter-registry'};
  if (p.startsWith('canon/05-dan-y/')) return {kind:'outline-source',subtype:'outline'};
  if (p.startsWith('canon/')) {
    const signal=canonClassificationSignal(p);
    const baseName=path.posix.basename(p);
    // Routing/index/readme files are provenance/navigation, not independent
    // semantic canon entities. Keeping them out of semantic-migration queues
    // prevents false "missing graph data" warnings.
    if (/^(?:README|INDEX_TRA_CUU_SOURCE|README_NHIEM_VU_CAP_NHAT_CANON)\.md$/i.test(baseName)) {
      return {kind:'governance',subtype:'canon-routing-index'};
    }
    if (/\/phap-bao\/002_Chi_Muc_Phap_Bao_/i.test(p)) return {kind:'supporting-data',subtype:'artifact-routing-index'};
    if (/\/phap-bao\/001_Danh_Muc_Phap_Bao_/i.test(p)) return {kind:'artifact-collection',subtype:'artifact-inventory'};
    if (/\/phap-bao\/thien-nam\/(?!README\.md$)[^/]+\.md$/i.test(p)) return {kind:'artifact',subtype:'artifact-canon'};
    if (/phap bao/.test(signal)) return {kind:'canon',subtype:'artifact-canon'};
    if (/\b(?:dan dao|khi dao|tran dao|phu dao|dao van|ky nghe)\b/.test(signal)) return {kind:'canon',subtype:'craft-canon'};
    if (/\b(?:dia ly|dia hinh|dia vuc|ban do|chien khu)\b/.test(signal)) return {kind:'geography',subtype:'canon'};
    if (/\b(?:faction graph|ho so the luc|he thong dao mon|he thong tien mon|he thong ma mon|he thong phat mon|he thong thanh giao|ho so gia toc)\b/.test(signal)) return {kind:'faction',subtype:'canon'};
    if (/\b(?:the gioi quan|cap the gioi|vu tru|sinh thai|quy vuc)\b/.test(signal)) return {kind:'world',subtype:'canon'};
    return {kind:'canon',subtype:'canon'};
  }
  if (p.startsWith('writing-profile/')) return {kind:'style',subtype:writingCategoryFor(p)??'style'};
  if (p.startsWith('ideas/')) return {kind:'idea',subtype:'creative-backlog'};
  if (p.startsWith('@novelos/skills/') || p.startsWith('@novelos/user-skills/')) return {kind:'skill',subtype:'global-skill'};
  if (p.startsWith('research/') || p.startsWith('Nghiên cứu sâu/') || p.startsWith('template-novels/')) return {kind:'research',subtype:'reference'};
  if (p.startsWith('skills/') || p.startsWith('.agents/skills/') || /^(?:README|AGENTS)\.md$/i.test(p)
    || /^PROMPT_MASTER_/i.test(p) || p === 'DEMO_STORY_MASTER_SOURCE_FIRST_PROMPT.md'
    || p === 'master-promp.md') return {kind:'governance',subtype:'workflow'};
  if (/^manuscript\/(?:raw|drafts|ready)\//.test(p)) return {kind:'prose',subtype:'chapter-prose'};
  return {kind:'supporting-data',subtype:'source'};
}

function sourceLabel(relative) {
  const base=path.posix.basename(String(relative??'')).replace(/\.[^.]+$/,'');
  return base.replace(/[_-]+/g,' ').trim() || relative;
}

function edgeId(kind,from,to,role='') {
  return `EDGE--${sha256(`${kind}|${from}|${to}|${role}`).slice(0,20)}`;
}

function makeEdge(kind,from,to,extra={}) {
  return {id:edgeId(kind,from,to,extra.role??extra.scope??''),kind,from,to,...extra};
}

function runtimeRowId(prefix,row,index) {
  const explicit=String(row?.id ?? row?.key ?? row?.name ?? '').trim();
  return `${prefix}--${slug(explicit || sha256(JSON.stringify(row??{})+`:${index}`).slice(0,16))}`;
}

async function readRuntimeStore(relative, fallback) {
  const file=path.join(RUNTIME,...relative.split('/'));
  if (!fs.existsSync(file)) return fallback;
  try { return await readJson(file); } catch { return fallback; }
}

async function runtimeStoryLayer() {
  const [facts,hooks,summaries,decisions,current,legacyForeshadow,knowledgeManifest]=await Promise.all([
    readRuntimeStore('state/narrative/facts.json',{rows:[]}),
    readRuntimeStore('state/narrative/hooks.json',{rows:[]}),
    readRuntimeStore('state/narrative/chapter-summaries.json',{rows:[]}),
    readRuntimeStore('state/development/decision-ledger.json',{rows:[]}),
    readRuntimeStore('state/narrative/current-state.json',{}),
    readRuntimeStore('state/foreshadowing/foreshadowing.json',{records:[]}),
    readRuntimeStore('state/knowledge/manifest.json',{}),
  ]);
  const nodes=[]; const edges=[]; const pendingSemanticMigrations=[]; const issues=[];
  const sourceKnowledgeVersion=String(current?.sourceKnowledgeVersion??'').trim();
  const currentKnowledgeVersion=String(current?.currentKnowledgeVersion??'').trim();
  const narrativeStale=Boolean(current?.stale)
    || Boolean(sourceKnowledgeVersion && currentKnowledgeVersion && sourceKnowledgeVersion!==currentKnowledgeVersion);
  const addRows=(rows,kind,prefix,chapterField='chapter',statusOverride=null)=>{
    (rows??[]).forEach((row,index)=>{
      const id=runtimeRowId(prefix,row,index);
      nodes.push({
        id,kind,subtype:'runtime-record',
        label:String(row?.title??row?.text??row?.summary??row?.setup??id).slice(0,240),
        status:String(statusOverride??row?.status??'current'),
        provenance:{runtime:true},
        data:row
      });
      const chapter=Number(row?.[chapterField] ?? row?.chapterNumber ?? 0);
      if (chapter>0) edges.push(makeEdge('record_describes_chapter',id,chapterNodeId(chapter),{role:kind,optionalTarget:true}));
    });
  };

  // Development decisions are workflow memory, not CURRENT story truth.
  // Keep them visible for audit, but version/fingerprint them so legacy rows
  // cannot masquerade as authoritative canon in generic graph search.
  const currentDecisionKnowledgeVersion=String(knowledgeManifest?.version??'').trim() || null;
  for (const [index,row] of (decisions.rows??[]).entries()) {
    const explicitStatus=String(row?.status??'').toLowerCase();
    const sourceHashes=row?.sourceHashes && typeof row.sourceHashes==='object' ? row.sourceHashes : null;
    let sourceFresh=Boolean(sourceHashes && Object.keys(sourceHashes).length);
    if (sourceFresh) {
      for (const [relative,expected] of Object.entries(sourceHashes)) {
        if (!relative || String(relative).startsWith('.novelos/')) continue;
        try {
          const file=safeResolve(relative,{mustExist:true});
          if (expected && await fileHash(file)!==expected) { sourceFresh=false; break; }
        } catch { sourceFresh=false; break; }
      }
    }
    const decisionKnowledgeVersion=String(row?.knowledgeVersion??row?.contextKnowledgeVersion??'').trim() || null;
    const explicitlyHistorical=['retired','historical','superseded','rejected'].includes(explicitStatus) || Boolean(row?.supersededBy);
    const freshness=explicitlyHistorical
      ? 'historical'
      : !sourceHashes || !Object.keys(sourceHashes).length
        ? 'legacy-unversioned'
        : !sourceFresh
          ? 'stale-source'
          : decisionKnowledgeVersion && currentDecisionKnowledgeVersion && decisionKnowledgeVersion!==currentDecisionKnowledgeVersion
            ? 'version-mismatch'
            : 'verified-workflow-memory';
    const id=runtimeRowId('DECISION',row,index);
    nodes.push({
      id,
      kind:'decision',
      subtype:'workflow-memory',
      label:String(row?.text??row?.title??id).slice(0,240),
      status:freshness,
      provenance:{runtime:true},
      data:{
        ...row,
        authority:'workflow-memory-not-story-truth',
        freshness,
        currentKnowledgeVersion:currentDecisionKnowledgeVersion,
      }
    });
  }

  if (narrativeStale) {
    const quarantinedCount=(facts.rows??[]).length+(hooks.rows??[]).length+(summaries.rows??[]).length
      +Object.values(current.characters??{}).length+Object.values(current.locations??{}).length
      +Object.values(current.items??{}).length+Object.values(current.knowledge??{}).length;
    issues.push({
      severity:'warning',
      code:'stale-narrative-runtime-excluded',
      message:`Narrative runtime đang stale so với source CURRENT; ${quarantinedCount} fact/hook/summary/state record không được materialize thành story truth hiện hành.`,
      sourceKnowledgeVersion:sourceKnowledgeVersion||null,
      currentKnowledgeVersion:currentKnowledgeVersion||null,
    });
    pendingSemanticMigrations.push({
      domain:'stale-narrative-runtime',
      count:quarantinedCount,
      sourceKnowledgeVersion:sourceKnowledgeVersion||null,
      currentKnowledgeVersion:currentKnowledgeVersion||null,
      message:'Narrative runtime stale được giữ trong .novelos để audit/history nhưng bị loại khỏi CURRENT story graph cho tới khi state được rebase/rewrite hợp lệ.'
    });
  } else {
    addRows(facts.rows,'fact','FACT');
    addRows(hooks.rows,'hook','HOOK');
    addRows(summaries.rows,'chapter-summary','SUMMARY');
    if ((hooks.rows??[]).length) pendingSemanticMigrations.push({domain:'hooks',count:hooks.rows.length,message:'Hook runtime đã là graph node nhưng chưa tự động đồng nhất với phục bút; nếu hook là phục bút, cần map thành FORESHADOW-NODE với placement/payoff edges.'});
    for (const [domain,rows] of Object.entries({characters:current.characters??{},locations:current.locations??{},items:current.items??{},knowledge:current.knowledge??{}})) {
      for (const [key,value] of Object.entries(rows??{})) {
        const id=`STATE--${slug(domain)}--${slug(key)}`;
        nodes.push({id,kind:'narrative-state',subtype:domain,label:key,status:'current',provenance:{runtime:true},data:value});
      }
    }
  }

  if ((legacyForeshadow.records??[]).length) {
    addRows(legacyForeshadow.records,'legacy-foreshadow-observation','LEGACY-FS','chapter','legacy');
    pendingSemanticMigrations.push({domain:'legacy-derived-foreshadowing',count:legacyForeshadow.records.length,message:'Phục bút heuristic từ deriveState chỉ là observation legacy, không phải CURRENT story truth; cần migrate nếu còn dùng.'});
  }
  return {
    nodes,edges,pendingSemanticMigrations,issues,
    freshness:{
      narrativeStale,
      sourceKnowledgeVersion:sourceKnowledgeVersion||null,
      currentKnowledgeVersion:currentKnowledgeVersion||null,
    }
  };
}

const OUTLINE_RESOLUTION_ORDER = ['spine','phase','arc','sequence','chapter-map'];

function outlineResolution(node) {
  return normalize(node?.type || 'freeform');
}

function outlineResolutionRank(node) {
  const rank=OUTLINE_RESOLUTION_ORDER.indexOf(outlineResolution(node));
  return rank<0 ? Number.MAX_SAFE_INTEGER : rank;
}

function outlineParentCycle(node,byId) {
  const seen=new Set([node.id]);
  let cursor=node.parentId;
  while(cursor) {
    if(seen.has(cursor)) return true;
    seen.add(cursor);
    cursor=byId.get(cursor)?.parentId??null;
  }
  return false;
}

function validateOutlineNodes(nodes, sourceNodeIds) {
  const issues=[];
  const byId=new Map();
  for (const node of nodes) {
    if (byId.has(node.id)) issues.push({severity:'critical',nodeId:node.id,code:'duplicate-outline-id',message:`Trùng outline node ID ${node.id}.`});
    byId.set(node.id,node);
  }
  for (const node of nodes) {
    if (!node.type) {
      issues.push({severity:'warning',nodeId:node.id,code:'missing-outline-resolution',message:'Thiếu Type/Resolution; NovelOS vẫn giữ node như outline tự do.'});
    } else if (!OUTLINE_RESOLUTION_ORDER.includes(outlineResolution(node))) {
      issues.push({severity:'warning',nodeId:node.id,code:'custom-outline-resolution',message:`Resolution ${node.type} không nằm trong bộ gợi ý spine → phase → arc → sequence → chapter-map; vẫn được giữ như custom resolution.`});
    }
    if (!node.status) issues.push({severity:'warning',nodeId:node.id,code:'missing-outline-status',message:'Thiếu Status/Trạng thái; đây là quality warning, không chặn sáng tác.'});

    if (node.parentId) {
      const parent=byId.get(node.parentId);
      if (!parent) {
        issues.push({severity:'warning',nodeId:node.id,code:'outline-parent-missing',message:`Parent ${node.parentId} chưa tồn tại trong outline CURRENT; node vẫn được giữ như orphan tạm thời.`});
      } else {
        const parentRank=outlineResolutionRank(parent);
        const childRank=outlineResolutionRank(node);
        if (Number.isFinite(parentRank) && Number.isFinite(childRank) && childRank<=parentRank) {
          issues.push({severity:'warning',nodeId:node.id,code:'outline-resolution-not-deeper',message:`Child ${node.id} (${node.type}) không sâu hơn parent ${parent.id} (${parent.type}); kiểm tra hierarchy nếu đây không phải chủ ý.`});
        }
      }
      if (outlineParentCycle(node,byId)) {
        issues.push({severity:'critical',nodeId:node.id,code:'outline-parent-cycle',message:`Hierarchy outline có cycle bắt đầu tại ${node.id}.`});
      }
    }

    const isArcLike=['arc','sequence','chapter-map'].includes(outlineResolution(node));
    if (isArcLike && node.characterRefs.length===0 && !node.derivedFromChapterPath) issues.push({severity:'warning',nodeId:node.id,code:'missing-character-node',message:'Outline chi tiết nên liên kết ít nhất một character node nếu thật sự dùng nhân vật cụ thể.'});
    if (isArcLike && node.worldRefs.length===0 && !node.derivedFromChapterPath) issues.push({severity:'warning',nodeId:node.id,code:'missing-world-node',message:'Outline chi tiết nên liên kết world/geography/faction/canon khi cục thật sự phụ thuộc chúng.'});

    for (const [fieldName,target] of [['previousId',node.previousId],['nextId',node.nextId]]) {
      if (target && !byId.has(target)) issues.push({severity:'warning',nodeId:node.id,code:'broken-outline-sibling-link',message:`${fieldName} trỏ tới outline node chưa tồn tại: ${target}.`});
    }
    for (const target of [...node.characterRefs,...node.worldRefs,...node.canonRefs]) {
      if (!sourceNodeIds.has(sourceNodeId(target))) issues.push({severity:'critical',nodeId:node.id,code:'broken-canon-node-link',message:`Canon source chưa có node trong graph: ${target}.`});
    }

    const gate=normalize(node.chapterizationGate);
    if (/^ready/.test(gate) && isArcLike) {
      const required=[
        ['arcRole',node.arcRole],['startState',node.startState],['nearDesire',node.nearDesire],['stakes',node.stakes],
        ['opposition',node.opposition],['actionChain',node.actionChain],['resistance',node.resistance],
        ['turningPoint',node.turningPoint],['climax',node.climax],['endState',node.endState],
        ['relationshipMovement',node.relationshipMovement],['capabilityMovement',node.capabilityMovement],['worldMovement',node.worldMovement],
        ['readerFeeling',node.readerFeeling],['continuityIn',node.continuityIn],['continuityOut',node.continuityOut],
        ['bugAudit',node.bugAudit],['canonAudit',node.canonAudit],['flowAudit',node.flowAudit],['reviewState',node.reviewState]
      ];
      for (const [name,value] of required) if (!String(value??'').trim()) issues.push({severity:'warning',nodeId:node.id,code:'ready-missing-field',message:`Outline ${node.type} khai READY nhưng thiếu ${name}; chapterization vẫn được phép với warning.`});
    }
  }
  return issues;
}

function outlineListGroups(outlineNodes) {
  const rows=[...(outlineNodes??[])];
  if (!rows.length) return [];
  const groups=new Map();
  for(const row of rows) {
    const key=`${row.parentId??'ROOT'}|${outlineResolution(row)}`;
    const group=groups.get(key)??{parentId:row.parentId??null,resolution:outlineResolution(row),rows:[]};
    group.rows.push(row);
    groups.set(key,group);
  }
  const results=[];
  for(const group of groups.values()) {
    const members=group.rows;
    const ids=new Set(members.map((x)=>x.id));
    const heads=members.filter((x)=>!x.previousId || !ids.has(x.previousId)).map((x)=>x.id);
    const tails=members.filter((x)=>!x.nextId || !ids.has(x.nextId)).map((x)=>x.id);
    const ordered=[];
    const seen=new Set();
    const byId=new Map(members.map((x)=>[x.id,x]));
    for(const head of heads) {
      let cursor=head;
      while(cursor && ids.has(cursor) && !seen.has(cursor)) {
        seen.add(cursor);
        ordered.push(cursor);
        cursor=byId.get(cursor)?.nextId??null;
      }
    }
    for(const row of members) if(!seen.has(row.id)) ordered.push(row.id);
    results.push({
      parentId:group.parentId,
      resolution:group.resolution,
      nodeCount:members.length,
      headIds:heads,
      tailIds:tails,
      nodeIds:ordered,
    });
  }
  return results.sort((a,b)=>{
    const ar=OUTLINE_RESOLUTION_ORDER.indexOf(a.resolution), br=OUTLINE_RESOLUTION_ORDER.indexOf(b.resolution);
    return (ar<0?999:ar)-(br<0?999:br) || String(a.parentId??'').localeCompare(String(b.parentId??''),'vi');
  });
}

function outlineSequenceOrder(nodes, edges, rawOutlineNodes=[]) {
  const outlines=nodes.filter((node)=>node.kind==='outline');
  const byId=new Map(outlines.map((node)=>[node.id,node]));
  const baseline=[...new Set([
    ...outlineListGroups(rawOutlineNodes).flatMap((list)=>list.nodeIds),
    ...outlines.map((node)=>node.id),
  ])].filter((id)=>byId.has(id));
  const edgeNext=new Map(edges.filter((edge)=>edge.kind==='sequence_next'&&edge.scope==='outline')
    .map((edge)=>[edge.from,edge.to]));
  const next=new Map(outlines.map((node)=>[node.id,
    Object.hasOwn(node.data??{},'next')?node.data.next:edgeNext.get(node.id)??null]));
  const incoming=new Set([...next.values()].filter((id)=>byId.has(id)));
  const ordered=[];
  const visited=new Set();
  const walk=(start)=>{
    let cursor=start;
    while(byId.has(cursor)&&!visited.has(cursor)) {
      visited.add(cursor);
      ordered.push(cursor);
      cursor=next.get(cursor);
    }
  };
  for(const id of baseline) if(!incoming.has(id)) walk(id);
  for(const id of baseline) walk(id);
  return ordered;
}

function outlineHierarchyProjection(nodes,edges) {
  const outlineNodes=nodes.filter((node)=>node.kind==='outline');
  const byId=new Map(outlineNodes.map((node)=>[node.id,node]));
  const parentByChild=new Map(
    edges.filter((edge)=>edge.kind==='outline_parent').map((edge)=>[edge.from,edge.to])
  );
  const childrenByParent=new Map();
  for(const node of outlineNodes) {
    const parentId=parentByChild.get(node.id)??null;
    const key=parentId??'ROOT';
    const rows=childrenByParent.get(key)??[];
    rows.push(node.id);
    childrenByParent.set(key,rows);
  }
  const depthMemo=new Map();
  const depthOf=(id,trail=new Set())=>{
    if(depthMemo.has(id)) return depthMemo.get(id);
    if(trail.has(id)) return 0;
    const parent=parentByChild.get(id);
    if(!parent || !byId.has(parent)) {depthMemo.set(id,0);return 0;}
    const next=new Set(trail);next.add(id);
    const depth=1+depthOf(parent,next);
    depthMemo.set(id,depth);
    return depth;
  };
  const roots=outlineNodes.filter((node)=>!parentByChild.has(node.id)).map((node)=>node.id);
  return {
    roots,
    maxDepth:outlineNodes.length?Math.max(...outlineNodes.map((node)=>depthOf(node.id))):0,
    parentByChild:Object.fromEntries(parentByChild),
    childrenByParent:Object.fromEntries([...childrenByParent].map(([key,value])=>[key,value])),
    depths:Object.fromEntries(outlineNodes.map((node)=>[node.id,depthOf(node.id)])),
  };
}

function linkedListProjection(nodes,edges,scope) {
  const rows=nodes.filter((node)=>node.kind===scope);
  if (!rows.length) return {nodeCount:0,headIds:[],tailIds:[],nodeIds:[]};
  const ids=new Set(rows.map((node)=>node.id));
  const relevant=edges.filter((edge)=>edge.kind==='sequence_next'&&edge.scope===scope&&ids.has(edge.from)&&ids.has(edge.to));
  const next=new Map(relevant.map((edge)=>[edge.from,edge.to]));
  const incoming=new Set(relevant.map((edge)=>edge.to));
  const heads=rows.filter((node)=>!incoming.has(node.id)).map((node)=>node.id);
  const tails=rows.filter((node)=>!next.has(node.id)).map((node)=>node.id);
  const ordered=[]; const seen=new Set();
  for (const head of heads) {
    let cursor=head;
    while(cursor&&!seen.has(cursor)) { seen.add(cursor); ordered.push(cursor); cursor=next.get(cursor); }
  }
  for (const node of rows) if(!seen.has(node.id)) ordered.push(node.id);
  return {nodeCount:rows.length,headIds:heads,tailIds:tails,nodeIds:ordered};
}

function classifyForeshadowState(node,validEdges) {
  const placementOutline=validEdges.filter((e)=>e.kind==='foreshadow_outline_placement'&&e.from===node.id);
  const payoffOutline=validEdges.filter((e)=>e.kind==='foreshadow_outline_payoff'&&e.from===node.id);
  const placementChapter=validEdges.filter((e)=>e.kind==='foreshadow_chapter_placement'&&e.from===node.id);
  const payoffChapter=validEdges.filter((e)=>e.kind==='foreshadow_chapter_payoff'&&e.from===node.id);
  const outlineMappingState=placementOutline.length===1&&payoffOutline.length===1?'MAPPED':'INCOMPLETE_UNPAID';
  const narrativeState=placementChapter.length>0&&payoffChapter.length>0?'PAID':'UNPAID';
  const lifecycleState=outlineMappingState!=='MAPPED'
    ? 'INCOMPLETE_UNPAID'
    : narrativeState==='PAID' ? 'PAID' : 'MAPPED_UNPAID';
  return {
    lifecycleState,
    outlineMappingState,
    narrativeState,
    placementOutlineCount:placementOutline.length,
    payoffOutlineCount:payoffOutline.length,
    placementChapterCount:placementChapter.length,
    payoffChapterCount:payoffChapter.length,
  };
}

function validateSequenceEdges(nodes,edges,scope) {
  const issues=[];
  const relevant=edges.filter((e)=>e.kind==='sequence_next'&&e.scope===scope);
  const outgoing=new Map(),incoming=new Map();
  for (const edge of relevant) {
    const out=outgoing.get(edge.from)??[]; out.push(edge); outgoing.set(edge.from,out);
    const inc=incoming.get(edge.to)??[]; inc.push(edge); incoming.set(edge.to,inc);
  }
  for (const [id,rows] of outgoing) if (rows.length>1) issues.push({severity:'critical',nodeId:id,code:`${scope}-linked-list-branch-out`,message:`${scope} linked list có hơn một next edge từ ${id}.`});
  for (const [id,rows] of incoming) if (rows.length>1) issues.push({severity:'critical',nodeId:id,code:`${scope}-linked-list-branch-in`,message:`${scope} linked list có hơn một previous edge vào ${id}.`});
  const next=new Map(relevant.map((e)=>[e.from,e.to]));
  for (const node of nodes.filter((n)=>scope==='outline'?n.kind==='outline':n.kind==='chapter')) {
    const seen=new Set(); let cursor=node.id;
    while (next.has(cursor)) {
      if (seen.has(cursor)) {
        issues.push({severity:'critical',nodeId:node.id,code:`${scope}-linked-list-cycle`,message:`${scope} linked list có cycle tại ${cursor}.`});
        break;
      }
      seen.add(cursor); cursor=next.get(cursor);
    }
  }
  return issues;
}

function mapSourceRefsFromNodes(graph,nodeIds=[]) {
  const byId=new Map((graph?.nodes??[]).map((n)=>[n.id,n]));
  const out={characters:new Set(),world:new Set(),canon:new Set()};
  for (const id of uniq(nodeIds)) {
    const node=byId.get(id);
    const source=node?.provenance?.sourceFile;
    if (!source) continue;
    if (node.kind==='character') out.characters.add(source);
    else if (['world','geography','faction'].includes(node.kind)) out.world.add(source);
    else out.canon.add(source);
  }
  return {characters:[...out.characters],world:[...out.world],canon:[...out.canon]};
}

export function outlineNodeView(graph) {
  const edges=graph?.edges??[];
  return (graph?.nodes??[]).filter((node)=>node.kind==='outline').map((node)=>{
    const next=edges.find((e)=>e.kind==='sequence_next'&&e.scope==='outline'&&e.from===node.id)?.to??null;
    const previous=edges.find((e)=>e.kind==='sequence_next'&&e.scope==='outline'&&e.to===node.id)?.from??null;
    const parentId=edges.find((e)=>e.kind==='outline_parent'&&e.from===node.id)?.to??node.data?.parentId??null;
    return {
      id:node.id,
      title:node.label,
      sourceFile:node.provenance?.sourceFile??'',
      line:node.provenance?.line??1,
      ...(node.data??{}),
      parentId,
      previousId:previous,
      nextId:next,
      canonNodeIds:edges.filter((e)=>e.from===node.id&&e.kind==='outline_links_canon').map((e)=>e.to),
      readyForChapterization:Boolean(node.data?.readyForChapterization),
      issues:(graph?.issues??[]).filter((issue)=>issue.nodeId===node.id),
    };
  });
}

export function outlineGraphStatusFromGraph(graph) {
  const nodes=outlineNodeView(graph);
  const issues=(graph?.issues??[]).filter((issue)=>issue.nodeId&&nodes.some((n)=>n.id===issue.nodeId));
  const lists=graph?.linkedLists?.outline??[];
  return {
    schemaVersion:'2.0',
    generatedAt:graph?.generatedAt??null,
    status:issues.some((x)=>x.severity==='critical')?'warning':'healthy',
    nodeCount:nodes.length,
    readyNodeIds:nodes.filter((n)=>n.readyForChapterization).map((n)=>n.id),
    blockedNodeIds:nodes.filter((n)=>!n.readyForChapterization).map((n)=>n.id),
    headIds:lists.flatMap((x)=>x.headIds??[]),
    tailIds:lists.flatMap((x)=>x.tailIds??[]),
    lists,
    hierarchy:graph?.linkedLists?.outlineHierarchy??{roots:[],maxDepth:0,parentByChild:{},childrenByParent:{},depths:{}},
    issues,
    nodes,
  };
}

export function inheritedOutlineCanonNodeIds(graph,nodeIds=[]) {
  const outlineIds=new Set((graph?.nodes??[]).filter((n)=>n.kind==='outline').map((n)=>n.id));
  const edges=graph?.edges??[];
  const out=new Set();
  for (const id of uniq(nodeIds)) {
    if (!outlineIds.has(id)) continue;
    for (const edge of edges) if(edge.from===id&&edge.kind==='outline_links_canon') out.add(edge.to);
  }
  return [...out];
}

export function sourceRefsForCanonNodeIds(graph,nodeIds=[]) {
  return mapSourceRefsFromNodes(graph,nodeIds);
}

export function inheritedOutlineRefs(graph,nodeIds=[]) {
  return sourceRefsForCanonNodeIds(graph,inheritedOutlineCanonNodeIds(graph,nodeIds));
}


export function buildOutlineLinkedListProjection(outlineNodes=[], sourcePaths=[]) {
  const sourceNodeIds=new Set((sourcePaths??[]).map((item)=>sourceNodeId(typeof item==='string'?item:item?.path)));
  const issues=validateOutlineNodes(outlineNodes,sourceNodeIds);
  const perNode=new Map();
  for(const issue of issues){const rows=perNode.get(issue.nodeId)??[];rows.push(issue);perNode.set(issue.nodeId,rows);}
  const ordered=outlineSequenceOrder((outlineNodes??[]).map((node)=>({
    id:node.id,kind:'outline',data:{next:node.nextId??null},
  })),[],outlineNodes);
  const successor=new Map(ordered.map((id,index)=>[id,ordered[index+1]??null]));
  const nodes=(outlineNodes??[]).map((node)=>({
    ...node,
    next:successor.get(node.id)??null,
    raw:undefined,
    readyForChapterization:isReadyChapterizationGate(node.chapterizationGate) && !(perNode.get(node.id)??[]).some((x)=>x.severity==='critical'),
    issues:perNode.get(node.id)??[],
  }));
  const lists=ordered.length?[{
    resolution:'all',nodeCount:ordered.length,
    headIds:ordered.slice(0,1),tailIds:ordered.slice(-1),nodeIds:ordered,
  }]:[];
  return {
    schemaVersion:'2.0',
    status:issues.some((x)=>x.severity==='critical')?'warning':'healthy',
    nodeCount:nodes.length,
    readyNodeIds:nodes.filter((n)=>n.readyForChapterization).map((n)=>n.id),
    blockedNodeIds:nodes.filter((n)=>!n.readyForChapterization).map((n)=>n.id),
    headIds:lists.flatMap((x)=>x.headIds??[]),
    tailIds:lists.flatMap((x)=>x.tailIds??[]),
    lists,
    issues,
    nodes,
  };
}

const OUTLINE_CANON_NODE_KINDS=new Set(['character','character-collection','artifact','artifact-collection','world','geography','faction','canon']);

function outlineCanonTarget(nodes,to) {
  const target=nodes.find((node)=>node.id===to);
  return target && OUTLINE_CANON_NODE_KINDS.has(target.kind) ? target : null;
}

export async function buildStoryGraphProjection({analyses=[],outlineNodes=[],foreshadowNodes=[],factionNodes=[],chapterCards=[],chapterUsageRows=[],sourceEdits=[],timelinePoints=[],timelineGeneration=null}={}) {
  const nodes=[]; const edges=[]; const issues=[];
  const sourcePaths=new Set((analyses??[]).map((row)=>String(row.path)));
  const sourceNodeIds=new Set();
  const semanticDetailPending=[];

  for (const analysis of analyses??[]) {
    const id=sourceNodeId(analysis.path);
    const classified=sourceKind(analysis.path,analysis.characterGraph);
    sourceNodeIds.add(id);
    nodes.push({
      id,
      kind:classified.kind,
      subtype:classified.subtype,
      label:sourceLabel(analysis.path),
      status:String(analysis.status??'current'),
      provenance:{sourceFile:analysis.path,line:1},
      data:{
        artifactKind:analysis.kind??null,
        sourceType:analysis.characterGraph?.sourceType??null,
        sourceTypes:analysis.characterGraph?.sourceTypes??[],
        ...(classified.kind==='style'?{
          singleton:true,
          singletonKey:`writing-style:${analysis.path}`,
          writingCategory:writingCategoryFor(analysis.path)??'style',
        }:{}),
      },
    });
    const semanticSplitCandidate =
      ['canon','world','geography','faction','artifact-collection'].includes(classified.kind)
      || classified.kind === 'character-collection';
    if (semanticSplitCandidate) {
      semanticDetailPending.push({
        nodeId:id,
        sourceFile:analysis.path,
        kind:classified.kind,
        message:'Source đã có node identity trong graph, nhưng có thể chứa nhiều entity/record nội bộ chưa được tách thành semantic child nodes.'
      });
    }
  }

  nodes.push({
    id:PROJECT_STYLE_NODE_ID,
    kind:'style',
    subtype:'project-style',
    label:'Phong cách dự án',
    status:'current',
    provenance:{derived:true},
    data:{singleton:true,singletonKey:'project-writing-style'},
  });
  for (const analysis of analyses??[]) {
    if (!String(analysis.path??'').replaceAll('\\','/').startsWith('writing-profile/')) continue;
    edges.push(makeEdge('style_includes',PROJECT_STYLE_NODE_ID,sourceNodeId(analysis.path),{scope:'style'}));
  }

  const factionIds=new Set();
  for (const raw of factionNodes??[]) {
    if (factionIds.has(raw.id) || nodes.some((node)=>node.id===raw.id)) {
      issues.push({severity:'critical',nodeId:raw.id,code:'duplicate-faction-node-id',message:`Trùng faction node ID ${raw.id}.`});
      continue;
    }
    factionIds.add(raw.id);
    nodes.push({
      id:raw.id,
      kind:'faction',
      subtype:'semantic-faction',
      label:raw.title,
      status:raw.status||'CURRENT',
      provenance:{sourceFile:raw.sourceFile,line:raw.line},
      data:{
        aliases:raw.aliases??[],
        note:raw.note??'',
        ownerSource:raw.sourceFile,
        semanticCoverage:'complete',
      },
    });
  }
  for (const raw of factionNodes??[]) {
    for (const parentId of uniq(raw.parentFactionIds)) {
      if (!factionIds.has(parentId)) {
        issues.push({severity:'critical',nodeId:raw.id,code:'faction-parent-missing',message:`Faction parent không tồn tại: ${parentId}.`});
        continue;
      }
      edges.push(makeEdge('faction_part_of',raw.id,parentId));
    }
  }

  for (const analysis of analyses??[]) {
    const from=sourceNodeId(analysis.path);
    const classified=sourceKind(analysis.path,analysis.characterGraph);
    if (classified.kind==='character') {
      const claims=[...inferredCharacterFactionRelations(analysis.path),...(analysis.characterGraph?.relations??[])];
      const seenClaims=new Set();
      for (const claim of claims) {
        const relationKind=claim.kind==='affiliated_with'?'character_affiliated_with_faction':'character_member_of_faction';
        const key=`${relationKind}|${claim.factionId}`;
        if (seenClaims.has(key)) continue;
        seenClaims.add(key);
        if (!factionIds.has(claim.factionId)) {
          issues.push({severity:'warning',nodeId:from,code:'character-faction-target-missing',message:`Character ${analysis.path} tham chiếu faction chưa có node: ${claim.factionId}.`});
          continue;
        }
        edges.push(makeEdge(relationKind,from,claim.factionId));
      }
    }
  }

  const analysisByPath=new Map((analyses??[]).map((analysis)=>[String(analysis.path),analysis]));
  const collectionMemberCounts=new Map();
  for (const analysis of analyses??[]) {
    const classified=sourceKind(analysis.path,analysis.characterGraph);
    if (classified.kind!=='character-collection') continue;
    const from=sourceNodeId(analysis.path);
    let count=0;
    for (const target of uniq(analysis.links??[])) {
      const targetAnalysis=analysisByPath.get(String(target));
      if (!targetAnalysis) continue;
      const targetClassified=sourceKind(targetAnalysis.path,targetAnalysis.characterGraph);
      if (targetClassified.kind!=='character') continue;
      edges.push(makeEdge('collection_has_member',from,sourceNodeId(target),{scope:'character-roster'}));
      count+=1;
    }
    if (count>0) collectionMemberCounts.set(analysis.path,count);
  }

  for (const analysis of analyses??[]) {
    const from=sourceNodeId(analysis.path);
    for (const target of uniq(analysis.links??[])) {
      const to=sourceNodeId(target);
      if (sourceNodeIds.has(to)) edges.push(makeEdge('source_references',from,to));
    }
  }

  const outlineIssues=validateOutlineNodes(outlineNodes,sourceNodeIds);
  issues.push(...outlineIssues);
  const outlineIssueMap=new Map();
  for(const issue of outlineIssues){const rows=outlineIssueMap.get(issue.nodeId)??[];rows.push(issue);outlineIssueMap.set(issue.nodeId,rows);}
  for (const raw of outlineNodes??[]) {
    const ready=isReadyChapterizationGate(raw.chapterizationGate) && !(outlineIssueMap.get(raw.id)??[]).some((x)=>x.severity==='critical');
    const {
      raw:_raw,
      parentId:sourceParentId,
      previousId:sourcePreviousId,
      nextId:sourceNextId,
      ...payload
    }=raw;
    nodes.push({
      id:raw.id,
      kind:'outline',
      subtype:raw.type||'arc',
      label:raw.title,
      status:raw.status||'unknown',
      provenance:{sourceFile:raw.sourceFile,line:raw.line},
      data:{
        ...payload,
        parentId:sourceParentId??null,
        resolution:outlineResolution(raw),
        sourceAssertions:{
          parentId:sourceParentId??null,
          previousId:sourcePreviousId??null,
          nextId:sourceNextId??null,
        },
        readyForChapterization:ready
      },
    });
    if(sourceParentId && outlineNodes.some((candidate)=>candidate.id===sourceParentId)) {
      edges.push(makeEdge('outline_parent',raw.id,sourceParentId,{scope:'outline'}));
    }
    if(raw.nextId) edges.push(makeEdge('sequence_next',raw.id,raw.nextId,{scope:'outline'}));
    for(const ref of raw.characterRefs??[]) {
      const to=sourceNodeId(ref);
      if(!sourceNodeIds.has(to)) continue;
      const target=outlineCanonTarget(nodes,to);
      if (!target || target.kind!=='character') {
        issues.push({severity:'critical',nodeId:raw.id,code:'outline-character-target-not-character-node',message:`Characters ref phải resolve tới character node: ${ref}.`});
        continue;
      }
      edges.push(makeEdge('outline_links_canon',raw.id,to,{role:'character'}));
    }
    for(const ref of raw.worldRefs??[]) {
      const to=sourceNodeId(ref);
      if(!sourceNodeIds.has(to)) continue;
      const target=outlineCanonTarget(nodes,to);
      if (!target) {
        issues.push({severity:'critical',nodeId:raw.id,code:'outline-world-target-not-canon-node',message:`World ref phải resolve tới canon/world/geography/faction node: ${ref}.`});
        continue;
      }
      const role=['world','geography','faction'].includes(target.kind)?target.kind:'canon';
      edges.push(makeEdge('outline_links_canon',raw.id,to,{role}));
    }
    for(const ref of raw.canonRefs??[]) {
      const to=sourceNodeId(ref);
      if(!sourceNodeIds.has(to)) continue;
      const target=outlineCanonTarget(nodes,to);
      if (!target) {
        issues.push({severity:'critical',nodeId:raw.id,code:'outline-canon-target-not-canon-node',message:`Canon bundle ref phải resolve tới character/world/geography/faction/canon node: ${ref}.`});
        continue;
      }
      edges.push(makeEdge('outline_links_canon',raw.id,to,{role:target.kind}));
    }
  }

  const usageByChapter=new Map((chapterUsageRows??[]).map((row)=>[Number(row.chapter),row]));
  const cardByChapter=new Map((chapterCards??[]).map((card)=>[Number(card.chapter),card]));
  const pointByChapter=new Map((timelinePoints??[]).map((point)=>[Number(point.chapter),point]));
  const timelineWrittenChapters=new Set((timelinePoints??[])
    .filter((point)=>point?.sourceStatus!=="planned" && Array.isArray(point?.projections) && point.projections.length)
    .map((point)=>Number(point.chapter)).filter((chapter)=>Number.isInteger(chapter)&&chapter>0));
  const chapterNumbers=uniq([
    ...(chapterCards??[]).map((x)=>String(Number(x.chapter))),
    ...(chapterUsageRows??[]).map((x)=>String(Number(x.chapter))),
    ...(timelinePoints??[]).map((x)=>String(Number(x.chapter))),
  ]).map(Number).filter((x)=>Number.isInteger(x)&&x>0).sort((a,b)=>a-b);
  for (const chapter of chapterNumbers) {
    const card=cardByChapter.get(chapter); const usage=usageByChapter.get(chapter);
    const point=pointByChapter.get(chapter);
    const settled=Boolean(usage)||timelineWrittenChapters.has(chapter);
    const title=card?.title??point?.title??'';
    nodes.push({
      id:chapterNodeId(chapter),
      kind:'chapter',
      subtype:settled?'settled':'planned',
      label:title?`Chương ${chapter} — ${title}`:`Chương ${chapter}`,
      status:settled?'settled':'planned',
      provenance:card?.file?{sourceFile:card.file,line:card.line??1}:{runtime:true},
      data:{chapter,title,summary:card?.summary??card?.plot??'',plannedOutlineNodeIds:uniq(card?.outlineNodeIds??point?.outlineNodeIds),settled},
    });
    for(const outlineId of uniq(card?.outlineNodeIds)) if(nodes.some((n)=>n.id===outlineId)||outlineNodes.some((n)=>n.id===outlineId)) {
      edges.push(makeEdge('chapter_candidate_outline',chapterNodeId(chapter),outlineId));
    }
    for(const outlineId of uniq(usage?.outlineNodeIds)) edges.push(makeEdge('chapter_uses_outline',chapterNodeId(chapter),outlineId));
    for(const canonId of uniq(usage?.canonNodeIds)) edges.push(makeEdge('chapter_uses_canon',chapterNodeId(chapter),canonId));
  }
  for(let i=0;i<chapterNumbers.length-1;i+=1) {
    const a=chapterNumbers[i],b=chapterNumbers[i+1];
    edges.push(makeEdge('sequence_next',chapterNodeId(a),chapterNodeId(b),{scope:'chapter'}));
    if(b!==a+1) issues.push({severity:'warning',nodeId:chapterNodeId(a),code:'chapter-linked-list-number-gap',message:`Chapter linked list nối ${a} → ${b}; số chương không liên tục.`});
  }

  // Character Projections are real Story Graph nodes projected from the
  // versioned chapter-state timeline (the owner). No separate graph writer:
  // the same checkpoint rebuild that creates projections materializes them
  // here, pinned to the timeline generation. Planned points are skipped by
  // the helper; stale projections keep their stale flag (AT-07).
  {
    const projectionLayer=projectTimelineProjectionNodes(timelinePoints??[],{generation:timelineGeneration,characterNodes:nodes});
    for(const node of projectionLayer.nodes) if(!nodes.some((existing)=>existing.id===node.id)) nodes.push(node);
    for(const edge of projectionLayer.edges) edges.push(makeEdge(edge.kind,edge.from,edge.to));
  }

  for (const raw of foreshadowNodes??[]) {
    nodes.push({
      id:raw.id,kind:'foreshadow',subtype:'foreshadow',label:raw.title,status:'derived',
      provenance:{sourceFile:raw.sourceFile,line:raw.line},
      data:{declaredStatus:raw.declaredStatus??null,note:raw.note??'',placementOutlineIds:raw.placementOutlineIds,payoffOutlineIds:raw.payoffOutlineIds,placementChapters:raw.placementChapters,payoffChapters:raw.payoffChapters}
    });
    if((raw.placementOutlineIds??[]).length>1) issues.push({severity:'critical',nodeId:raw.id,code:'foreshadow-multiple-primary-placement',message:'Một phục bút chỉ có tối đa một primary placement outline edge.'});
    if((raw.payoffOutlineIds??[]).length>1) issues.push({severity:'critical',nodeId:raw.id,code:'foreshadow-multiple-primary-payoff',message:'Một phục bút chỉ có tối đa một primary payoff outline edge.'});
    for(const id of raw.placementOutlineIds??[]) {
      if(outlineNodes.some((n)=>n.id===id)) edges.push(makeEdge('foreshadow_outline_placement',raw.id,id));
      else issues.push({severity:'critical',nodeId:raw.id,code:'foreshadow-broken-placement-outline',message:`Placement outline node không tồn tại: ${id}.`});
    }
    for(const id of raw.payoffOutlineIds??[]) {
      if(outlineNodes.some((n)=>n.id===id)) edges.push(makeEdge('foreshadow_outline_payoff',raw.id,id));
      else issues.push({severity:'critical',nodeId:raw.id,code:'foreshadow-broken-payoff-outline',message:`Payoff outline node không tồn tại: ${id}.`});
    }
    for(const chapter of raw.placementChapters??[]) {
      if(chapterNumbers.includes(chapter)) edges.push(makeEdge('foreshadow_chapter_placement',raw.id,chapterNodeId(chapter)));
      else issues.push({severity:'warning',nodeId:raw.id,code:'foreshadow-placement-chapter-not-created',message:`Chương đặt ${chapter} chưa có chapter node CURRENT; edge chưa được materialize.`});
    }
    for(const chapter of raw.payoffChapters??[]) {
      if(chapterNumbers.includes(chapter)) edges.push(makeEdge('foreshadow_chapter_payoff',raw.id,chapterNodeId(chapter)));
      else issues.push({severity:'warning',nodeId:raw.id,code:'foreshadow-payoff-chapter-not-created',message:`Chương trả ${chapter} chưa có chapter node CURRENT; edge chưa được materialize.`});
    }
    if((raw.placementChapters??[]).length && (raw.payoffChapters??[]).length && Math.min(...raw.payoffChapters)<Math.min(...raw.placementChapters)) {
      issues.push({severity:'critical',nodeId:raw.id,code:'foreshadow-payoff-before-placement',message:'Chương trả phục bút đứng trước chương đặt.'});
    }
  }

  const runtime=await runtimeStoryLayer();
  for(const node of runtime.nodes) if(!nodes.some((x)=>x.id===node.id)) nodes.push(node);
  for(const edge of runtime.edges) edges.push(edge);
  issues.push(...(runtime.issues??[]));

  const edited=applyStoryGraphSourceEdits({nodes,edges},sourceEdits);
  nodes.length=0; nodes.push(...edited.nodes);
  edges.length=0; edges.push(...edited.edges);
  const sourceDeletedNodeIds=new Set(edited.deletedNodeIds);

  // Explicit semantic nodes keep their editable JSON file as editor provenance,
  // while data.ownerSource / data.ownerSources points back to the real story
  // owner. Materialize that provenance as graph edges so owner relationships do
  // not live only in opaque payload metadata.
  for (const node of nodes) {
    const owners=uniq([
      node?.data?.ownerSource,
      ...(Array.isArray(node?.data?.ownerSources)?node.data.ownerSources:[]),
    ]);
    for (const owner of owners) {
      const to=sourceNodeId(owner);
      if (sourceNodeIds.has(to) && node.id!==to) {
        edges.push(makeEdge('semantic_owner_source',node.id,to,{role:'provenance'}));
      } else if (owner && !sourceNodeIds.has(to)) {
        issues.push({
          severity:'warning',
          nodeId:node.id,
          code:'semantic-owner-source-missing',
          message:`Semantic node ${node.id} khai owner source chưa có source node: ${owner}.`
        });
      }
    }
  }

  const nodeIds=new Set(nodes.map((n)=>n.id));
  const validEdges=[];
  for(const edge of edges) {
    if(!nodeIds.has(edge.from)) {
      issues.push({severity:'critical',edgeId:edge.id,code:'edge-missing-source',message:`Edge ${edge.kind} thiếu source node ${edge.from}.`});
      continue;
    }
    if(!nodeIds.has(edge.to)) {
      if(edge.optionalTarget) {
        issues.push({severity:'warning',edgeId:edge.id,nodeId:edge.from,code:'edge-target-not-materialized',message:`Edge ${edge.kind} chờ target node ${edge.to}.`});
        continue;
      }
      issues.push({severity:'critical',edgeId:edge.id,nodeId:edge.from,code:'edge-missing-target',message:`Edge ${edge.kind} thiếu target node ${edge.to}.`});
      continue;
    }
    validEdges.push(edge);
  }

  const outlineOrder=outlineSequenceOrder(nodes,validEdges,outlineNodes);
  for(let index=0;index<outlineOrder.length;index+=1) {
    const node=nodes.find((row)=>row.id===outlineOrder[index]);
    node.data={...node.data,next:outlineOrder[index+1]??null};
  }
  for(let index=validEdges.length-1;index>=0;index-=1) {
    const edge=validEdges[index];
    if(edge.kind==='sequence_next'&&edge.scope==='outline') {
      validEdges.splice(index,1);
    }
  }
  validEdges.push(...outlineOrder.slice(1).map((id,index)=>
    makeEdge('sequence_next',outlineOrder[index],id,{scope:'outline'})));
  issues.push(...validateSequenceEdges(nodes,validEdges,'outline'));
  issues.push(...validateSequenceEdges(nodes,validEdges,'chapter'));

  const duplicateNodeIds=[];
  const seenNodeIds=new Set();
  for (const node of nodes) {
    if (seenNodeIds.has(node.id)) duplicateNodeIds.push(node.id);
    else seenNodeIds.add(node.id);
  }
  for (const id of uniq(duplicateNodeIds)) {
    issues.push({severity:'critical',nodeId:id,code:'duplicate-graph-node-id',message:`Graph node ID bị trùng: ${id}.`});
  }

  const dedupedEdges=[];
  const seenEdgeIds=new Set();
  for (const edge of validEdges) {
    if (seenEdgeIds.has(edge.id)) continue;
    seenEdgeIds.add(edge.id);
    dedupedEdges.push(edge);
  }
  validEdges.length=0;
  validEdges.push(...dedupedEdges);

  for(const node of nodes.filter((n)=>n.kind==='foreshadow')) {
    const derived=classifyForeshadowState(node,validEdges);
    node.status=derived.lifecycleState;
    node.data={...node.data,...derived};
  }

  const ungraphedSourceFiles=(analyses??[]).map((x)=>x.path).filter((p)=>
    !sourceDeletedNodeIds.has(sourceNodeId(p)) && !nodes.some((n)=>n.provenance?.sourceFile===p)
  );
  if(ungraphedSourceFiles.length) issues.push({severity:'critical',code:'ungraphed-source-data',message:`Có ${ungraphedSourceFiles.length} source file chưa có node trong graph.`,paths:ungraphedSourceFiles.slice(0,100)});

  const outlineLists=outlineOrder.length?[{
    resolution:'all',nodeCount:outlineOrder.length,
    headIds:outlineOrder.slice(0,1),tailIds:outlineOrder.slice(-1),nodeIds:outlineOrder,
  }]:[];
  const outlineHierarchy=outlineHierarchyProjection(nodes,validEdges);
  for(const node of nodes.filter((item)=>item.kind==='outline')) {
    node.data={...node.data,outlineDepth:Number(outlineHierarchy.depths?.[node.id]??0)};
  }
  const linkedNodes=embedNodeLinks(nodes,validEdges);
  nodes.length=0; nodes.push(...linkedNodes);
  const visualEdges=projectNodeLinks(nodes);
  validEdges.length=0; validEdges.push(...visualEdges);
  const chapterList=linkedListProjection(nodes,validEdges,'chapter');

  // Semantic graph source nodes can declare the canon owner(s) they split from.
  // Child-level semanticCoverage never clears an owner by itself: a large owner
  // can have one fully modeled child while still containing many unmodeled
  // entities/relations. Only the explicit owner-level declaration
  // data.semanticOwnerCoverage="complete" may clear the owner's pending row.
  const semanticOwnerCoverage=new Map();
  for (const node of nodes) {
    const owners=uniq([
      node?.data?.ownerSource,
      ...(Array.isArray(node?.data?.ownerSources)?node.data.ownerSources:[]),
    ]);
    for (const owner of owners) {
      const current=semanticOwnerCoverage.get(owner)??{childNodeIds:[],complete:false};
      current.childNodeIds.push(node.id);
      if (String(node?.data?.semanticOwnerCoverage??'').toLowerCase()==='complete') current.complete=true;
      semanticOwnerCoverage.set(owner,current);
    }
  }
  const semanticDetailRows=semanticDetailPending.map((row)=>{
    const coverage=semanticOwnerCoverage.get(row.sourceFile);
    const linkedCollectionMembers=collectionMemberCounts.get(row.sourceFile)??0;
    const collectionComplete=row.kind==='character-collection' && linkedCollectionMembers>0;
    if (coverage) {
      return {
        ...row,
        semanticChildCount:coverage.childNodeIds.length,
        semanticChildNodeIds:coverage.childNodeIds.slice(0,100),
        semanticCoverage:(coverage.complete||collectionComplete)?'complete':'partial',
        ...(linkedCollectionMembers?{linkedCollectionMembers}:{}),
      };
    }
    return {
      ...row,
      semanticCoverage:collectionComplete?'complete':undefined,
      ...(linkedCollectionMembers?{linkedCollectionMembers}:{}),
    };
  }).filter((row)=>row.semanticCoverage!=='complete');
  const pendingSemanticMigrations=[...semanticDetailRows,...runtime.pendingSemanticMigrations]
    .filter((row)=>!row.nodeId || !sourceDeletedNodeIds.has(row.nodeId));
  const critical=issues.filter((x)=>x.severity==='critical').length;
  const warning=issues.filter((x)=>x.severity==='warning').length;
  return {
    schemaVersion:'2.0',
    generatedAt:nowIso(),
    status:critical?'error':warning?'warning':'healthy',
    counts:{
      nodes:nodes.length,edges:validEdges.length,sourceNodes:sourceNodeIds.size,
      outlineNodes:nodes.filter((n)=>n.kind==='outline').length,
      chapterNodes:nodes.filter((n)=>n.kind==='chapter').length,
      foreshadowNodes:nodes.filter((n)=>n.kind==='foreshadow').length,
      projectionNodes:nodes.filter((n)=>n.kind==='character-projection').length,
      canonLikeNodes:nodes.filter((n)=>['canon','character','character-collection','artifact','artifact-collection','world','geography','faction'].includes(n.kind)).length,
      criticalIssues:critical,warnings:warning,
    },
    coverage:{
      indexedSourceFiles:(analyses??[]).length,
      sourceNodes:sourceNodeIds.size,
      ungraphedSourceFiles,
      pendingSemanticMigrations,
      semanticizedSourceFiles:[...semanticOwnerCoverage.entries()].map(([sourceFile,value])=>({
        sourceFile,
        semanticChildCount:value.childNodeIds.length,
        semanticCoverage:value.complete?'complete':'partial',
      })).sort((a,b)=>a.sourceFile.localeCompare(b.sourceFile,'vi')),
      runtimeNarrative:runtime.freshness??{narrativeStale:false,sourceKnowledgeVersion:null,currentKnowledgeVersion:null},
    },
    linkedLists:{outline:outlineLists,outlineHierarchy,chapter:chapterList},
    issues,
    nodes,
    edges:validEdges,
  };
}

export const CHAPTER_STATE_TIMELINE_FILE = path.join(RUNTIME, 'state', 'timeline', 'chapter-state-timeline.json');

export async function persistStoryGraph(input={}) {
  await ensureDir(path.dirname(STORY_GRAPH_FILE));
  // The timeline checkpoint is the projection owner. Unless the caller passes
  // explicit points, materialize projection nodes from the timeline file on
  // disk so the persisted graph always carries the latest checkpoint state.
  let timelinePoints=input.timelinePoints;
  let timelineGeneration=input.timelineGeneration;
  if (timelinePoints === undefined) {
    timelinePoints=[];
    timelineGeneration=null;
    if (fs.existsSync(CHAPTER_STATE_TIMELINE_FILE)) {
      try {
        const timeline=await readJson(CHAPTER_STATE_TIMELINE_FILE);
        if (Array.isArray(timeline?.chapters)) {
          timelinePoints=timeline.chapters;
          timelineGeneration={timelineGeneratedAt:timeline?.generatedAt??null,sourceKnowledgeVersion:timeline?.sourceKnowledgeVersion??null};
        }
      } catch { timelinePoints=[]; timelineGeneration=null; }
    }
  }
  const graph=await buildStoryGraphProjection({...input,timelinePoints,timelineGeneration});
  await writeJson(STORY_GRAPH_FILE,graph);
  return graph;
}

export async function storyGraphStatus() {
  if(!fs.existsSync(STORY_GRAPH_FILE)) return {
    schemaVersion:'2.0',generatedAt:null,status:'unknown',
    counts:{nodes:0,edges:0,sourceNodes:0,outlineNodes:0,chapterNodes:0,foreshadowNodes:0,projectionNodes:0,canonLikeNodes:0,criticalIssues:0,warnings:0},
    coverage:{indexedSourceFiles:0,sourceNodes:0,ungraphedSourceFiles:[],pendingSemanticMigrations:[]},
    linkedLists:{outline:[],outlineHierarchy:{roots:[],maxDepth:0,parentByChild:{},childrenByParent:{},depths:{}},chapter:{nodeCount:0,headIds:[],tailIds:[],nodeIds:[]}},
    issues:[],nodes:[],edges:[]
  };
  const [graph,dirtyLedger]=await Promise.all([
    readJson(STORY_GRAPH_FILE),
    fs.existsSync(STORY_GRAPH_DIRTY_FILE)
      ? readJson(STORY_GRAPH_DIRTY_FILE)
      : Promise.resolve({schemaVersion:'1.0',entries:[]}),
  ]);
  return withDirtyNodeState(graph,dirtyLedger);
}

export async function outlineGraphStatus() {
  return outlineGraphStatusFromGraph(await storyGraphStatus());
}
