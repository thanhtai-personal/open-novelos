import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { filterAdminProjects, getOwnershipAction, pendingOwnerTransferFor } from "./domain/admin-project-registry-policy.mjs";

const base = new URL("./", import.meta.url);
const panel = await readFile(new URL("components/AdminProjectRegistryPanel.tsx", base), "utf8");
const filters = await readFile(new URL("components/AdminProjectFilters.tsx", base), "utf8");
const drawer = await readFile(new URL("components/AdminOwnershipDrawer.tsx", base), "utf8");

const projects = [
  { id: "a", name: "Alpha", slug: "alpha", status: "ACTIVE", ownerUserId: null },
  { id: "b", name: "BETA", slug: "beta", status: "ARCHIVED", ownerUserId: "author-1", ownerEmail: "owner@example.com" },
  { id: "c", name: "Gamma", slug: "gamma", status: "ACTIVE", ownerUserId: "author-2" },
];

test("registry search and filters are literal and case-insensitive", () => {
  assert.deepEqual(filterAdminProjects(projects, { query: " BETA ", ownership: "all", status: "all" }).map(x=>x.id), ["b"]);
  assert.deepEqual(filterAdminProjects(projects, { query: "owner@example", ownership: "all", status: "all" }).map(x=>x.id), ["b"]);
  assert.deepEqual(filterAdminProjects(projects, { query: "", ownership: "ownerless", status: "all" }).map(x=>x.id), ["a"]);
  assert.deepEqual(filterAdminProjects(projects, { query: "", ownership: "owned", status: "ACTIVE" }).map(x=>x.id), ["c"]);
});

test("direct assignment remains ownerless-only, owned always requests consent", () => {
  assert.equal(getOwnershipAction(projects[0]), "assign");
  assert.equal(getOwnershipAction(projects[1]), "request-transfer");
  assert.equal(pendingOwnerTransferFor("b", [
    { projectId:"b",status:"APPROVED" },
    { projectId:"b",status:"PENDING" },
  ])?.status, "PENDING");
  assert.equal(pendingOwnerTransferFor("b", [{ projectId:"b",status:"REJECTED" }]), undefined);
});

test("one filtered registry with selection, pagination and actionable ownership drawer", () => {
  assert.match(panel, /<AdminProjectFilters/u);
  assert.match(panel, /<AdminOwnershipDrawer/u);
  assert.match(panel, /filterAdminProjects/u);
  assert.match(panel, /setProjectsPage\(1\)/u);
  assert.doesNotMatch(panel, /visibleOwnerlessProjects/u);
  assert.match(filters, /type="search"/u);
  assert.match(drawer, /window\.confirm/u);
  assert.match(drawer, /sync\.requestOwnerTransfer/u);
  assert.match(drawer, /sync\.actions\.claimLegacy/u);
  assert.match(drawer, /role="dialog"/u);
  assert.match(drawer, /aria-modal/u);
});
