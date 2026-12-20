import {createHash} from 'node:crypto';

/**
 * Runtime-owned integrity check AFTER last prose-mutating skill and BEFORE
 * worldDelta / nodeUsage / persistence. It is not a second creative pipeline.
 */
const hash = (text) => createHash('sha256').update(String(text)).digest('hex');
const digits = (text) => [...String(text).matchAll(/\d+(?:[.,]\d+)*/gu)]
  .map(m=>m[0]).sort();
const negations = (text) => [...String(text).matchAll(/\b(?:không|chưa|chẳng|đừng|chớ|never|not)\b/giu)]
  .map(m=>m[0].toLowerCase()).sort();
const names = (text) => [...String(text).matchAll(/\b(?:[A-ZÀ-Ỹ][\p{Ll}\p{M}]+(?:\s+[A-ZÀ-Ỹ][\p{Ll}\p{M}]+){1,4})\b/gu)]
  .map(m=>m[0]).filter(x=>x.length>3).sort();

export function applyVietnameseFinalPass({
  before, proposed, language='vi', lockedTerms=[], sourceVersion,
  expectedSourceVersion=sourceVersion, allowAuthorSkip=false,
}={}) {
  if (typeof before!=='string' || !before.trim()) throw new Error('VIETNAMESE_FINAL_INPUT_MISSING');
  if (sourceVersion && expectedSourceVersion!==sourceVersion) throw new Error('VIETNAMESE_FINAL_SOURCE_STALE');
  const active = /^(vi|vietnamese)(?:[-_]|$)/iu.test(language) && !allowAuthorSkip;
  const after = active ? String(proposed??before) : before;
  if (!after.trim()) throw new Error('VIETNAMESE_FINAL_EMPTY_PROSE');
  const checks=['source_version','numbers','negations','named_entities','locked_terms'];
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const problems=[];
  if (!same(digits(before),digits(after))) problems.push('numeric_or_power_facts');
  if (!same(negations(before),negations(after))) problems.push('negation_polarity');
  if (!same(names(before),names(after))) problems.push('named_entities');
  for (const term of lockedTerms) {
    if (typeof term!=='string' || !term.trim()) continue;
    if (before.includes(term) && !after.includes(term)) problems.push('locked_term:'+term.slice(0,80));
  }
  if (problems.length) {
    const error=new Error('VIETNAMESE_FINAL_SEMANTIC_DRIFT: '+problems.join(','));
    error.code='VIETNAMESE_FINAL_SEMANTIC_DRIFT';
    throw error;
  }
  // This deterministic check is deliberately conservative, but not a claim of
  // complete semantic equivalence. A future model-backed semantic diff may add
  // further integrity controls; do not report a full semantic PASS.
  const unchanged=before===after;
  return {
    prose:after,
    evidence:{
      stage:active?'VIETNAMESE_FINAL':'SKIPPED',
      mode:active?'POLISH':'SKIP',
      status:active?(unchanged?'NO_MATERIAL_CHANGE':'APPLIED'):'SKIPPED',
      inputHash:hash(before),
      outputHash:hash(after),
      sourceVersion:sourceVersion??null,
      no_material_change:unchanged,
      changeSummary:unchanged?'no_material_change':'Vietnamese language polish only (runtime-guarded)',
      semanticInvariantsChecked:checks,
      semanticEquivalence:'PARTIAL_HEURISTIC',
      changedSpans:unchanged?[]:[{beforeHash:hash(before),afterHash:hash(after)}],
    },
  };
}

export function finalizeProseWithRollback(input) {
  try {return {...applyVietnameseFinalPass(input),rolledBack:false};}
  catch(error) {
    if (error?.code!=='VIETNAMESE_FINAL_SEMANTIC_DRIFT') throw error;
    const baseline=applyVietnameseFinalPass({...input,proposed:input.before});
    return {
      ...baseline,
      evidence:{
        ...baseline.evidence,
        status:'ROLLED_BACK',
        rejectedCandidateHash:hash(String(input.proposed??'')),
        rollbackReason:String(error.message),
      },
      rolledBack:true,reason:String(error.message),
    };
  }
}
