const GENRES=[
  'xianxia','wuxia','classical','historical','palace-intrigue','fantasy','urban','romance',
  'mystery','horror','military','apocalypse','sci-fi','cyberpunk','game-system','school-youth',
];

const GENRE_SIGNALS={
  xianxia:['xianxia','tiên hiệp','tu tiên','tông môn','độ kiếp'],
  wuxia:['wuxia','kiếm hiệp','giang hồ','võ lâm'],
  classical:['cổ phong','classical','cổ điển'],
  historical:['lịch sử','historical','triều đại'],
  'palace-intrigue':['cung đấu','palace intrigue','hậu cung'],
  fantasy:['fantasy','huyền huyễn','phép thuật'],
  urban:['đô thị','urban','thành phố hiện đại'],
  romance:['ngôn tình','romance','tình cảm'],
  mystery:['trinh thám','mystery','điều tra','manh mối'],
  horror:['kinh dị','horror','ám ảnh'],
  military:['quân sự','military','chiến dịch'],
  apocalypse:['tận thế','apocalypse','sinh tồn'],
  'sci-fi':['sci-fi','khoa học viễn tưởng','phi thuyền'],
  cyberpunk:['cyberpunk','cấy ghép','siêu đô thị'],
  'game-system':['game system','hệ thống','nhiệm vụ hệ thống'],
  'school-youth':['thanh xuân','học đường','school youth'],
};

const ALLOWED_STAGES=new Set(['SCENE_PLANNER','WRITER','CRITIC','REVISER','WRITING_EVAL','VIETNAMESE_FINAL','PACKAGING']);
const LEGACY_RUNTIME_STAGES=new Set(['writer','critic','reviser','vietnamese_final']);
const ALLOWED_MODES=new Set(['GENERATE','DIAGNOSE','REWRITE','EVALUATE','POLISH','PREVIEW','PUBLISH_PACKAGE']);
const CAPABILITY_CLASSES=new Set(['GENERATION','DIAGNOSTIC','TRANSFORMATION','SOURCE_SUPPORT']);
const MODE_BY_STAGE={SCENE_PLANNER:'GENERATE',WRITER:'GENERATE',CRITIC:'DIAGNOSE',REVISER:'REWRITE',WRITING_EVAL:'EVALUATE',VIETNAMESE_FINAL:'POLISH',PACKAGING:'PREVIEW'};

function list(value,limit=80) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map((item)=>String(item??'').trim()).filter(Boolean))].slice(0,limit);
}

function normalize(value) {
  return String(value??'').normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
}

export function normalizeVietnameseSkillMetadata(indexing={}) {
  const allowedStages=list(indexing.allowedStages??indexing.runtimeStages??indexing.runtime_stage??indexing.runtimeStage,8)
    .map((stage)=>stage.toUpperCase()).filter((stage)=>ALLOWED_STAGES.has(stage));
  const explicitModes=list(indexing.supportedModes??indexing.supported_modes,12)
    .map((mode)=>mode.toUpperCase()).filter((mode)=>ALLOWED_MODES.has(mode));
  const modes=explicitModes.length?explicitModes:[...new Set(allowedStages.map((stage)=>MODE_BY_STAGE[stage]).filter(Boolean))];
  const requestedClass=String(indexing.capabilityClass??indexing.capability_class??'SOURCE_SUPPORT').trim().toUpperCase();
  return {
    languages:list(indexing.languages,12),
    genres:list(indexing.genres,24).filter((genre)=>GENRES.includes(genre)),
    compatibleWith:list(indexing.compatibleWith??indexing.compatible_with,40),
    conflictsWith:list(indexing.conflictsWith??indexing.conflicts_with,40),
    requires:list(indexing.requires,40),
    runtimeStages:allowedStages.map((stage)=>stage.toLowerCase()).filter((stage)=>LEGACY_RUNTIME_STAGES.has(stage)),
    allowedStages,
    supportedModes:modes,
    capabilityClass:CAPABILITY_CLASSES.has(requestedClass)?requestedClass:'SOURCE_SUPPORT',
    mutationScopes:list(indexing.mutationScopes??indexing.mutation_scopes,20),
    canModifyProse:indexing.canModifyProse===true || indexing.can_modify_prose===true,
    // Capability metadata is descriptive. Runtime authority is not delegable.
    canModifyCanon:false,
    canCommitState:false,
  };
}

