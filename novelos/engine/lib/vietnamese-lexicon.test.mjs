import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  composeVietnameseLexicalContext,
  loadVietnameseLexicalContext,
} from '@novelos/root/engine/lib/vietnamese-lexicon.mjs';

const fixture=composeVietnameseLexicalContext({
  genres:['xianxia'],
  lexicons:{
    xianxia:{
      schemaVersion:'2.0',genre:'xianxia',entries:[
        {term:'kiếm ý',meaning:'fixture',register:'classical',sourceProvenance:['novelos-internal-curation']},
        {term:'từ mơ hồ',meaning:'fixture',register:'neutral',sourceProvenance:['unknown-source']},
      ],
    },
  },
  sourceManifest:{
    sources:[{
      id:'novelos-internal-curation',
      license:{status:'first-party'},
      integration:{redistributionAllowed:true},
    }],
  },
  projectGlossary:{protectedTerms:['kiếm ý']},
});

assert.equal(fixture.projectGlossaryPrecedence,true);
assert.deepEqual(fixture.entries,[],'Project glossary phải loại candidate genre trùng term được bảo vệ');
assert.deepEqual(fixture.excludedByProjectGlossary,['kiếm ý']);
assert.ok(fixture.diagnostics.some((row)=>row.code==='SOURCE_NOT_ALLOWED' && row.term==='từ mơ hồ'));

const appRoot=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const live=await loadVietnameseLexicalContext({
  appRoot,
  genres:['xianxia','mystery'],
  projectGlossary:{protectedTerms:['kiếm ý']},
});

assert.deepEqual(live.activeGenres,['xianxia','mystery']);
assert.ok(live.entries.some((entry)=>entry.term==='tu luyện'));
assert.ok(!live.entries.some((entry)=>entry.term==='kiếm ý'));
assert.ok(live.entries.every((entry)=>entry.sourceProvenance.length>0));
assert.ok(live.entries.some((entry)=>entry.hanVietCharacters?.length>0),'P0 xianxia cần seed Hán-Việt có provenance');

console.log(JSON.stringify({ok:true,contract:'vietnamese-lexicon',entries:live.entries.length},null,2));
