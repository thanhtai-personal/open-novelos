import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(
  new URL("./admin-user.gateway.ts", import.meta.url),
  "utf8",
);

test("managed-user lists normalize a null API payload before consumers read items", () => {
  assert.match(
    source,
    /function normalizeManagedUsersPage\(\s*page: ManagedUsersPage \| null,\s*requestedPage: number,\s*requestedPageSize: number,\s*\): ManagedUsersPage/u,
  );
  assert.match(
    source,
    /items: page\?\.items \?\? \[\],\s*page: page\?\.page \?\? requestedPage,\s*pageSize: page\?\.pageSize \?\? requestedPageSize,\s*total: page\?\.total \?\? 0,/u,
  );
  assert.match(source, /authenticatedApiRequest<ManagedUsersPage \| null>/u);
  assert.match(source, /return normalizeManagedUsersPage\(response, page, pageSize\);/u);
});
