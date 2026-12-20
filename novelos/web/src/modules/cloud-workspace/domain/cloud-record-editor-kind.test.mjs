import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import {
  cloudChapterNumber,
  cloudRecordEditorKind,
} from "./cloud-record-editor-kind.mjs";

const cloudRecordEditor = readFileSync(
  fileURLToPath(
    new URL(
      "../presentation/components/CloudRecordEditor.tsx",
      import.meta.url,
    ),
  ),
  "utf8",
);

test("routes Cloud chapter records to the author manuscript editor", () => {
  assert.equal(
    cloudRecordEditorKind({ recordType: "DOCUMENT", subtype: "CHAPTER" }),
    "manuscript",
  );
});

test("keeps project data in its validated JSON editor", () => {
  assert.equal(
    cloudRecordEditorKind({ recordType: "PROJECT_DATA", subtype: "PROJECT" }),
    "json",
  );
});

test("routes other Cloud records to the Markdown editor", () => {
  assert.equal(
    cloudRecordEditorKind({ recordType: "DOCUMENT", subtype: "CANON" }),
    "markdown",
  );
  assert.equal(
    cloudRecordEditorKind({ recordType: "IDEA", subtype: "IDEA" }),
    "markdown",
  );
});

test("reads chapter numbers from Cloud paths and supports unnumbered drafts", () => {
  assert.equal(
    cloudChapterNumber({
      sourceRef: "manuscript/ready/chapter-00012-the-crossing.md",
      title: "The Crossing",
    }),
    12,
  );
  assert.equal(
    cloudChapterNumber({
      sourceRef: "manuscript/drafts/untitled-scene--abc123.md",
      title: "Untitled scene",
    }),
    0,
  );
});

test("connects the manuscript editor to the shared Cloud draft and save flow", () => {
  assert.match(cloudRecordEditor, /selectedEditorKind === "manuscript"/u);
  assert.match(
    cloudRecordEditor,
    /<AuthorChapterEditor[\s\S]*?value=\{cloud\.draft\}/u,
  );
  assert.match(cloudRecordEditor, /onChange=\{cloud\.setDraft\}/u);
  assert.match(cloudRecordEditor, /onSave=\{\(\) => \{ if \(!rawReviewOnly\) void cloud\.save\(\); \}\}/u);
  assert.match(cloudRecordEditor, /disabled=\{cloud\.saving \|\| rawReviewOnly\}/u);
});
