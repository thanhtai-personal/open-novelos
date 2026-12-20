import fsp from 'node:fs/promises';
import path from 'node:path';

const GENRE_PATTERN=/^[a-z0-9]+(?:-[a-z0-9]+)*$/u;

function normalizedTerm(value) {
  return String(value??'').normalize('NFC').trim().toLocaleLowerCase('vi');
}

function stringList(value,limit=80) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map((item)=>String(item??'').trim()).filter(Boolean))].slice(0,limit);
}

function glossaryTerms(projectGlossary={}) {
  const terms=new Set(stringList(projectGlossary?.protectedTerms).map(normalizedTerm));
  for (const [key,value] of Object.entries(projectGlossary?.preferred??{})) {
    terms.add(normalizedTerm(key));
    const values=Array.isArray(value)?value:[value];
    for (const candidate of values) {
      const term=normalizedTerm(candidate);
      if (term) terms.add(term);
    }
  }
  for (const row of Array.isArray(projectGlossary?.entries)?projectGlossary.entries:[]) {
    const term=normalizedTerm(row?.term??row?.source??row?.preferred);
    if (term) terms.add(term);
  }
  terms.delete('');
  return terms;
}

function allowedSources(sourceManifest={}) {
  return new Set((sourceManifest?.sources??[]).filter((source)=>{
    const status=String(source?.license?.status??'');
    return (status==='first-party' || status==='verified')
      && source?.integration?.redistributionAllowed===true;
  }).map((source)=>String(source.id)));
}

export function composeVietnameseLexicalContext({
  genres=[],lexicons={},sourceManifest={},projectGlossary={},maxEntries=16,
}={}) {
  const activeGenres=stringList(genres,4).filter((genre)=>GENRE_PATTERN.test(genre));
  const protectedTerms=glossaryTerms(projectGlossary);
  const allowed=allowedSources(sourceManifest);
  const entries=[];
  const excludedByProjectGlossary=[];
  const diagnostics=[];

  for (const genre of activeGenres) {
    const document=lexicons[genre];
    if (!document) {
      diagnostics.push({code:'LEXICON_NOT_FOUND',genre});
      continue;
    }
    for (const raw of Array.isArray(document.entries)?document.entries:[]) {
      const term=String(raw?.term??'').trim();
      const provenance=stringList(raw?.sourceProvenance,12);
      if (!term || !String(raw?.meaning??'').trim() || !String(raw?.register??'').trim()) {
        diagnostics.push({code:'INVALID_ENTRY',genre,term});
        continue;
      }
      if (!provenance.length || provenance.some((sourceId)=>!allowed.has(sourceId))) {
        diagnostics.push({code:'SOURCE_NOT_ALLOWED',genre,term,sourceProvenance:provenance});
        continue;
      }
      if (protectedTerms.has(normalizedTerm(term))) {
        excludedByProjectGlossary.push(term);
        continue;
      }
      if (entries.length>=Math.max(1,Number(maxEntries)||16)) continue;
      entries.push({
        genre,term,meaning:String(raw.meaning).trim(),register:String(raw.register).trim(),
        frequency:String(raw.frequency??'').trim()||null,
        allowedInNarration:raw.allowedInNarration!==false,
        allowedInDialogue:raw.allowedInDialogue!==false,
        risks:raw.risks&&typeof raw.risks==='object'?raw.risks:{},
        hanVietCharacters:Array.isArray(raw.hanVietCharacters)?raw.hanVietCharacters:[],
        sourceProvenance:provenance,
      });
    }
  }

  return {
    schemaVersion:'1.0',
    activeGenres,
    projectGlossaryPrecedence:true,
    entries,
    excludedByProjectGlossary:[...new Set(excludedByProjectGlossary)],
    diagnostics,
  };
}

export async function loadVietnameseLexicalContext({
  appRoot,skillsRoot=appRoot?path.join(appRoot,'skills'):null,genres=[],projectGlossary={},maxEntries=16,
}={}) {
  if (!appRoot || !skillsRoot) {
    return composeVietnameseLexicalContext({genres,projectGlossary});
  }
  const sourceManifest=JSON.parse(await fsp.readFile(path.join(appRoot,'docs','writing-intelligence','sources.json'),'utf8'));
  const lexicons={};
  for (const genre of stringList(genres,4).filter((value)=>GENRE_PATTERN.test(value))) {
    try {
      const content=await fsp.readFile(path.join(skillsRoot,`genre-${genre}-vi`,'lexicon.yml'),'utf8');
      lexicons[genre]=JSON.parse(content);
    } catch (error) {
      if (error?.code!=='ENOENT') throw error;
    }
  }
  return composeVietnameseLexicalContext({genres,lexicons,sourceManifest,projectGlossary,maxEntries});
}
