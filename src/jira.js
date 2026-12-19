const { plan } = require("./release");
async function locked(kvs, id, operation) {
  const key = "prism-mutex:" + id;
  try {
    await kvs.set(key, true, {
      keyPolicy: "FAIL_IF_EXISTS",
      ttl: { value: 2, unit: "MINUTES" },
    });
  } catch {
    throw Error("Prism cannot reserve this issue. Please reload and retry.");
  }
  try {
    return await operation();
  } finally {
    await kvs.delete(key);
  }
}
async function createReviews({ id, current, request, route, op, kvs }) {
  if (!current || !current.version || op.version !== current.version)
    throw Error("Save or refresh the current board first.");
  const pending = plan(current);
  const chosen = pending.filter(
    (t) => Array.isArray(op.domains) && op.domains.includes(t.domain),
  );
  if (!chosen.length || chosen.length !== op.domains.length)
    throw Error("Select current open reviews.");
  const parent = await request(
    route`/rest/api/3/issue/${id}?fields=project,subtasks,issuetype`,
  );
  if (!parent.ok) throw Error("Cannot read parent issue.");
  const { fields } = await parent.json();
  if (fields.issuetype.subtask) throw Error("Open Prism on a parent issue.");
  const project = fields.project.id;
  const metadata = await request(
    route`/rest/api/3/issue/createmeta/${project}/issuetypes?maxResults=100`,
  );
  if (!metadata.ok) throw Error("Cannot read available Jira issue types.");
  const available = await metadata.json();
  const types = (available.issueTypes || available.values || []).filter(
    (t) => t.subtask,
  );
  if (types.length !== 1)
    throw Error(
      "This project needs one available subtask type for automatic creation.",
    );
  const results = [];
  for (const task of chosen) {
    const receipt = "prism-eco:" + id + ":" + task.revision + ":" + task.domain;
    const existing = (fields.subtasks || []).find(
      (child) => child.fields?.summary === task.title,
    );
    const known = await kvs.get(receipt);
    if (existing || known) {
      results.push({
        title: task.title,
        key: existing?.key || known,
        status: "Already created",
      });
      continue;
    }
    const body = {
      fields: {
        project: { id: project },
        parent: { id: String(id) },
        issuetype: { id: types[0].id },
        summary: task.title,
        description: {
          type: "doc",
          version: 1,
          content: task.description
            .split("\n")
            .map((text) => ({
              type: "paragraph",
              content: [{ type: "text", text }],
            })),
        },
      },
    };
    const result = await request(route`/rest/api/3/issue`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!result.ok) {
      results.push({
        title: task.title,
        status: "Creation failed · HTTP " + result.status,
      });
      continue;
    }
    const { key } = await result.json();
    await kvs.set(receipt, key);
    results.push({ title: task.title, key, status: "Created" });
  }
  return { results };
}
module.exports = { locked, createReviews };
