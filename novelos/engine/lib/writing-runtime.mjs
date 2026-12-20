import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import {
  RUNTIME, atomicWrite, ensureDir, nowIso, readJson, rel, safeResolve, sha256, tokenize, writeJson
} from '@novelos/root/engine/lib/core.mjs';
import { registerHintForScene } from '@novelos/root/engine/lib/vietnamese-skill-runtime.mjs';

const WRITING_ROOT = path.join(RUNTIME, 'state', 'writing');
const PREFERENCES = path.join(WRITING_ROOT, 'preferences.json');
const ACCEPTED = path.join(WRITING_ROOT, 'accepted-patterns.json');
const REJECTED = path.join(WRITING_ROOT, 'rejected-patterns.json');
const EVALUATIONS = path.join(WRITING_ROOT, 'evaluation-history.json');
const CRAFT_SIGNALS = path.join(WRITING_ROOT, 'craft-signals.json');
const REPETITION_SIGNAL_KEYS=[
  'phrases_recently_overused','character_gesture_overuse','metaphor_overuse','scene_opening_pattern',
  'scene_ending_pattern','dialogue_tags','favorite_adjectives',
];

export const WRITING_CATEGORIES = new Set([
  'writing-rule',
  'writing-craft',
  'writing-genre',
  'writing-example',
  'writing-contrast',
  'writing-anti-pattern',
  'writing-rubric',
  'style'
]);

