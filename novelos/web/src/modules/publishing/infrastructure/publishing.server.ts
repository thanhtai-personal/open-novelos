import fsp from "node:fs/promises";
import path from "node:path";
import type { PublishingProgress, PublishingTracker } from "@/modules/publishing/domain/publishing.types";
import { resolveWorkspaceProject, writeTextAtomic } from "@/shared/server/project-workspace";

const TRACKER = "publishing/theo-doi-tien-do-dang.md";
const START = "<!-- RELEASE_TRACKER_START -->";
const END = "<!-- RELEASE_TRACKER_END -->";

function cell(value: string) {
  return value.trim().replace(/^`|`$/g, "");
}

function parseNumber(value: string) {
  return Number(cell(value).replace(/[^\d-]/g, "")) || 0;
}

function parseRows(markdown: string): PublishingProgress[] {
  const start = markdown.indexOf(START);
  const end = markdown.indexOf(END);
  if (start < 0 || end < 0 || end <= start) return [];
  const block = markdown.slice(start + START.length, end);
  return block.split(/\r?\n/).filter((line) => /^\|\s*`[^`]+`/.test(line)).map((line) => {
    const cols = line.split("|").slice(1, -1).map((value) => value.trim());
    return {
      platformKey: cell(cols[0] ?? ""),
      label: cell(cols[1] ?? ""),
      targetLag: cell(cols[2] ?? ""),
      lastPublishedChapter: parseNumber(cols[3] ?? "0"),
      queuedChapter: parseNumber(cols[4] ?? "0"),
      monetization: cell(cols[5] ?? ""),
      status: cell(cols[6] ?? ""),
      lastPublishedAt: cell(cols[7] ?? "—"),
      contentUrlOrId: cell(cols[8] ?? "—"),
    };
  });
}

function scalar(markdown: string, key: string) {
  const line = markdown.split(/\r?\n/).find((row) => row.includes(`| \`${key}\` |`));
  if (!line) return "0";
  const cols = line.split("|").slice(1, -1).map((value) => cell(value));
  return cols[1] ?? "0";
}

export async function getPublishingTrackerServer(projectId: string): Promise<PublishingTracker> {
  const { root } = await resolveWorkspaceProject(projectId);
  const file = path.join(root, TRACKER);
  const markdown = await fsp.readFile(file, "utf8");
  return {
    file: TRACKER,
    releaseReadyChapter: Number(scalar(markdown, "RELEASE_READY_CHAPTER")) || 0,
    paidHeadChapter: Number(scalar(markdown, "PAID_HEAD_CHAPTER")) || 0,
    editedBuffer: Number(scalar(markdown, "EDITED_BUFFER")) || 0,
    lastAudit: scalar(markdown, "TRACKER_LAST_AUDIT"),
    rows: parseRows(markdown),
  };
}

function tableRow(row: PublishingProgress) {
  return `| \`${row.platformKey}\` | ${row.label} | \`${row.targetLag}\` | \`${row.lastPublishedChapter}\` | \`${row.queuedChapter}\` | \`${row.monetization}\` | \`${row.status}\` | \`${row.lastPublishedAt || "—"}\` | \`${row.contentUrlOrId || "—"}\` |`;
}

export async function updatePublishingProgressServer(projectId: string, incoming: PublishingProgress) {
  const { root } = await resolveWorkspaceProject(projectId);
  const file = path.join(root, TRACKER);
  let markdown = await fsp.readFile(file, "utf8");
  const rows = parseRows(markdown);
  const index = rows.findIndex((row) => row.platformKey === incoming.platformKey);
  if (index < 0) throw new Error(`Không tìm thấy platform_key ${incoming.platformKey}.`);
  rows[index] = { ...rows[index], ...incoming };

  const start = markdown.indexOf(START);
  const end = markdown.indexOf(END);
  const header = `\n\n| platform_key | Nền tảng / format | target_lag | last_published_chapter | queued_chapter | monetization | status | last_published_at | content_url_or_id |\n|---|---|---:|---:|---:|---|---|---|---|\n`;
  const block = `${START}${header}${rows.map(tableRow).join("\n")}\n\n`;
  markdown = `${markdown.slice(0, start)}${block}${markdown.slice(end)}`;
  markdown = markdown.replace(/\*\*Cập nhật:\*\*\s*`[^`]+`/, `**Cập nhật:** \`${new Date().toISOString().slice(0, 10)}\``);
  await writeTextAtomic(file, markdown);
  return getPublishingTrackerServer(projectId);
}
