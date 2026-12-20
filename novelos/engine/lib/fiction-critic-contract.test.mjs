import assert from 'node:assert/strict';

import { createCriticReportTemplate, createFictionCriticReport, validateCriticReport } from './writing-runtime.mjs';

const clean=createCriticReportTemplate({ freshness:{sourceHash:'source-1',knowledgeVersion:'knowledge-1'} });
assert.deepEqual(clean.findings,[],'An empty finding list is a valid Critic result.');
assert.equal(clean.conclusion,'not_run');
assert.deepEqual(validateCriticReport({...clean,conclusion:'no_material_issue_found'}),[]);

assert.deepEqual(
  validateCriticReport({
    ...clean,
    conclusion:'findings_reported',
    findings:[{category:'pov_knowledge',severity:'high',impact:'Leaks a fact the POV cannot know.',evidence:[{start:12,end:24}],suggestedDirection:'Restore POV limits.'}],
  }),
  [],
);

assert.ok(validateCriticReport({...clean,findings:[{category:'invented',severity:'high',impact:''}]}).length>0);

const adapted=createFictionCriticReport({
  legacy:{pass:true,severity:'none',issues:[],revisionInstructions:[]},
  chapter:4,
  segment:'01',
  freshness:{sourceHash:'source-4',knowledgeVersion:'knowledge-4'},
});
assert.equal(adapted.conclusion,'no_material_issue_found');
assert.deepEqual(validateCriticReport(adapted),[]);

console.log('fiction-critic-contract: PASS');
