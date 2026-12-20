import fs from 'node:fs';
import path from 'node:path';
import {
  RUNTIME, ensureDir, nowIso, readJson, safeResolve, sha256, writeJson,
} from '@novelos/root/engine/lib/core.mjs';
import { withRuntimeLock, withRuntimeTransaction } from '@novelos/root/engine/lib/runtime-integrity.mjs';
import { storyGraphStatus } from '@novelos/root/engine/lib/story-graph-runtime.mjs';
import { syncStoryKnowledge } from '@novelos/root/engine/lib/story-runtime.mjs';

export const OUTLINE_PROPOSAL_FILE=path.join(RUNTIME,'plans','outlines','next-proposal.json');
export const LIVING_OUTLINE_PROPOSAL_ROOT=path.join(RUNTIME,'plans','outlines','living','proposals');
const SOURCE_SCHEMA='story-graph-source/v1';

function sourceName(id) {
  const readable=String(id??'')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g,'')
    .replace(/[^A-Za-z0-9._-]+/g,'-')
    .replace(/^-+|-+$/g,'')
    .slice(0,72)||'entity';
  return `${readable}--${sha256(String(id??'')).slice(0,12)}.json`;
}

function sourceRecord(entity,id,record) {
  return {
    relative:`story-graph/${entity}/${sourceName(id)}`,
    record,
  };
}

function outlineNextEdge(graph,anchorNodeId) {
  const anchor=(graph?.nodes??[]).find((node)=>node.id===anchorNodeId&&node.kind==='outline');
  if (anchor?.data && Object.hasOwn(anchor.data,'next')) {
    return anchor.data.next ? {to:anchor.data.next} : null;
  }
  return (graph?.edges??[]).find((edge)=>
    edge.kind==='sequence_next'&&edge.scope==='outline'&&edge.from===anchorNodeId
  )??null;
}

function safeSessionId(value) {
  const id=String(value??'').trim();
  if (!id) return null;
  if (!/^[A-Za-z0-9._-]+$/.test(id)) throw new Error('Living Outline sessionId chứa ký tự không hợp lệ.');
  return id;
}

function livingOutlineProposalFile(sessionId) {
  const id=safeSessionId(sessionId);
  return id ? path.join(LIVING_OUTLINE_PROPOSAL_ROOT,`${id}.json`) : null;
}

async function currentAiJobOutlineSessionId() {
  const jobId=String(process.env.NOVEL_OS_AI_JOB_ID??'').trim();
  if (!jobId || !/^[A-Za-z0-9._-]+$/.test(jobId)) return null;
  const file=path.join(RUNTIME,'runtime','ai-jobs',`${jobId}.json`);
  if (!fs.existsSync(file)) return null;
  try {
    const job=await readJson(file);
    return safeSessionId(job?.outlineSessionId);
  } catch {
    return null;
  }
}

async function requestedLivingOutlineSessionId(explicitSessionId=null) {
  return safeSessionId(explicitSessionId)??await currentAiJobOutlineSessionId();
}

export function assertOutlineProposalSession(proposal, expectedSessionId) {
  const expected=safeSessionId(expectedSessionId);
  if (!expected) return proposal;
  const actual=safeSessionId(proposal?.sourceLivingOutlineSessionId);
  if (actual!==expected) {
    throw new Error(`Outline proposal không thuộc Living Outline session ${expected}; hãy reload session trước khi duyệt.`);
  }
  return proposal;
}

export function buildApprovedOutlineSourceRecords({proposal,graph,knowledgeVersion}={}) {
  if (!proposal||proposal.status!=='proposal') throw new Error('Đề xuất dàn ý không ở trạng thái chờ duyệt.');
  if (String(proposal.knowledgeVersion??'')!==String(knowledgeVersion??'')) {
    throw new Error('knowledgeVersion đã thay đổi; hãy sinh lại đề xuất dàn ý.');
  }
  if (String(proposal.graphGeneratedAt??'')!==String(graph?.generatedAt??'')) {
    throw new Error('Story graph đã thay đổi kể từ lúc sinh đề xuất dàn ý.');
  }
  const nodes=graph?.nodes??[];
  const rootInsertion=proposal.insertionMode==='root';
  const anchor=rootInsertion ? null : nodes.find((node)=>node.id===proposal.anchorNodeId&&node.kind==='outline');
  if (!rootInsertion && !anchor) throw new Error(`Node dàn ý anchor không còn tồn tại: ${proposal.anchorNodeId}.`);
  if (rootInsertion && nodes.some((node)=>node.kind==='outline')) {
    throw new Error('Root outline proposal chỉ hợp lệ khi project chưa có outline node.');
  }
  if (nodes.some((node)=>node.id===proposal.node?.id)) throw new Error(`Node dàn ý đã tồn tại: ${proposal.node?.id}.`);
  const currentNext=rootInsertion ? null : outlineNextEdge(graph,proposal.anchorNodeId);
  if (!rootInsertion && (currentNext?.to??null)!==(proposal.anchorNextNodeId??null)) {
    throw new Error('Quan hệ next của node dàn ý anchor đã thay đổi; hãy sinh lại đề xuất.');
  }

  const characters=[],canons=[],motifs=[],resources=[];
  for (const canonNodeId of proposal.canonNodeIds??[]) {
    const canon=nodes.find((node)=>node.id===canonNodeId);
    if (!canon||!['canon','character','world','geography','faction'].includes(canon.kind)) {
      throw new Error(`Canon node trong đề xuất không còn hợp lệ: ${canonNodeId}.`);
    }
    (canon.kind==='character'?characters:canon.kind==='motif'?motifs:
      ['idea','research','skill','style'].includes(canon.kind)?resources:canons).push(canonNodeId);
  }
  const parentNodeId=String(proposal.parentNodeId??proposal.node?.data?.parentId??'').trim();
  if (parentNodeId && !nodes.some((node)=>node.id===parentNodeId&&node.kind==='outline')) {
    throw new Error(`Outline parent trong đề xuất không còn hợp lệ: ${parentNodeId}.`);
  }
  const nodeRecord=sourceRecord('nodes',proposal.node.id,{
    schemaVersion:SOURCE_SCHEMA,entity:'node',operation:'upsert',node:{
      ...proposal.node,
      status:'APPROVED',
      data:{...(proposal.node.data??{}),status:'APPROVED',
        next:proposal.anchorNextNodeId??null,parentId:parentNodeId||null,
        characters,canons,motifs,resources},
    },
  });
  const nodeRecords=[nodeRecord];
  if (!rootInsertion) {
    nodeRecords.push(sourceRecord('nodes',anchor.id,{
      schemaVersion:SOURCE_SCHEMA,entity:'node',operation:'upsert',node:{
        ...anchor,data:{...(anchor.data??{}),next:proposal.node.id},
      },
    }));
  }
  return {nodeRecord,nodeRecords};
}

