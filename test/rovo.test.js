const { test } = require("node:test");
const assert = require("node:assert/strict");
const { transformSync } = require("esbuild");
const code = transformSync(
  require("node:fs").readFileSync("src/index.js", "utf8"),
  { format: "cjs" },
).code;
const { initial } = require("../src/state");
function mock(visible, record) {
  const calls = [];
  let board;
  const mocks = {
    "@forge/api": {
      route: (parts, id) => parts.join(id),
      asUser: () => ({
        requestJira: async (path) => {
          calls.push(path);
          return { ok: visible, json: async () => ({ id: "45", key: "HW-1" }) };
        },
      }),
    },
    "@forge/kvs": {
      kvs: {
        get: async (key) => {
          calls.push(key);
          return record;
        },
      },
    },
    "@forge/resolver": class {
      define(key, handler) {
        board = handler;
      }
      getDefinitions() {}
    },
  };
  const mod = { exports: {} };
  new Function("module", "require", code)(
    mod,
    (k) => mocks[k] || require("../src/" + k),
  );
  return { calls, board, ...mod.exports };
}
test("malformed issue key never reaches Jira", async () => {
  const { calls, audit } = mock(true, initial());
  assert.ok((await audit({ issueKey: "bad" })).error);
  assert.equal(calls.length, 0);
});
test("issue hidden from user never reads KVS", async () => {
  const { calls, audit } = mock(false, initial());
  assert.ok((await audit({ issueKey: "HW-1" })).error);
  assert.equal(calls.length, 1);
});
test("missing board does not invent demo results", async () => {
  const { audit } = mock(true);
  assert.ok((await audit({ issueKey: "HW-1" })).error);
});
test("agent reports saved checks and disciplines without notes", async () => {
  const { calls, audit } = mock(true, initial());
  const r = await audit({ issueKey: "hw-1" });
  assert.equal(calls[1], "prism:45");
  assert.equal(r.state, "Blocked");
  assert.equal(r.reviews.length, 3);
  assert.equal(r.checks[0].value, 800);
  assert.equal("review" in r.reviews[0], false);
});

test("workflow validator handles Jira transition payload", async () => {
  const { calls, validateRelease } = mock(true, initial());
  assert.equal((await validateRelease({ issue: { id: "45" } })).result, false);
  assert.deepEqual(calls, ["prism:45"]);
});
test("panel checks issue visibility before reading records", async () => {
  const { calls, board } = mock(false, initial());
  await assert.rejects(
    board({
      payload: { type: "read" },
      context: { accountId: "me", extension: { issue: { id: "45" } } },
    }),
  );
  assert.equal(calls.length, 1);
  assert.ok(calls[0].startsWith("/rest/api/3/issue/45"));
});
test("Rovo separates a targeted simulation from saved release evidence", async () => {
  const record = initial(),
    { audit } = mock(true, record);
  const r = await audit({
    issueKey: "HW-1",
    loadChangePct: "20",
    loadRef: "u3",
  });
  assert.equal(r.simulation.checks[0].value, 870);
  assert.equal(r.lowestCurrentMargin.margin_mA, -100);
  assert.equal(r.checks[0].value, 800);
  assert.equal(r.gate.result, false);
  assert.equal(r.fieldChanges.find((c) => c.field === "Limit_mA").from, 1000);
  assert.deepEqual(record, initial());
});
test("bad Rovo scenario never falls back to all loads", async () => {
  const { audit } = mock(true, initial());
  for (const data of [
    { loadChangePct: "20", loadRef: "U1" },
    { loadChangePct: "201" },
    { loadRef: "U3" },
    { loadChangePct: "abc" },
  ]) {
    const r = await audit({ issueKey: "HW-1", ...data });
    assert.ok(r.simulation.error);
    assert.equal(r.state, "Blocked");
  }
});
