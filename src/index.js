import Resolver from "@forge/resolver";
import api, { route } from "@forge/api";
import { kvs } from "@forge/kvs";
import { initial, update } from "./state";
const { decision, explain, revision } = require("./release");
const { locked, createReviews } = require("./jira");
export async function validateRelease(args) {
  const id = args?.issue?.id;
  if (!id) return decision(null);
  try {
    return decision(await kvs.get("prism:" + id));
  } catch {
    return {
      result: false,
      errorMessage:
        "Prism could not load the saved review. Retry the transition.",
    };
  }
}
const resolver = new Resolver();
resolver.define("board", async ({ payload, context }) => {
  const id = context.extension?.issue?.id;
  if (!id || !context.accountId) throw Error("Jira issue context required.");
  const visible = await api
    .asUser()
    .requestJira(route`/rest/api/3/issue/${id}?fields=summary`);
  if (!visible.ok) throw Error("Issue unavailable.");
  const result = await api
    .asUser()
    .requestJira(
      route`/rest/api/3/mypermissions?issueId=${id}&permissions=BROWSE_PROJECTS,EDIT_ISSUES`,
    );
  if (!result.ok) throw Error("Cannot check Jira permissions.");
  const { permissions: p } = await result.json();
  if (!p.BROWSE_PROJECTS?.havePermission) throw Error("Issue access required.");
  const key = "prism:" + id;
  if (payload.type === "read") return (await kvs.get(key)) || initial();
  if (!p.EDIT_ISSUES?.havePermission)
    throw Error("Edit issue permission required.");
  return locked(kvs, id, async () => {
    const saved = await kvs.get(key);
    if (payload.type === "tasks")
      return createReviews({
        id,
        current: saved,
        op: payload,
        kvs,
        route,
        request: (...args) => api.asUser().requestJira(...args),
      });
    const next = update(saved || initial(), payload, context.accountId);
    await kvs.set(key, next);
    return next;
  });
});
export const handler = resolver.getDefinitions();

// Read-only Rovo action. Resolve keys as the caller so only visible issues are returned.
export async function audit(payload) {
  const key = String(payload.issueKey || "")
    .trim()
    .toUpperCase();
  if (!/^[A-Z][A-Z0-9_]*-[0-9]+$/.test(key))
    return { error: "Provide a Jira issue key." };
  const response = await api
    .asUser()
    .requestJira(route`/rest/api/3/issue/${key}?fields=summary,issuelinks`);
  if (!response.ok) return { error: "Issue unavailable." };
  const issue = await response.json();
  const record = await kvs.get("prism:" + issue.id);
  if (!record) return { error: "No saved Prism revision for this issue." };
  const { summary } = require("./impact");
  const report = summary(record);
  return {
    issueKey: issue.key,
    related: (issue.fields?.issuelinks || []).slice(0, 15).map((link) => {
      const target = link.outwardIssue || link.inwardIssue;
      return {
        key: target?.key,
        relationship: link.outwardIssue
          ? link.type?.outward
          : link.type?.inward,
      };
    }),
    revision: revision(record),
    gate: decision(record),
    evidence: explain(record).map((g) => ({
      label: g.label,
      lines: g.lines.slice(0, 12),
      truncated: g.lines.length > 12,
    })),
    state: report.state,
    checks: report.checks,
    missing: report.missing,
    rails: report.rails?.map(({ ref, steady, peak, limit, temp }) => ({
      ref,
      steady,
      peak,
      limit,
      temp,
    })),
    changed: report.changes.map((c) => c.ref),
    reviews: report.tasks.map(({ title, task, refs, done, blocked }) => ({
      title,
      task,
      refs,
      done,
      blocked,
    })),
  };
}