function norm(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

function hasAny(text, patterns) {
  return patterns.some((pattern) => text.includes(pattern));
}

export function writingCategoryFor(relative) {
  const p = String(relative ?? '').replaceAll('\\', '/');
  const n = norm(p);
  const globalOutline = p.startsWith('@novelos/skills/outline-engineering/');
  const globalLivingOutline = p.startsWith('@novelos/skills/living-outline-generation/');
  const globalWriting = p.startsWith('@novelos/skills/novel-writing/');
  const userSkill = p.startsWith('@novelos/user-skills/');

  if (p === 'writing-profile/WRITING_INTELLIGENCE.md') return 'writing-rule';
  if (p === 'skills/novel-writing/SKILL.md') return 'writing-rule';
  if (p === 'skills/outline-engineering/SKILL.md') return 'writing-rule';
  if (p === '@novelos/skills/outline-engineering/SKILL.md') return 'writing-rule';
  if (p === '@novelos/skills/living-outline-generation/SKILL.md') return 'writing-rule';
  if (p === '@novelos/skills/novel-writing/SKILL.md') return 'writing-rule';
  if (globalWriting) {
    if (p.includes('/references/rubrics/') || hasAny(n, ['revision-checklist', 'social-pressure-tests'])) return 'writing-rubric';
    if (p.includes('/references/anti-patterns/') || hasAny(n, ['forbidden-style', 'style-tests'])) return 'writing-anti-pattern';
    if (hasAny(n, ['xianxia-', 'cultivation-social-realism', 'cultivation-progression', 'cultivation-epistemology'])) return 'writing-genre';
    if (hasAny(n, ['style-fidelity', 'style-installation-profile'])) return 'style';
    return 'writing-craft';
  }
  if (globalOutline) {
    if (hasAny(n, ['story-first-overtechnicalization', 'recognizable-plot-prose-study-protocol'])) return 'writing-rule';
    if (p.includes('/references/outline-quality-gates.md')) return 'writing-rubric';
    if (p.includes('/references/xianxia-reader-patterns.md')) return 'writing-genre';
    return 'writing-craft';
  }
  if (globalLivingOutline) return 'writing-craft';
  if (userSkill) return 'writing-craft';

  if (p.startsWith('writing-profile/craft/')) return 'writing-craft';
  if (p.startsWith('writing-profile/genre/')) return 'writing-genre';
  if (p.startsWith('writing-profile/examples/gold/')) return 'writing-example';
  if (p.startsWith('writing-profile/examples/bad-to-good/')) return 'writing-contrast';
  if (p.startsWith('writing-profile/anti-patterns/')) return 'writing-anti-pattern';
  if (p.startsWith('writing-profile/rubrics/')) return 'writing-rubric';
  if (p.startsWith('writing-profile/voice/')) return 'style';
  if (p.startsWith('writing-profile/')) return 'style';

  if (!p.startsWith('skills/novel-writing/references/')) return null;
  if (n.includes('approved-prose-samples')) return 'writing-example';
  if (hasAny(n, ['forbidden-style', 'style-tests'])) return 'writing-anti-pattern';
  if (hasAny(n, ['revision-checklist', 'social-pressure-tests'])) return 'writing-rubric';
  if (hasAny(n, ['xianxia-', 'cultivation-social-realism'])) return 'writing-genre';
  if (hasAny(n, ['style-fidelity', 'style-installation-profile', 'style-voice-guide'])) return 'style';
  return 'writing-craft';
}

export function writingAuthority(category) {
  return ({
    'writing-rule': 93,
    'writing-craft': 86,
    'writing-genre': 89,
    'writing-example': 78,
    'writing-contrast': 82,
    'writing-anti-pattern': 91,
    'writing-rubric': 92,
    style: 90
  })[category] ?? 0;
}

export async function ensureWritingState() {
  await ensureDir(WRITING_ROOT);
  const defaults = [
    [PREFERENCES, { schemaVersion:'1.0', rows:[] }],
    [ACCEPTED, { schemaVersion:'1.0', rows:[] }],
    [REJECTED, { schemaVersion:'1.0', rows:[] }],
    [EVALUATIONS, { schemaVersion:'1.0', rows:[] }],
    [CRAFT_SIGNALS, { schemaVersion:'1.0', rows:[] }]
  ];
  for (const [file, value] of defaults) {
    if (!fs.existsSync(file)) await writeJson(file, value);
  }
}

export function inferWritingFacets({ query='', cards=[] }={}) {
  const rawText = `${query} ${cards.map((c)=>`${c.title ?? ''} ${c.plot ?? ''} ${c.ending ?? ''} ${c.constraints ?? ''}`).join(' ')}`
    .normalize('NFC').toLowerCase();
  const text = norm(rawText);
  const facets = new Set();

  const matchesSignal = (word) => {
    const rawWord=String(word??'').normalize('NFC').toLowerCase();
    if (/[^\x00-\x7f]/.test(rawWord)) return rawText.includes(rawWord);
    const signal=norm(rawWord).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    return new RegExp(`(?:^|[^a-z0-9])${signal}(?:$|[^a-z0-9])`,'i').test(text);
  };
  const add = (facet, words) => { if (words.some(matchesSignal)) facets.add(facet); };

  add('combat', [
    'đánh nhau','chiến đấu','giao thủ','đấu pháp','quần chiến','truy sát','đánh','kiếm','đao','thương',
    'pháp bảo','yêu vật','yêu ma','địch','chiêu','va chạm','battle','combat','fight','duel'
  ]);
  add('war', [
    'chiến tranh','đại quân','vạn quân','quân trận','đại chiến','chiến trường','công thành','thủ thành',
    'war','army','battlefield'
  ]);
  add('sect_scenery', [
    'tiên môn','tông môn','sơn môn','đạo viện','nội môn','ngoại môn','chủ phong','lầu các','đại điện',
    'sơn môn','sect','palace','pavilion'
  ]);
  add('immortal_mountain', [
    'tiên sơn','linh sơn','tuyết sơn','núi tiên','chủ phong','vách núi','sơn mạch','mountain'
  ]);
  add('formation', [
    'trận pháp','trận kỳ','pháp trận','đại trận','mắt trận','trận văn','cấm chế','formation','array'
  ]);
  add('breakthrough', [
    'đột phá','phá cảnh','thiên kiếp','độ kiếp','bình cảnh','thăng cảnh','cảnh giới mới','pháp tướng',
    'breakthrough','tribulation'
  ]);
  add('celestial_scale', [
    'biển mây','vân hải','thiên cung','thiên giới','thiên ngoại','khổng lồ','cự vật','đại giới',
    'thế giới','celestial','cloud sea','giant'
  ]);
  add('aerial_combat', [
    'không chiến','trên mây','ngự kiếm','bay','giữa trời','aerial'
  ]);
  add('monster_fight', [
    'cựu ma','yêu thú','yêu vật','cự thú','quái vật','monster','demon'
  ]);
  add('pursuit', [
    'truy đuổi','truy sát','đuổi theo','chạy trốn','xuyên rừng','pursuit','chase'
  ]);
  add('illusion', [
    'huyễn','ảo cảnh','mộng cảnh','ảo giác','illusion'
  ]);
  add('water_magic', [
    'thủy pháp','nước','thủy linh','băng','water','ice'
  ]);
  add('spatial_gate', [
    'giới môn','truyền tống','xuyên giới','hư không thông đạo','cổng không gian','không gian môn',
    'world gate','portal','teleport'
  ]);
  add('high_tier_duel', [
    'đại năng giao thủ','đại năng đấu pháp','vạn kiếm','vạn bảo','lĩnh vực','kim long','pháp bảo đầy trời',
    'great power duel','artifact barrage','domain clash'
  ]);
  add('beast_cultivator', [
    'yêu tu','linh thú hóa hình','thú tu','miêu yêu','miêu hiệp','beast cultivator','animal cultivator'
  ]);
  add('sword_dance', [
    'kiếm vũ','múa kiếm','vũ kiếm','kiếm múa','sword dance','sword-dance'
  ]);
  add('dharma_form', [
    'pháp tướng','pháp thân','chân thân','đạo tướng','dharma form','avatar manifestation'
  ]);
  add('transformation', [
    'biến hình','hợp thể','dung hợp','hợp nhất','chiến thể','transform','transformation','combine'
  ]);
  add('colossal_entity', [
    'sinh vật khổng lồ','cự vật','cự nhân','cự thú','thái cổ cự','colossal','giant creature','giant being'
  ]);
  add('dragon_magic', [
    'thủy long','long ngâm','rồng nước','long ảnh','kim long','water dragon','dragon manifestation'
  ]);
  add('lightning_sword', [
    'thiên lôi','lôi kiếm','dẫn lôi','lôi pháp','sét','lôi điện','thần lôi','thunder sword','heavenly lightning','lightning'
  ]);
  add('character_presence', [
    'miêu tả nhân vật','ngoại hình','khí chất','dung mạo','nữ kiếm tu','áo trắng','bạch y','character presence',
    'character appearance','visual description'
  ]);
  add('emotional_subtext', [
    'tình cảm','bảo vệ','cứu người','lo lắng','quan hệ','đạo lữ','subtext','slow burn','rescue'
  ]);
  add('story_first', [
    'kỹ thuật hóa','quá kỹ thuật','checklist','văn hệ thống','dashboard','story-first','story first',
    'overtechnicalization','technicalized outline'
  ]);
  add('arena_duel', [
    'lôi đài','tỷ thí','đấu trường','sàn đấu','thi đấu','võ đài','arena duel','tournament duel','arena'
  ]);
  add('soft_weapon', [
    'nhuyễn binh','trường tiên','roi','xích','dây roi','binh khí nhiều đốt','whip','chain weapon','soft weapon'
  ]);
  add('mass_battle', [
    'quần chiến','hỗn chiến','đại chiến','nhiều chiến tuyến','vạn quân giao chiến','mass battle','mass combat'
  ]);
  add('immortal_demon_war', [
    'tiên ma đại chiến','đại chiến tiên ma','chính ma đại chiến','tiên quân','ma quân','ma tộc đại chiến',
    'immortal demon war','immortal-demon war'
  ]);
  add('layered_battlefield', [
    'chiến trường nhiều tầng','mặt đất và không trung','mặt đất không chiến','nhiều tầng chiến trường','ba tầng chiến trường',
    'layered battlefield','multi layer battlefield','multi-layer battlefield'
  ]);
  add('siege_battle', [
    'công thành','thủ thành','phòng tuyến','trận địa phòng thủ','công phá phòng tuyến','giữ phòng tuyến','siege battle','fortified front'
  ]);
  add('battlefield_artifact', [
    'pháp khí chiến trường','pháp khí công thành','trận khí','đại nỏ pháp khí','chiến khí','war artifact','battlefield artifact','siege artifact'
  ]);
  add('spell_barrage', [
    'mưa pháp thuật','mưa hỏa cầu','pháp thuật đầy trời','pháp bảo đầy trời','hỏa cầu liên hoàn','spell barrage','projectile barrage'
  ]);
  add('soundscape', [
    'âm thanh chiến trường','âm thanh chiến đấu','soundscape','tiếng nổ','tiếng gió rít','tiếng binh khí','tai ù'
  ]);

  if (facets.has('war')) facets.add('combat');
  if (facets.has('aerial_combat')) facets.add('combat');
  if (facets.has('monster_fight')) facets.add('combat');
  if (facets.has('pursuit')) facets.add('combat');
  if (facets.has('high_tier_duel')) facets.add('combat');
  if (facets.has('lightning_sword')) facets.add('combat');
  if (facets.has('arena_duel') || facets.has('soft_weapon')) facets.add('combat');
  if (facets.has('mass_battle') || facets.has('immortal_demon_war') || facets.has('layered_battlefield') || facets.has('siege_battle') || facets.has('battlefield_artifact') || facets.has('spell_barrage')) facets.add('war');
  if (facets.has('war')) facets.add('combat');
  if (facets.has('dharma_form') || facets.has('colossal_entity')) facets.add('celestial_scale');
  if (facets.has('dragon_magic') && hasAny(text, ['giao thu','dau phap','chien dau','danh nhau','combat','fight'])) facets.add('combat');
  if (facets.has('sect_scenery') || facets.has('immortal_mountain')) facets.add('celestial_scale');

  return [...facets];
}

function facetTerms(facet) {
  return ({
    combat:['combat','chien dau','danh nhau','giao thu','kiem','spell duel','V-COM'],
    war:['war','chien tranh','van quan','mass battle','V-WAR'],
    sect_scenery:['sect','tien mon','son mon','noi mon','van hai','V-CEL'],
    immortal_mountain:['immortal mountain','tien son','tuyet son','long anh','V-CEL'],
    formation:['formation','tran ky','tran phap','V-FOR'],
    breakthrough:['breakthrough','dot pha','thien kiep','phap tuong','V-BRK'],
    celestial_scale:['celestial','van hai','thien cung','cu anh','dai gioi','V-CEL'],
    aerial_combat:['aerial','bien may','khong chien','V-COM'],
    monster_fight:['monster','cuu ma','yeu','V-COM'],
    pursuit:['pursuit','xuyen lam','truy','V-COM'],
    illusion:['illusion','huyen','sa mac','V-COM'],
    water_magic:['water','thuy phap','thuy long','V-COM','V-PWR'],
    spatial_gate:['spatial gate','gioi mon','truyen tong','portal','V-FOR'],
    high_tier_duel:['high tier duel','dai nang','van bao','kim long','artifact barrage','V-COM'],
    beast_cultivator:['beast cultivator','yeu tu','mieu hiep','animal cultivator','V-COM'],
    sword_dance:['sword dance','kiem vu','mua kiem','graceful technique','V-COM','V-CEL'],
    dharma_form:['dharma form','phap tuong','phap than','power manifestation','V-PWR'],
    transformation:['transformation','bien hinh','hop the','composite beast','V-PWR'],
    colossal_entity:['colossal','cu vat','sinh vat khong lo','giant being','V-CEL','V-PWR'],
    dragon_magic:['dragon magic','thuy long','kim long','long anh','V-COM','V-PWR'],
    lightning_sword:['lightning sword','loi kiem','thien loi','dan loi','heavenly thunder','V-COM'],
    character_presence:['character presence','ngoai hinh','khi chat','bach y','visual description','V-CHR','V-REL'],
    emotional_subtext:['emotional subtext','tinh cam','bao ve','cuu nguoi','slow burn','V-REL'],
    story_first:['story first','story-first','ky thuat hoa','checklist','van he thong','overtechnicalization','TG-09','TG-10'],
    arena_duel:['arena duel','loi dai','ty thi','dau truong','tournament duel','V-COM'],
    soft_weapon:['soft weapon','nhuyen binh','truong tien','roi','xich','whip','chain weapon','V-COM'],
    mass_battle:['mass battle','mass combat','quan chien','hon chien','dai chien','V-WAR'],
    immortal_demon_war:['immortal demon war','tien ma dai chien','chinh ma dai chien','tien quan','ma quan','V-WAR'],
    layered_battlefield:['layered battlefield','chien truong nhieu tang','mat dat khong trung','V-WAR'],
    siege_battle:['siege battle','phong tuyen','cong thanh','thu thanh','fortified front','V-WAR'],
    battlefield_artifact:['battlefield artifact','war artifact','phap khi chien truong','tran khi','dai no','V-WAR'],
    spell_barrage:['spell barrage','projectile barrage','mua phap thuat','mua hoa cau','V-WAR','V-COM'],
    soundscape:['soundscape','am thanh','tieng no','tieng gio','tai u','V-WAR','V-COM']
  })[facet] ?? [facet];
}

export function writingPathBoost(section, facets=[], taskType='') {
  const p = norm(section?.path ?? '');
  const h = norm(section?.heading ?? '');
  const kws = norm((section?.keywords ?? []).join(' '));
  const hay = `${p} ${h} ${kws}`;
  let score = 0;

  if (section?.category === 'writing-example') score += ['write_chapter','prose_revise'].includes(taskType) ? 6 : 1;
  if (section?.category === 'writing-rubric') score += ['prose_revise','audit_conflict'].includes(taskType) ? 8 : 2;
  if (section?.category === 'writing-anti-pattern') score += ['prose_revise','audit_conflict'].includes(taskType) ? 7 : 2;

  for (const facet of facets) {
    const terms = facetTerms(facet).map(norm);
    if (terms.some((term)=>hay.includes(term))) score += 22;
  }

  const explicit = [
    ['combat', '@novelos/skills/novel-writing/references/xianxia-combat-choreography.md', 42],
    ['sect_scenery', '@novelos/skills/novel-writing/references/xianxia-scene-description.md', 40],
    ['immortal_mountain', '@novelos/skills/novel-writing/references/xianxia-scene-description.md', 40],
    ['celestial_scale', '@novelos/skills/novel-writing/references/xianxia-scene-description.md', 28],
    ['combat', '@novelos/skills/novel-writing/references/craft/combat-description-and-choreography.md', 34],
    ['combat', '@novelos/skills/novel-writing/references/rubrics/combat-quality.md', 28],
    ['sect_scenery', '@novelos/skills/novel-writing/references/craft/immortal-sect-scenery.md', 34],
    ['sect_scenery', '@novelos/skills/novel-writing/references/rubrics/scenery-quality.md', 26],
    ['formation', '@novelos/skills/novel-writing/references/craft/formation-and-flags.md', 38],
    ['breakthrough', '@novelos/skills/novel-writing/references/craft/breakthrough-and-tribulation.md', 38],
    ['breakthrough', '@novelos/skills/novel-writing/references/rubrics/breakthrough-quality.md', 28],
    ['war', '@novelos/skills/novel-writing/references/craft/war-and-mass-battle.md', 38],
    ['celestial_scale', '@novelos/skills/novel-writing/references/craft/visual-to-prose.md', 18],
    ['spatial_gate', '@novelos/skills/novel-writing/references/craft/spatial-gates-and-world-boundaries.md', 40],
    ['dharma_form', '@novelos/skills/novel-writing/references/craft/dharma-forms-and-colossal-entities.md', 40],
    ['dharma_form', '@novelos/skills/novel-writing/references/rubrics/power-manifestation-quality.md', 30],
    ['colossal_entity', '@novelos/skills/novel-writing/references/craft/dharma-forms-and-colossal-entities.md', 38],
    ['colossal_entity', '@novelos/skills/novel-writing/references/rubrics/power-manifestation-quality.md', 26],
    ['transformation', '@novelos/skills/novel-writing/references/craft/transformation-and-composite-beasts.md', 40],
    ['transformation', '@novelos/skills/novel-writing/references/rubrics/power-manifestation-quality.md', 28],
    ['sword_dance', '@novelos/skills/novel-writing/references/craft/sword-dance-and-graceful-techniques.md', 40],
    ['sword_dance', '@novelos/skills/novel-writing/references/rubrics/graceful-technique-quality.md', 28],
    ['lightning_sword', '@novelos/skills/novel-writing/references/craft/thunder-sword-and-heavenly-lightning.md', 42],
    ['lightning_sword', '@novelos/skills/novel-writing/references/rubrics/lightning-sword-quality.md', 30],
    ['character_presence', '@novelos/skills/novel-writing/references/craft/character-visual-presence.md', 38],
    ['arena_duel', '@novelos/skills/novel-writing/references/craft/combat-description-and-choreography.md', 40],
    ['soft_weapon', '@novelos/skills/novel-writing/references/craft/combat-description-and-choreography.md', 40],
    ['mass_battle', '@novelos/skills/novel-writing/references/craft/war-and-mass-battle.md', 42],
    ['immortal_demon_war', '@novelos/skills/novel-writing/references/craft/war-and-mass-battle.md', 44],
    ['layered_battlefield', '@novelos/skills/novel-writing/references/craft/war-and-mass-battle.md', 44],
    ['siege_battle', '@novelos/skills/novel-writing/references/craft/war-and-mass-battle.md', 44],
    ['battlefield_artifact', '@novelos/skills/novel-writing/references/craft/war-and-mass-battle.md', 44],
    ['spell_barrage', '@novelos/skills/novel-writing/references/craft/war-and-mass-battle.md', 34],
    ['soundscape', '@novelos/skills/novel-writing/references/craft/combat-description-and-choreography.md', 24],
    ['soundscape', '@novelos/skills/novel-writing/references/craft/war-and-mass-battle.md', 28]
  ];
  for (const [facet, pathName, points] of explicit) {
    if (facets.includes(facet) && section?.path === pathName) score += points;
  }

  return score;
}

function scoreMemoryRow(row, queryTokens=[], facets=[]) {
  const text = tokenize(`${row.text ?? ''} ${row.summary ?? ''} ${(row.tags ?? []).join(' ')} ${(row.facets ?? []).join(' ')}`);
  const set = new Set(text);
  let score = 0;
  for (const t of queryTokens) if (set.has(t)) score += 2;
  for (const facet of facets) if ((row.tags ?? []).includes(facet) || (row.facets ?? []).includes(facet)) score += 6;
  return score;
}

export async function loadWritingMemory({ queryTokens=[], facets=[] }={}) {
  await ensureWritingState();
  const prefs = await readJson(PREFERENCES);
  const accepted = await readJson(ACCEPTED);
  const rejected = await readJson(REJECTED);
  const evaluations = await readJson(EVALUATIONS);
  const craftSignals = await readJson(CRAFT_SIGNALS);
  const rank = (rows, limit) => rows
    .map((row)=>({ row, score:scoreMemoryRow(row, queryTokens, facets) }))
    .filter((x)=>x.score>0 || rows.length<=limit)
    .sort((a,b)=>b.score-a.score)
    .slice(0,limit)
    .map((x)=>x.row);
  return {
    preferences:rank(prefs.rows ?? [], 8),
    accepted:rank(accepted.rows ?? [], 6),
    rejected:rank(rejected.rows ?? [], 6),
    craftSignals:rank(craftSignals.rows ?? [], 8),
    recentEvaluations:(evaluations.rows ?? []).slice(-4)
  };
}

function proseTask(taskType) {
  return ['write_chapter','prose_revise'].includes(taskType);
}

export function createScenePlanTemplate({ taskId, taskType, range, exactCard, facets, freshness=null }) {
  const provenance={
    outlineNodeIds:[...new Set((exactCard?.outlineNodeIds??[]).map((value)=>String(value??'').trim()).filter(Boolean))],
    canonNodeIds:[...new Set((exactCard?.canonNodeIds??[]).map((value)=>String(value??'').trim()).filter(Boolean))],
  };
  const registerHint=registerHintForScene({
    purpose:`${exactCard?.title??''} ${exactCard?.plot??''} ${exactCard?.ending??''}`,
    location:exactCard?.location??'',
    sceneType:(facets??[]).join(' '),
  });
  const base = {
    schemaVersion:'1.1',
    kind:'task-scene-plan',
    taskId,
    taskType,
    chapter:range?.from ?? null,
    facets,
    sceneObjective:'',
    entryState:'',
    conflictVector:'',
    revelationOrTurn:'',
    exitState:'',
    costOrResidue:'',
    registerHint,
    requiredHookCarryForward:[],
    provenance,
    freshness:freshness ? {
      sourceHash:String(freshness.sourceHash??''),
      knowledgeVersion:String(freshness.knowledgeVersion??''),
    } : null,
    chapterCard:exactCard ? { chapter:exactCard.chapter, title:exactCard.title, plot:exactCard.plot, ending:exactCard.ending, constraints:exactCard.constraints } : null,
    scenes:[
      {
        id:'S1',
        purpose:'',
        pov:'',
        entryState:'',
        characterDesire:'',
        resistance:'',
        registerHint,
        spatialAnchors:[],
        beats:[],
        turn:'',
        exitState:''
      }
    ]
  };
  if (facets.includes('combat')) {
    base.combat = {
      combatObjective:'',
      opponentObjective:'',
      battlefieldGeometry:'',
      powerAsymmetry:'',
      escalationLadder:[],
      signatureUses:[],
      costOrConstraint:'',
      counterplayBeats:[],
      environmentUses:[],
      exitBattleState:''
    };
  }
  if (facets.includes('sect_scenery') || facets.includes('immortal_mountain') || facets.includes('celestial_scale')) {
    base.scenery = {
      viewpointAnchor:'',
      revealSequence:[],
      scaleAnchors:[],
      architectureFunctions:[],
      dailyLifeSigns:[],
      sensoryMotion:[],
      worldMeaning:''
    };
  }
  if (facets.includes('formation')) {
    base.formation = {
      purpose:'',
      anchors:[],
      eyesOrNodes:[],
      activationSequence:[],
      localRuleChange:'',
      counterOrWeakPoint:''
    };
  }
  if (facets.includes('breakthrough')) {
    base.breakthrough = {
      oldLimit:'',
      internalChange:'',
      externalReflection:[],
      resistance:'',
      decisiveInsightOrAction:'',
      stabilization:'',
      cost:'',
      newState:''
    };
  }
  if (facets.includes('war')) {
    base.war = {
      strategicObjective:'',
      commandLayer:'',
      formationLayer:'',
      eliteLayer:'',
      battlefieldLayers:[],
      spatialAnchors:[],
      battlefieldAssets:[],
      projectileRoutes:[],
      firingLanesOrNoGoZones:[],
      soundLayers:[],
      escalationLadder:[],
      civilianOrLogisticStake:'',
      endState:''
    };
  }
  if (facets.includes('spatial_gate')) {
    base.spatialGate = {
      anchor:'',
      alignmentSequence:[],
      distortionSigns:[],
      destinationLock:'',
      openingMechanism:'',
      transitRisk:'',
      arrivalDifference:''
    };
  }
  if (facets.includes('dharma_form') || facets.includes('colossal_entity') || facets.includes('transformation')) {
    base.powerManifestation = {
      sourceSubstance:'',
      bindingToUser:'',
      scaleAnchors:[],
      transformationOrRevealSequence:[],
      environmentFootprint:[],
      tacticalFunction:'',
      costOrWeakness:''
    };
  }
  if (facets.includes('sword_dance')) {
    base.gracefulTechnique = {
      movementChain:[],
      effectTrace:[],
      tacticalOrRitualFunction:'',
      rhythmChanges:[],
      bodyAndCostumePhysics:[],
      emotionalMeaning:''
    };
  }
  if (facets.includes('lightning_sword')) {
    base.lightningSword = {
      skyBuildUp:'',
      attractor:'',
      conductionPath:[],
      bodyLoad:'',
      compression:'',
      releaseVector:'',
      counterplay:'',
      aftermath:''
    };
  }
  if (facets.includes('character_presence')) {
    base.characterPresence = {
      silhouette:'',
      signatureDetails:[],
      behaviorCues:[],
      povFilter:'',
      avoidAdjectiveLabels:[]
    };
  }
  if (facets.includes('emotional_subtext')) {
    base.relationshipSubtext = {
      visibleAction:'',
      hiddenMeaning:'',
      recurringMotif:'',
      physicalConstraint:'',
      relationshipStateBefore:'',
      relationshipStateAfter:''
    };
  }
  return base;
}

const CRITIC_CATEGORIES=new Set([
  'structure','continuity','pov_knowledge','character_agency','dialogue','pacing',
  'exposition','payoff_setup','vietnamese','generic_ai_prose','prose'
]);
const CRITIC_SEVERITIES=new Set(['low','medium','high']);

export function createCriticReportTemplate({facets=[],freshness=null}={}) {
  const focus = [
    'continuity/canon', 'scene purpose', 'character agency', 'genre fit',
    'prose repetition, over-explaining, and generic AI language',
  ];
  if (facets.includes('combat')) focus.push(
    '- Combat spatial clarity: có biết ai ở đâu, mốc nào, khoảng cách nào?',
    '- Combat causality: đòn sau có sinh từ đòn trước?',
    '- Counterplay: đối thủ có thích ứng hay chỉ làm bia?',
    '- Power/weapon identity: công pháp, binh khí, pháp bảo có quy luật riêng?',
    '- Environment/body consequence: va chạm có làm địa hình/cơ thể/thế đứng thay đổi?'
  );
  if (facets.includes('sect_scenery')) focus.push(
    '- Scenery: có viewpoint anchor, scale anchor, chức năng kiến trúc và đời sống?',
    '- Scenery: cảnh đẹp có ý nghĩa với nhân vật/thế giới hay chỉ wallpaper?'
  );
  if (facets.includes('formation')) focus.push(
    '- Formation: có bố trí → kết nối → kích hoạt → hiệu ứng → điểm yếu?',
    '- Formation: trận pháp có thay đổi luật cục bộ hay chỉ là vòng sáng?'
  );
  if (facets.includes('breakthrough')) focus.push(
    '- Breakthrough: thay đổi nội tại là gì?',
    '- Breakthrough: thiên tượng có phản chiếu thay đổi đó và có lực cản/cái giá?'
  );
  if (facets.includes('war')) focus.push(
    '- War: có các tầng quân trận/chỉ huy/cường giả/mục tiêu chiến lược?',
    '- War: các tầng mặt đất–tầm thấp–không trung có tác động xuyên nhau hay chỉ là ba phông nền?',
    '- War: projectile/pháp khí chiến trường có đường đi, hành lang bắn, counterplay và hậu quả địa hình?',
    '- War: đại năng/cự vật có xóa sạch vai trò của quân đội một cách vô lý?',
    '- War: soundscape có foreground theo POV và có khoảng bóp âm/im lặng sau va chạm lớn?'
  );
  if (facets.includes('spatial_gate')) focus.push(
    '- Spatial gate: có anchor → alignment → distortion → lock → open → risk?',
    '- Spatial gate: cổng có logic không gian/canon hay chỉ là một vòng sáng?'
  );
  if (facets.includes('dharma_form') || facets.includes('colossal_entity') || facets.includes('transformation')) focus.push(
    '- Power manifestation: nguồn cấu thành, scale anchor, footprint và chức năng có rõ?',
    '- Power manifestation: hình thái lớn/biến hình có cost hoặc điểm yếu và đúng canon?'
  );
  if (facets.includes('sword_dance')) focus.push(
    '- Graceful technique: động tác có motion chain và hiệu ứng bám quỹ tích?',
    '- Graceful technique: nếu đang combat, mỹ cảm có chức năng chiến thuật thật?'
  );
  if (facets.includes('lightning_sword')) focus.push(
    '- Lightning sword: có đường trời → vật dẫn → thân → nén → release → aftermath?',
    '- Lightning sword: đối thủ/cơ chế có counterplay hay chỉ đứng nhận sét?'
  );
  if (facets.includes('character_presence')) focus.push(
    '- Character presence: có 2–4 dấu nhận diện + hành vi thay vì checklist ngoại hình?',
    '- Character presence: POV đang chú ý chi tiết đúng với quan hệ/mục tiêu của người nhìn?'
  );
  if (facets.includes('emotional_subtext')) focus.push(
    '- Relationship subtext: tình cảm có hiện qua hành động/không gian/va chạm thay vì lời giải thích?',
    '- Relationship subtext: trạng thái quan hệ trước và sau cảnh có thay đổi hoặc được làm rõ?'
  );
  return {
    schemaVersion:'1.0',
    kind:'fiction-critic-report',
    conclusion:'not_run',
    focus,
    findings:[],
    freshness:freshness ? {
      sourceHash:String(freshness.sourceHash??''),
      knowledgeVersion:String(freshness.knowledgeVersion??''),
    } : null,
  };
}

export function validateCriticReport(report) {
  const errors=[];
  if (!report || typeof report!=='object') return ['Critic report phải là object.'];
  if (!Array.isArray(report.findings)) errors.push('Critic report phải có findings array (có thể rỗng).');
  if (!['not_run','no_material_issue_found','findings_reported'].includes(String(report.conclusion??''))) {
    errors.push('Critic report conclusion không hợp lệ.');
  }
  for (const [index,finding] of (report.findings??[]).entries()) {
    if (!CRITIC_CATEGORIES.has(String(finding?.category??''))) errors.push(`Finding ${index} có category không hợp lệ.`);
    if (!CRITIC_SEVERITIES.has(String(finding?.severity??''))) errors.push(`Finding ${index} có severity không hợp lệ.`);
    if (!String(finding?.impact??'').trim()) errors.push(`Finding ${index} thiếu impact.`);
    if (finding?.evidence != null && !Array.isArray(finding.evidence)) errors.push(`Finding ${index} evidence phải là array.`);
  }
  return errors;
}

export function createFictionCriticReport({legacy={},freshness=null,chapter=null,segment=null}={}) {
  const issues=Array.isArray(legacy.issues)?legacy.issues.map((value)=>String(value??'').trim()).filter(Boolean):[];
  const severity=({critical:'high',major:'high',minor:'medium',none:'low'})[String(legacy.severity??'').toLowerCase()]??'low';
  const suggestedDirection=(Array.isArray(legacy.revisionInstructions)?legacy.revisionInstructions:[])
    .map((value)=>String(value??'').trim()).filter(Boolean).join(' ');
  const findings=issues.map((impact)=>({
    category:'prose',severity,impact,
    ...(suggestedDirection?{suggestedDirection}:{}),
  }));
  return {
    schemaVersion:'1.0',kind:'fiction-critic-report',
    conclusion:findings.length?'findings_reported':'no_material_issue_found',
    findings,
    scope:{chapter:Number(chapter)||null,segment:segment??null},
    freshness:freshness ? {
      sourceHash:String(freshness.sourceHash??''),
      knowledgeVersion:String(freshness.knowledgeVersion??''),
    } : null,
  };
}

export function createWritingEvaluationTemplate({facets=[],freshness=null}={}) {
  const dims = {
    continuity:{status:'warn',note:''},
    scenePurpose:{status:'warn',note:''},
    characterAgency:{status:'warn',note:''},
    genreFit:{status:'warn',note:''},
    proseRhythm:{status:'warn',note:''},
    expositionControl:{status:'warn',note:''},
    repetition:{status:'warn',note:''}
  };
  if (facets.includes('combat')) {
    Object.assign(dims,{
      spatialClarity:{status:'warn',note:''},
      actionCausality:{status:'warn',note:''},
      counterplay:{status:'warn',note:''},
      powerLegibility:{status:'warn',note:''},
      environmentUse:{status:'warn',note:''}
    });
  }
  if (facets.includes('sect_scenery') || facets.includes('immortal_mountain') || facets.includes('celestial_scale')) {
    Object.assign(dims,{
      viewpointAnchor:{status:'warn',note:''},
      scaleAnchors:{status:'warn',note:''},
      dailyLife:{status:'warn',note:''},
      worldMeaning:{status:'warn',note:''}
    });
  }
  if (facets.includes('formation')) Object.assign(dims,{ formationLogic:{status:'warn',note:''}, formationCounterplay:{status:'warn',note:''} });
  if (facets.includes('breakthrough')) Object.assign(dims,{ internalChange:{status:'warn',note:''}, resistance:{status:'warn',note:''}, newState:{status:'warn',note:''} });
  if (facets.includes('war')) Object.assign(dims,{ strategicLegibility:{status:'warn',note:''}, armyRelevance:{status:'warn',note:''}, battlefieldLayering:{status:'warn',note:''}, projectileLegibility:{status:'warn',note:''}, battlefieldAssetFunction:{status:'warn',note:''}, warSoundscape:{status:'warn',note:''} });
  if (facets.includes('spatial_gate')) Object.assign(dims,{ gateMechanism:{status:'warn',note:''}, spatialRisk:{status:'warn',note:''} });
  if (facets.includes('dharma_form') || facets.includes('colossal_entity') || facets.includes('transformation')) {
    Object.assign(dims,{ manifestationSource:{status:'warn',note:''}, scaleLegibility:{status:'warn',note:''}, manifestationFunction:{status:'warn',note:''}, manifestationCanonFit:{status:'warn',note:''} });
  }
  if (facets.includes('sword_dance')) Object.assign(dims,{ motionContinuity:{status:'warn',note:''}, effectTrace:{status:'warn',note:''}, gracefulFunction:{status:'warn',note:''} });
  if (facets.includes('lightning_sword')) Object.assign(dims,{ conductionPath:{status:'warn',note:''}, bodyLoad:{status:'warn',note:''}, lightningCounterplay:{status:'warn',note:''} });
  if (facets.includes('character_presence')) Object.assign(dims,{ signatureDetails:{status:'warn',note:''}, behaviorBasedPresence:{status:'warn',note:''}, povFilter:{status:'warn',note:''} });
  if (facets.includes('emotional_subtext')) Object.assign(dims,{ subtextThroughAction:{status:'warn',note:''}, relationshipShift:{status:'warn',note:''} });
  return {
    schemaVersion:'1.2',kind:'writing-evaluation',overall:'warn',dimensions:dims,
    craftSignals:[],
    repetitionSignals:Object.fromEntries(REPETITION_SIGNAL_KEYS.map((key)=>[key,[]])),
    notes:[],
    freshness:freshness ? {
      sourceHash:String(freshness.sourceHash??''),
      knowledgeVersion:String(freshness.knowledgeVersion??''),
    } : null,
  };
}

export async function createWritingArtifacts({ taskDir, taskId, taskType, range, exactCard, facets=[], freshness=null }={}) {
  if (!proseTask(taskType)) return null;
  const sceneFile = path.join(taskDir,'scene-plan.template.json');
  const criticFile = path.join(taskDir,'critic-report.template.json');
  const evalFile = path.join(taskDir,'writing-eval.template.json');
  await writeJson(sceneFile, createScenePlanTemplate({taskId,taskType,range,exactCard,facets,freshness}));
  await writeJson(criticFile, createCriticReportTemplate({facets,freshness}));
  await writeJson(evalFile, createWritingEvaluationTemplate({facets,freshness}));
  return {
    scenePlanTemplate:rel(sceneFile),
    criticReportTemplate:rel(criticFile),
    writingEvalTemplate:rel(evalFile)
  };
}

function feedbackRow(item, taskId, range) {
  const text = String(item.text ?? item.summary ?? '').trim();
  if (!text) return null;
  return {
    id:item.id ?? `W-${sha256(`${taskId}-${text}-${Date.now()}`).slice(0,12)}`,
    text,
    tags:[...(item.tags ?? [])],
    facets:[...(item.facets ?? item.tags ?? [])],
    scope:item.scope ?? 'reusable',
    sourceTask:taskId,
    range:range ?? null,
    createdAt:nowIso()
  };
}

async function pushMemory(file, row, max=1000) {
  const data = await readJson(file);
  data.rows.push(row);
  data.rows = data.rows.slice(-max);
  await writeJson(file,data);
}

function validEvalStatus(value) {
  return ['pass','warn','fail'].includes(String(value ?? '').toLowerCase());
}

const CRAFT_SIGNAL_TRENDS=new Set(['emerging','recurring','improving','stable']);

export function normalizeWritingCraftSignal(value) {
  const facet=String(value?.facet??'').trim();
  const observation=String(value?.observation??'').trim();
  const trend=String(value?.trend??'').trim();
  const confidence=Number(value?.confidence);
  const chapterRefs=[...new Set((Array.isArray(value?.chapterRefs)?value.chapterRefs:[])
    .map((chapter)=>Number(chapter)).filter((chapter)=>Number.isInteger(chapter)&&chapter>0))].sort((a,b)=>a-b);
  if (!facet || !observation || !CRAFT_SIGNAL_TRENDS.has(trend)
      || !Number.isFinite(confidence) || confidence<0 || confidence>1 || !chapterRefs.length) return null;
  const evidence=Array.isArray(value?.evidence)
    ? value.evidence.filter((row)=>Number.isInteger(Number(row?.chapter)) && Number(row.chapter)>0
      && Number.isInteger(Number(row?.start)) && Number(row.start)>=0
      && Number.isInteger(Number(row?.end)) && Number(row.end)>=Number(row.start))
      .map((row)=>({chapter:Number(row.chapter),start:Number(row.start),end:Number(row.end)}))
    : undefined;
  return { facet,observation,trend,confidence,chapterRefs,...(evidence?.length?{evidence}: {}) };
}

export function validateWritingEvaluation(evaluation) {
  const errors=[];
  if (!evaluation || typeof evaluation!=='object' || Array.isArray(evaluation)) {
    return ['Writing Eval phải là object.'];
  }
  if (evaluation.kind != null && evaluation.kind!=='writing-evaluation') {
    errors.push('Writing Eval kind phải là writing-evaluation.');
  }
  if (!validEvalStatus(evaluation.overall)) {
    errors.push('Writing Eval overall phải là pass/warn/fail.');
  }
  const dimensions=evaluation.dimensions;
  if (!dimensions || typeof dimensions!=='object' || Array.isArray(dimensions) || !Object.keys(dimensions).length) {
    errors.push('Writing Eval phải có dimensions object không rỗng.');
  } else {
    for (const [name,row] of Object.entries(dimensions)) {
      if (!validEvalStatus(row?.status)) errors.push(`Writing Eval dimension ${name} phải là pass/warn/fail.`);
      if (row?.note != null && typeof row.note!=='string') errors.push(`Writing Eval dimension ${name} note phải là string.`);
    }
  }
  if (!Array.isArray(evaluation.craftSignals)) {
    errors.push('Writing Eval craftSignals phải là array.');
  } else {
    for (const [index,signal] of evaluation.craftSignals.entries()) {
      if (!normalizeWritingCraftSignal(signal)) errors.push(`Writing Eval craft signal ${index} không đúng contract.`);
    }
  }
  if (evaluation.repetitionSignals != null) {
    const signals=evaluation.repetitionSignals;
    if (!signals || typeof signals!=='object' || Array.isArray(signals)) {
      errors.push('Writing Eval repetitionSignals phải là object.');
    } else {
      for (const [key,value] of Object.entries(signals)) {
        if (!REPETITION_SIGNAL_KEYS.includes(key)) errors.push(`Writing Eval repetition signal ${key} không được hỗ trợ.`);
        if (!Array.isArray(value) || value.some((item)=>typeof item!=='string' || !item.trim())) {
          errors.push(`Writing Eval repetition signal ${key} phải là string array.`);
        }
      }
    }
  }
  if (evaluation.freshness != null) {
    if (!String(evaluation.freshness?.sourceHash??'').trim()
        || !String(evaluation.freshness?.knowledgeVersion??'').trim()) {
      errors.push('Writing Eval freshness phải có sourceHash và knowledgeVersion.');
    }
  }
  return errors;
}

export async function settleWritingMemory({ taskId, taskType, delta, taskDir, range, config }={}) {
  await ensureWritingState();
  const result = { learned:0, evaluationStored:false, craftSignalsStored:0, proseGate:null, warnings:[] };

  if (proseTask(taskType)) {
    const scenePlan = path.join(taskDir,'scene-plan.json');
    const critic = path.join(taskDir,'critic-report.json');
    const legacyCritic = path.join(taskDir,'critic-report.md');
    const evalFile = path.join(taskDir,'writing-eval.json');

    if (config?.writingRuntime?.requireScenePlan !== false && !fs.existsSync(scenePlan)) {
      result.warnings.push('Thiếu scene-plan.json; scene plan được khuyến nghị nhưng không chặn settle prose.');
    }
    if (!fs.existsSync(critic) && !fs.existsSync(legacyCritic)) {
      result.warnings.push('Thiếu critic-report.json; critic pass được khuyến nghị nhưng không chặn settle prose.');
    } else if (fs.existsSync(critic)) {
      const criticErrors=validateCriticReport(await readJson(critic));
      if (criticErrors.length) result.warnings.push(`critic-report.json không đúng contract: ${criticErrors.join(' ')}`);
      else result.criticStored=true;
    } else {
      result.warnings.push('critic-report.md là legacy artifact; hãy dùng critic-report.json cho findings có cấu trúc.');
    }
    if (config?.writingRuntime?.requireWritingEval !== false && !fs.existsSync(evalFile)) {
      result.warnings.push('Thiếu writing-eval.json; writing eval được khuyến nghị nhưng không chặn settle prose.');
    }

    if (fs.existsSync(evalFile)) {
      const evaluation = await readJson(evalFile);
      const evaluationErrors=validateWritingEvaluation(evaluation);
      if (evaluationErrors.length) {
        result.warnings.push(`writing-eval.json không đúng contract: ${evaluationErrors.join(' ')}`);
      } else {
        const dims = evaluation.dimensions;
        const critical = config?.writingRuntime?.criticalDimensions ?? ['continuity','scenePurpose','characterAgency','genreFit'];
        const failed = critical.filter((name)=>String(dims[name]?.status ?? '').toLowerCase()==='fail');
        if (failed.length) {
          result.warnings.push(`Writing Eval còn critical FAIL: ${failed.join(', ')}; nên revise nhưng tác giả vẫn có thể settle.`);
        }
        await pushMemory(EVALUATIONS,{
          taskId,taskType,range,evaluation,completedAt:nowIso()
        },1500);
        for (const candidate of evaluation.craftSignals) {
          const signal=normalizeWritingCraftSignal(candidate);
          await pushMemory(CRAFT_SIGNALS,{
            ...signal,
            text:signal.observation,
            tags:[signal.facet],
            facets:[signal.facet],
            taskId,taskType,range,createdAt:nowIso(),
          },1500);
          result.craftSignalsStored += 1;
        }
        for (const [facet,observations] of Object.entries(evaluation.repetitionSignals??{})) {
          if (!REPETITION_SIGNAL_KEYS.includes(facet) || !Array.isArray(observations)) continue;
          for (const observation of observations) {
            const signal=normalizeWritingCraftSignal({
              facet,observation,trend:'recurring',confidence:0.75,
              chapterRefs:[Number(range?.from)].filter((chapter)=>Number.isInteger(chapter)&&chapter>0),
            });
            if (!signal) continue;
            await pushMemory(CRAFT_SIGNALS,{
              ...signal,text:signal.observation,tags:[signal.facet],facets:[signal.facet],
              taskId,taskType,range,createdAt:nowIso(),
            },1500);
            result.craftSignalsStored += 1;
          }
        }
        result.evaluationStored = true;
        result.proseGate = { criticalFailed:failed, overall:evaluation.overall ?? null };
      }
    }
  }

  for (const item of delta?.writingFeedback ?? []) {
    const row = feedbackRow(item,taskId,range);
    if (!row) continue;
    const polarity = String(item.polarity ?? (item.promote ? 'preference' : 'accepted')).toLowerCase();
    if (polarity === 'rejected' || polarity === 'negative') await pushMemory(REJECTED,row);
    else if (polarity === 'preference' || item.promote === true) await pushMemory(PREFERENCES,row);
    else await pushMemory(ACCEPTED,row);
    result.learned += 1;
  }
  return result;
}

export async function writingStatus() {
  await ensureWritingState();
  const prefs = await readJson(PREFERENCES);
  const accepted = await readJson(ACCEPTED);
  const rejected = await readJson(REJECTED);
  const evals = await readJson(EVALUATIONS);
  const craftSignals = await readJson(CRAFT_SIGNALS);
  return {
    preferences:(prefs.rows ?? []).length,
    acceptedPatterns:(accepted.rows ?? []).length,
    rejectedPatterns:(rejected.rows ?? []).length,
    evaluations:(evals.rows ?? []).length,
    craftSignals:(craftSignals.rows ?? []).length
  };
}
