import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { projectNodeLinks, updateNodeLink } from '../../shared/story-graph/node-links.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const skill = (name) => readFileSync(resolve(root, name), 'utf8');
const globalOutline = skill('skills/outline-engineering/SKILL.md');
const edgesSkill = skill('skills/story-graph-edge-modeling/SKILL.md');
const auditSkill = skill('skills/story-graph-integrity-audit/SKILL.md');
const gpt = skill('plugins/gpt-plus/skills/novelos-outline-workflow/SKILL.md');
const claude = skill('plugins/claude/skills/novelos-outline-workflow/SKILL.md');
const reverse = skill('skills/reverse-story-engineering/SKILL.md');
const make = (id, kind, data = {}) => ({ id, kind, data: { ...data } });
const outgoing = (nodes, from) => projectNodeLinks(nodes).filter((edge) => edge.from === from);

test('1. three current canons and two applied motifs yield five node-owned reference edges', () => {
  const nodes = [
    make('arc', 'outline', { next: null, canons: ['c1', 'c2', 'c3'], motifs: ['m1', 'm2'] }),
    ...['c1', 'c2', 'c3'].map((id) => make(id, 'canon')),
    ...['m1', 'm2'].map((id) => make(id, 'motif')),
  ];
  const edges = outgoing(nodes, 'arc');
  assert.equal(edges.length, 5);
  assert.equal(edges.filter(({ kind }) => kind === 'outline_links_canon').length, 3);
  assert.equal(edges.filter(({ kind }) => kind === 'outline_uses_resource').length, 2);
  assert.match(globalOutline, /Sáng tác node → Khai báo liên kết/);
  assert.match(gpt, /same.*candidate/is);
  assert.match(claude, /same.*candidate/is);
});

test('2. reading without motif application does not add a motif link', () => {
  const edges = outgoing([
    make('arc', 'outline', { next: null, canons: ['c1'] }),
    make('c1', 'canon'),
    make('unused', 'motif'),
  ], 'arc');
  assert.equal(edges.length, 1);
  assert.equal(edges.some(({ kind }) => kind === 'outline_uses_resource'), false);
  assert.match(edgesSkill, /do not link resources merely read for context/i);
});

test('3. L1/L2 order and parent refinement remain independently typed', () => {
  const nodes = [
    make('l1', 'outline', { next: 'l1b' }),
    make('l1b', 'outline', { next: 'l2' }),
    make('l2', 'outline', { next: null }),
  ];
  assert.equal(updateNodeLink(nodes, {
    kind: 'outline_refines_parent', from: 'l2', to: 'l1',
    scope: 'outline', role: 'semantic-refinement',
  }), true);
  assert.equal(outgoing(nodes, 'l2').filter(({ kind, to }) => kind === 'outline_refines_parent' && to === 'l1').length, 1);
  assert.ok(outgoing(nodes, 'l1').some(({ kind, to }) => kind === 'sequence_next' && to === 'l1b'));
  assert.ok(outgoing(nodes, 'l1b').some(({ kind, to }) => kind === 'sequence_next' && to === 'l2'));
  assert.match(globalOutline, /actual causal subdivision/);
  assert.match(gpt, /meaningful causal decomposition/);
});

test('4. edited parent requires dependent reference/version recheck (skill contract)', () => {
  assert.match(globalOutline, /revised parent\/source version triggers targeted dependent-link rechecking/i);
  assert.match(auditSkill, /changed parent\/source version requires a targeted dependency audit/i);
  assert.match(gpt, /current approved parent stable ID and version/i);
  assert.match(auditSkill, /GRAPH_NOT_VERIFIED/);
});

test('5. direct chapter bypass and reverse reconstruction remain available (skill contract)', () => {
  assert.match(globalOutline, /author may write a chapter with no outline/i);
  assert.match(reverse, /importStoryChapters/);
  assert.match(reverse, /same proposal/);
  assert.match(gpt, /Direct author chapters and subsequent reverse construction/i);
});

test('6. short cold open can directly become chapter map (skill contract)', () => {
  assert.match(globalOutline, /short cold open may go straight to a chapter map/i);
  assert.match(gpt, /short cold open can directly become a chapter map/i);
  assert.doesNotMatch(gpt, /minimumPlausibleChapters\x60 of at least five/i);
  assert.match(claude, /Never invent extra chapters/);
});

test('proposal save/approval alone is not graph verification', () => {
  for (const text of [globalOutline, gpt, claude, auditSkill]) {
    assert.match(text, /approv/i);
  }
  assert.match(gpt, /getStoryDocument\(auditGraph=true\)/);
  assert.match(auditSkill, /expected set/);
});
