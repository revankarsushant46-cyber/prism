import Resolver from "@forge/resolver";
import api, { route } from "@forge/api";
import { kvs } from "@forge/kvs";
import { initial, update } from "./state";
const { decision, explain } = require("./release");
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
  const { openIssue } = require("./access");
  const read = payload.type === "read";
  if (read) console.info("Prism board read started");
  const key = "prism:" + id;
  const access = await openIssue({
    id,
    read,
    route,
    kvs,
    request: (path) => api.asUser().requestJira(path),
  });
  if (read) {
    console.info("Prism board access and storage checks finished");
    if (access.parentKey) return access;
    return { ...(access.saved || initial()), canEdit: access.canEdit };
  }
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
    ...require("./brief").brief(record, report, payload),
    related: (issue.fields?.issuelinks || []).slice(0, 15).map((link) => {
      const target = link.outwardIssue || link.inwardIssue;
      return {
        key: target?.key,
        relationship: link.outwardIssue
          ? link.type?.outward
          : link.type?.inward,
      };
    }),
    ...require("./evidence").evidence(record, report),
    evidence: explain(record).map((g) => ({
      label: g.label,
      lines: g.lines.slice(0, 12),
      truncated: g.lines.length > 12,
    })),
    state: report.state,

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
