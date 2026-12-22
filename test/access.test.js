const test = require("node:test"),
  assert = require("node:assert/strict");
const { openIssue } = require("../src/access");
function mock({
  allow = true,
  existing = false,
  edit = false,
  error = false,
} = {}) {
  const reads = [];
  const route = (parts, id) => parts.join(id);
  const request = async (path) => ({
    ok: !path.includes("/issue/9?") || allow,
    json: async () =>
      path.includes("permissions")
        ? {
            permissions: {
              BROWSE_PROJECTS: { havePermission: true },
              EDIT_ISSUES: { havePermission: edit },
            },
          }
        : path.includes("/issue/9?")
          ? { id: "9", key: "HW-9" }
          : { fields: { issuetype: { subtask: true }, parent: { id: "9" } } },
  });
  const kvs = {
    get: async (key) => {
      reads.push(key);
      if (error) throw Error("details");
      return key === "prism:9" || existing ? { bom: "private" } : undefined;
    },
  };
  return {
    reads,
    run: (read = true) => openIssue({ id: "10", request, route, read, kvs }),
  };
}
test("subtask returns only a visible parent link", async () =>
  assert.deepEqual(await mock().run(), { parentKey: "HW-9", hasBoard: true }));
test("no parent KVS lookup without visibility", async () => {
  const m = mock({ allow: false });
  await assert.rejects(m.run(), /Parent issue unavailable/);
  assert.deepEqual(m.reads, ["prism:10"]);
});
test("existing child board remains readable", async () =>
  assert.equal((await mock({ existing: true }).run()).saved.bom, "private"));
test("no direct child writes or viewer edits", async () => {
  await assert.rejects(mock().run(false), /Edit Issues/);
  await assert.rejects(mock({ edit: true }).run(false), /parent issue/);
});
test("storage diagnostics hide internals", async () =>
  await assert.rejects(mock({ error: true }).run(), /storage unavailable/));
test("stalled Forge reads time out, retry opens a board", async () => {
  const { readPanel } = await import("../ui/start.mjs");
  await assert.rejects(
    readPanel(() => new Promise(() => {}), 10),
    /bridge/,
  );
  const bridge = async () => ({
    view: {
      getContext: async () => ({ extension: { issue: { key: "HW-1" } } }),
    },
    invoke: async () => ({ bom: "abc" }),
  });
  await assert.rejects(
    readPanel(
      async () => ({
        ...(await bridge()),
        invoke: () => new Promise(() => {}),
      }),
      10,
    ),
    /permissions/,
  );
  assert.equal((await readPanel(bridge)).issue, "HW-1");
});
test("startup recovers from a failed read and directs subtask reviewers to Jira", async () => {
  const { startPanel } = await import("../ui/start.mjs");
  let card,
    attempts = 0,
    opened,
    render;
  const main = { before: (e) => (card = e) };
  const element = () => ({
    children: [],
    setAttribute() {},
    append(el) {
      this.children.push(el);
    },
    replaceChildren(...els) {
      this.children = els;
    },
    remove() {
      this.removed = true;
    },
  });
  const doc = { createElement: element, querySelector: () => main };
  const bridge = async () => ({
    view: {
      getContext: async () => ({ extension: { issue: { key: "HW-2" } } }),
    },
    invoke: async () =>
      ++attempts === 1 ? { loadError: "Jira unavailable" } : { bom: "csv" },
    router: { navigate: async (path) => (opened = path) },
  });
  await startPanel((key) => (render = key), bridge, doc);
  assert.equal(main.hidden, true);
  assert.equal(card.children[2].textContent, "Retry");
  await card.children[2].onclick();
  assert.equal(render, "HW-2");
  assert.equal(main.hidden, false);
  assert.ok(card.removed);
  await startPanel(
    () => assert.fail(),
    async () => ({
      ...(await bridge()),
      invoke: async () => ({ parentKey: "HW-1", hasBoard: true }),
    }),
    doc,
  );
  assert.equal(main.hidden, true);
  await card.children[2].onclick();
  assert.equal(opened, "/browse/HW-1");
});

test("late Jira context cannot start a read after timeout", async () => {
  const { readPanel } = await import("../ui/start.mjs");
  let finish,
    reads = 0;
  const context = new Promise((resolve) => {
    finish = resolve;
  });
  const stages = [];
  const bridge = async () => ({
    view: { getContext: () => context },
    invoke: () => {
      reads++;
    },
  });
  await assert.rejects(
    readPanel(bridge, 10, (s) => stages.push(s)),
    /getting Jira issue context/,
  );
  finish({ extension: { issue: { key: "PCB-1" } } });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(reads, 0);
  assert.equal(stages.length, 1);
});