export async function saveOutlineProposal(proposal) {
  await ensureDir(path.dirname(OUTLINE_PROPOSAL_FILE));
  const payload={schemaVersion:'1.0',status:'proposal',...proposal,updatedAt:nowIso()};
  await writeJson(OUTLINE_PROPOSAL_FILE,payload);
  const livingFile=livingOutlineProposalFile(payload.sourceLivingOutlineSessionId);
  if (livingFile) {
    await ensureDir(path.dirname(livingFile));
    await writeJson(livingFile,payload);
  }
  return payload;
}

export async function readOutlineProposal({livingOutlineSessionId=null}={}) {
  const requestedSessionId=await requestedLivingOutlineSessionId(livingOutlineSessionId);
  const livingFile=livingOutlineProposalFile(requestedSessionId);
  if (livingFile) {
    if (fs.existsSync(livingFile)) {
      return assertOutlineProposalSession(await readJson(livingFile),requestedSessionId);
    }
    if (!fs.existsSync(OUTLINE_PROPOSAL_FILE)) return null;
    const active=await readJson(OUTLINE_PROPOSAL_FILE);
    return safeSessionId(active?.sourceLivingOutlineSessionId)===requestedSessionId
      ? assertOutlineProposalSession(active,requestedSessionId)
      : null;
  }
  if (!fs.existsSync(OUTLINE_PROPOSAL_FILE)) return null;
  return readJson(OUTLINE_PROPOSAL_FILE);
}

export async function approveOutlineProposal({livingOutlineSessionId=null}={}) {
  return withRuntimeLock('outline-proposal-approval',async()=>{
    const requestedSessionId=await requestedLivingOutlineSessionId(livingOutlineSessionId);
    const proposal=await readOutlineProposal({livingOutlineSessionId:requestedSessionId});
    if (!proposal) {
      throw new Error(requestedSessionId
        ? `Không có outline proposal đang chờ duyệt cho Living Outline session ${requestedSessionId}.`
        : 'Không có đề xuất dàn ý đang chờ duyệt.');
    }
    assertOutlineProposalSession(proposal,requestedSessionId);
    const graph=await storyGraphStatus();
    const preflight=await syncStoryKnowledge({force:false,reason:'before-outline-proposal-approval'});
    const records=buildApprovedOutlineSourceRecords({proposal,graph,knowledgeVersion:preflight.knowledgeVersion});
    const livingFile=livingOutlineProposalFile(requestedSessionId);
    let activeProposal=null;
    if (fs.existsSync(OUTLINE_PROPOSAL_FILE)) {
      try { activeProposal=await readJson(OUTLINE_PROPOSAL_FILE); } catch { activeProposal=null; }
    }
    const updateActive=!requestedSessionId || activeProposal?.proposalId===proposal.proposalId;
    const proposalFiles=[livingFile,updateActive?OUTLINE_PROPOSAL_FILE:null].filter(Boolean);
    const files=[
      ...records.nodeRecords.map((item)=>safeResolve(item.relative)),
      ...proposalFiles,
    ];
    try {
      return await withRuntimeTransaction(`approve-outline-${proposal.node.id}`,files,async({transactionId})=>{
        await Promise.all([
          ...records.nodeRecords.map((item)=>writeJson(safeResolve(item.relative),item.record)),
        ]);
        const approved={...proposal,status:'approved',approvedAt:nowIso(),transactionId};
        await Promise.all(proposalFiles.map((file)=>writeJson(file,approved)));
        const synced=await syncStoryKnowledge({force:true,reason:'outline-proposal-approved'});
        return {
          ok:true,status:'approved',proposalId:proposal.proposalId,nodeId:proposal.node.id,
          sourceFiles:records.nodeRecords.map((item)=>item.relative),
          knowledgeVersion:synced.knowledgeVersion,transactionId,
        };
      });
    } catch (error) {
      await syncStoryKnowledge({force:true,reason:'outline-proposal-approval-rollback'}).catch(()=>null);
      throw error;
    }
  });
}
