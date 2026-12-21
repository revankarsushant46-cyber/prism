// Only a link crosses issue boundaries. All edits run on the parent itself.
async function openIssue({ id, read, request, route, kvs }) {
  const issue = await request(
    route`/rest/api/3/issue/${id}?fields=issuetype,parent`,
  );
  if (!issue.ok)
    throw Error(
      "Issue unavailable. Check Jira access, Browse Projects and issue security.",
    );
  const { fields } = await issue.json();
  const result = await request(
    route`/rest/api/3/mypermissions?issueId=${id}&permissions=BROWSE_PROJECTS,EDIT_ISSUES`,
  );
  if (!result.ok)
    throw Error(
      "Cannot check Jira permissions. Sign in again and authorize Prism.",
    );
  const { permissions: p } = await result.json();
  if (!p?.BROWSE_PROJECTS?.havePermission)
    throw Error("Browse Projects permission required.");
  const canEdit = !!p.EDIT_ISSUES?.havePermission;
  if (!read && !canEdit) throw Error("Edit Issues permission required.");
  async function get(key) {
    try {
      return await kvs.get("prism:" + key);
    } catch {
      throw Error("Prism storage unavailable. Retry loading the saved board.");
    }
  }
  const child = fields?.issuetype?.subtask;
  const saved = read || child ? await get(id) : undefined;
  if (child && !saved) {
    if (!read) throw Error("Open the parent issue to edit its review.");
    const parent = fields.parent?.id;
    if (!parent)
      throw Error(
        "No parent available. Ask the Jira project owner for access.",
      );
    const visible = await request(
      route`/rest/api/3/issue/${parent}?fields=summary`,
    );
    if (!visible.ok)
      throw Error(
        "Parent issue unavailable. Check access with the project owner.",
      );
    const target = await visible.json();
    if (String(target.id) !== String(parent) || !target.key)
      throw Error("Cannot verify the parent issue.");
    return { parentKey: target.key, hasBoard: !!(await get(parent)) };
  }
  return { saved, canEdit };
}
module.exports = { openIssue };