export function resolveGenreSelection({query='',primaryGenre='',secondaryGenres=[]}={}) {
  const selected=[];
  const add=(genre)=>{ if (GENRES.includes(genre) && !selected.includes(genre)) selected.push(genre); };
  add(String(primaryGenre??'').trim().toLowerCase());
  for (const genre of list(secondaryGenres,6)) add(genre.toLowerCase());
  const text=normalize(query);
  for (const genre of GENRES) {
    if (GENRE_SIGNALS[genre].some((signal)=>text.includes(normalize(signal)))) add(genre);
  }
  return selected.slice(0,4);
}

function capability(slug,stages) {
  return {
    sourceRef:`@novelos/skills/${slug}/SKILL.md`,
    stages:[...stages],
    canModifyProse:true,
    canModifyCanon:false,
    canCommitState:false,
  };
}

function sceneSkillSlugs(facets=[]) {
  const values=new Set(facets);
  const result=[];
  const add=(slug)=>{ if (!result.includes(slug)) result.push(slug); };
  if (['combat','war','arena_duel','mass_battle'].some((item)=>values.has(item))) add('action-combat');
  if (['sect_scenery','immortal_mountain','celestial_scale','soundscape'].some((item)=>values.has(item))) add('description-atmosphere');
  if (values.has('emotional_subtext')) add('dialogue-subtext');
  if (values.has('horror')) add('horror-suspense');
  if (values.has('mystery')) add('mystery-reveal');
  if (values.has('romance')) add('romantic-tension');
  return result;
}

function stageSlugs(stage,{genres,facets,isVietnamese}) {
  const actualFacets=Array.isArray(facets)?facets:[];
  if (stage==='writer') return [
    ...(isVietnamese ? genres.slice(0,1).map(genre=>`genre-${genre}-vi`) : []),
    ...(genres.includes('xianxia') && actualFacets.includes('worldbuilding') ? ['xianxia-world-system-design'] : []),
    ...sceneSkillSlugs(actualFacets).slice(0,3),
  ];
  if (stage==='critic') return [
    'fiction-critic',
    ...(genres.includes('xianxia') && ['combat','cultivation','power_consistency'].some(f=>actualFacets.includes(f))
      ? ['xianxia-power-consistency'] : []),
  ];
  if (stage==='reviser') return ['prose-editing-rewrite'];
  if (stage==='vietnamese_final') return [
    'vietnamese-native-prose',
    ...(actualFacets.includes('dialogue')||actualFacets.includes('relationship') ? ['novelos-vietnamese-addressing'] : []),
    ...(actualFacets.includes('prose_rhythm') ? ['novelos-prose-rhythm-vi'] : []),
    ...(actualFacets.includes('translationese') ? ['novelos-translationese-cleaner-vi'] : []),
    ...(actualFacets.includes('word_choice') ? ['novelos-vietnamese-word-choice'] : []),
  ].slice(0,3);
  return [];
}

export function composeVietnameseSkillRoute({
  taskType='',query='',primaryGenre='',secondaryGenres=[],writingFacets=[],
  outputLanguage='vi',
}={}) {
  const isVietnamese=/^(vi|vietnamese)(?:$|[-_])/iu.test(outputLanguage);
  const stages=({
    write_chapter:['writer','critic','reviser',...(isVietnamese?['vietnamese_final']:[])],
    prose_revise:['reviser',...(isVietnamese?['vietnamese_final']:[])],
    writing_feedback:['critic'],
    outline_generation:[...(isVietnamese?['vietnamese_final']:[])],
    outline_edit:[...(isVietnamese?['vietnamese_final']:[])],
  })[taskType]??[];
  const genres=resolveGenreSelection({query:primaryGenre||secondaryGenres.length?query:'',primaryGenre,secondaryGenres});
  const byRef=new Map();
  for (const stage of stages) {
    for (const slug of stageSlugs(stage,{genres,facets:writingFacets,isVietnamese})) {
      const row=byRef.get(slug)??capability(slug,[]);
      if (!row.stages.includes(stage)) row.stages.push(stage);
      byRef.set(slug,row);
    }
  }
  return {
    schemaVersion:'1.1',
    workflowOwner:'runtime',
    contextPackageCount:1,
    outputLanguage,
    finalMutatingStage:isVietnamese?'VIETNAMESE_FINAL':null,
    genres,
    capabilities:[...byRef.values()],
  };
}

