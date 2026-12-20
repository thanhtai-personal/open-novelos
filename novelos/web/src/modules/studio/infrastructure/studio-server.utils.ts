import fsp from "node:fs/promises";
import path from "node:path";
import type { JsonObject, JsonValue } from "@/modules/studio/domain/studio.types";

export function isLocalMode() {
  return process.env.NOVEL_OS_LOCAL_MODE === "1";
}

export function assertLocalMode() {
  if (!isLocalMode()) {
    throw new Error("LOCAL_MODE_REQUIRED");
  }
}

export function appRoot() {
  return path.resolve(process.env.NOVEL_OS_APP_ROOT || process.cwd());
}

export async function readJson<T>(file: string, fallback: T): Promise<T> {
  try { return JSON.parse(await fsp.readFile(file, "utf8")) as T; }
  catch { return fallback; }
}

export async function writeJsonAtomic(file: string, value: unknown) {
  await fsp.mkdir(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await fsp.writeFile(temp, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await fsp.rename(temp, file);
}

export function toJsonValue(value: unknown): JsonValue {
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (Array.isArray(value)) return value.map((item) => toJsonValue(item));
  if (typeof value === "object") {
    const out: JsonObject = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) out[key] = toJsonValue(item);
    return out;
  }
  return String(value);
}

export function toJsonObject(value: unknown): JsonObject {
  const next = toJsonValue(value);
  return next && typeof next === "object" && !Array.isArray(next) ? next as JsonObject : {};
}

export function toJsonObjectArray(value: unknown): JsonObject[] {
  return Array.isArray(value) ? value.map((item) => toJsonObject(item)) : [];
}
