import assert from "node:assert/strict";
import test from "node:test";
import {
  countPendingAccessRequests,
  countOwnerlessProjects,
  countPendingTransfers,
  countManagedUsers,
} from "./admin-overview-metrics.mjs";

test("pending author access counts only PENDING requests", () => {
  assert.equal(countPendingAccessRequests(undefined), undefined);
  assert.equal(countPendingAccessRequests([]), 0);
  assert.equal(countPendingAccessRequests([
    { id: "a", status: "PENDING" },
    { id: "b", status: "APPROVED" },
    { id: "c", status: "PENDING" },
  ]), 2);
});

test("ownerless registry counts only projects without an owner", () => {
  assert.equal(countOwnerlessProjects(undefined), undefined);
  assert.equal(countOwnerlessProjects([
    { id: "a", ownerUserId: null },
    { id: "b", ownerUserId: "owner-1" },
    { id: "c", ownerUserId: null },
  ]), 2);
});

test("transfer requests count only decisions awaiting current author", () => {
  assert.equal(countPendingTransfers(undefined), undefined);
  assert.equal(countPendingTransfers([
    { id: "a", status: "PENDING" },
    { id: "b", status: "REJECTED" },
    { id: "c", status: "APPROVED" },
    { id: "d", status: "PENDING" },
  ]), 2);
});

test("users metric relies on server total rather than one page length", () => {
  assert.equal(countManagedUsers(undefined), undefined);
  assert.equal(countManagedUsers({ items: [{ id: "a" }], total: 42 }), 42);
  assert.equal(countManagedUsers({ items: [], total: 0 }), 0);
});