const REPETITION_SIGNAL_KEYS=[
  'phrases_recently_overused','character_gesture_overuse','metaphor_overuse','scene_opening_pattern',
  'scene_ending_pattern','dialogue_tags','favorite_adjectives',
];

export function recentRepetitionSignals(writingMemory={}) {
  const result=Object.fromEntries(REPETITION_SIGNAL_KEYS.map((key)=>[key,[]]));
  for (const signal of writingMemory?.craftSignals??[]) {
    const key=String(signal?.facet??'').trim();
    if (Object.hasOwn(result,key)) result[key].push(signal);
  }
  return result;
}

export function registerHintForScene({purpose='',location='',sceneType='',defaultRegister='neutral'}={}) {
  const text=normalize(`${purpose} ${location} ${sceneType}`);
  if (/chieu lenh|sac lenh|thanh chi|co le|nghi le trieu/.test(text)) return 'archaic';
  if (/giao thu|chien dau|danh nhau|truy sat|loi dai|combat|battle|fight/.test(text)) return 'concise';
  if (/hieu chinh|giao thuc|lo phan ung|ky thuat|technical|protocol|reactor/.test(text)) return 'technical';
  if (/dai dien|tong mon|trieu duong|thinh an|te le/.test(text)) return 'classical';
  if (/ban be|noi chuyen|sinh hoat|trong bep|quan ca phe|chat nhom/.test(text)) return 'colloquial';
  return String(defaultRegister??'neutral').trim()||'neutral';
}

export function normalizeRevisionMode(value) {
  const mode=String(value??'').trim().toUpperCase();
  return ['LIGHT','NORMAL','DEEP','STYLE_MIGRATION'].includes(mode)?mode:'NORMAL';
}

export function buildVietnameseWritingContext({
  project=null,query='',primaryGenre='',secondaryGenres=[],styleProfile=[],register='neutral',characters=[],
  sceneGoal='',sceneConflict='',sceneOutcome='',location='',time='',canonConstraints=[],forbiddenChanges=[],
  projectGlossary={},recentProseSamples=[],writingMemory={},revisionMode='NORMAL',
  profileSettings={},lexicalContext={},
}={}) {
  return {
    schemaVersion:'1.0',
    project,
    genre:resolveGenreSelection({query,primaryGenre,secondaryGenres}),
    subgenres:list(secondaryGenres,6),
    styleProfile:list(Array.isArray(styleProfile)?styleProfile:[styleProfile],12),
    register:String(register??'neutral').trim()||'neutral',
    characters:list(characters,80),
    sceneGoal:String(sceneGoal??''),
    sceneConflict:String(sceneConflict??''),
    sceneOutcome:String(sceneOutcome??''),
    location:String(location??''),
    time:String(time??''),
    canonConstraints:list(canonConstraints,80),
    forbiddenChanges:list(forbiddenChanges,80),
    projectGlossary:projectGlossary && typeof projectGlossary==='object'?projectGlossary:{},
    lexicalContext:lexicalContext && typeof lexicalContext==='object'?{
      schemaVersion:String(lexicalContext.schemaVersion??'1.0'),
      activeGenres:list(lexicalContext.activeGenres,4),
      projectGlossaryPrecedence:true,
      entries:Array.isArray(lexicalContext.entries)?lexicalContext.entries.slice(0,16):[],
      excludedByProjectGlossary:list(lexicalContext.excludedByProjectGlossary,80),
      diagnostics:Array.isArray(lexicalContext.diagnostics)?lexicalContext.diagnostics.slice(0,40):[],
    }:{schemaVersion:'1.0',activeGenres:[],projectGlossaryPrecedence:true,entries:[],excludedByProjectGlossary:[],diagnostics:[]},
    profileSettings:profileSettings && typeof profileSettings==='object'?{ ...profileSettings }:{},
    recentProseSamples:list(recentProseSamples,8),
    recentRepetition:recentRepetitionSignals(writingMemory),
    revisionMode:normalizeRevisionMode(revisionMode),
    authorityOrder:['canon','project_glossary','character_voice','scene_requirement','project_style','genre_pack','vietnamese_core','generic_suggestions'],
    contextPackageCount:1,
  };
}

export const VIETNAMESE_GENRES=Object.freeze([...GENRES]);
