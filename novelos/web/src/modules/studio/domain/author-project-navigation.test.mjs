import assert from "node:assert/strict";
import test from "node:test";
import {
  authorProjectActionHref, projectIdFromPath, readLastOpenedProject,
  rememberLastOpenedProject, selectResumeProject,
} from "./author-project-navigation.ts";

test("Local routes and Cloud query tab routes open the intended writing step", () => {
  assert.equal(authorProjectActionHref({id:"my-novel",source:"local"},"write"),"/projects/my-novel/write");
  assert.equal(authorProjectActionHref({id:"my-novel",source:"local"},"plan","outline"),"/projects/my-novel/plan?view=outline");
  assert.equal(authorProjectActionHref({id:"cloud-id",source:"cloud"},"write"),"/projects/cloud-id?tab=editor");
  assert.equal(authorProjectActionHref({id:"cloud-id",source:"cloud"},"plan","outline"),"/projects/cloud-id?tab=outline");
  assert.equal(authorProjectActionHref({id:"cloud-id",source:"cloud"},"plan","ideas"),"/projects/cloud-id?tab=ideas");
  assert.equal(authorProjectActionHref({id:"cloud-id",source:"cloud"},"review","gpt"),"/projects/cloud-id?tab=reviews");
  assert.equal(authorProjectActionHref({id:"cloud-id",source:"cloud"},"bible","canon"),"/projects/cloud-id?tab=state");
});

test("recent preference never bypasses accessible project list", () => {
  const a={id:"A",source:"local"}, b={id:"B",source:"cloud"};
  assert.equal(selectResumeProject([a,b],"B"),b);
  assert.equal(selectResumeProject([a,b],"removed"),a);
  assert.equal(selectResumeProject([a,b],null),a);
  assert.equal(selectResumeProject([],"B"),undefined);
});

test("project route extraction ignores malformed and unrelated paths", () => {
  assert.equal(projectIdFromPath("/projects/my-story/write"),"my-story");
  assert.equal(projectIdFromPath("/projects/abc%20def"),"abc def");
  assert.equal(projectIdFromPath("/projects"),null);
  assert.equal(projectIdFromPath("/projects/%2Fsettings/write"),null);
  assert.equal(projectIdFromPath("/projects/%EE"),null);
});

test("recent project is scoped to account and optional browser storage", () => {
  const prior=globalThis.window;
  const data=new Map();
  try {
    globalThis.window={localStorage:{
      getItem:key=>data.get(key)??null,
      setItem:(key,value)=>data.set(key,value),
    }};
    rememberLastOpenedProject("author-a","/projects/cloud-1");
    rememberLastOpenedProject("author-b","/projects/local-2/write");
    rememberLastOpenedProject("author-a","/admin/skills");
    assert.equal(readLastOpenedProject("author-a"),"cloud-1");
    assert.equal(readLastOpenedProject("author-b"),"local-2");
    assert.equal(readLastOpenedProject("other"),null);
    globalThis.window={localStorage:{getItem(){throw Error("blocked")},setItem(){throw Error("blocked")}}};
    assert.equal(readLastOpenedProject("author-a"),null);
    assert.doesNotThrow(()=>rememberLastOpenedProject("author-a","/projects/new/write"));
  } finally {
    if(prior===undefined)delete globalThis.window;
    else globalThis.window=prior;
  }
});
