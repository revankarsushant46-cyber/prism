function flow(rows, overrides = {}) {
  const source = rows.find((p) => p.ref === "U1");
  const branches = rows
    .filter((p) => p !== source)
    .sort((a, b) => (b.load ?? -1) - (a.load ?? -1))
    .map((p) => {
      const current = overrides[p.ref] ?? p.load;
      if (current !== null && (!Number.isSafeInteger(current) || current < 0))
        throw Error("Invalid simulated current");
      return { ...p, current };
    });
  const total = branches.some((p) => p.current === null)
    ? null
    : branches.reduce((sum, p) => sum + p.current, 0);
  if (total !== null && !Number.isSafeInteger(total))
    throw Error("Current out of range");
  for (const p of branches)
    p.share = total === null ? null : total ? (100 * p.current) / total : 0;
  return {
    source,
    branches,
    total,
    margin: total === null || !source.limit ? null : source.limit - total,
  };
}
module.exports = { flow };
