// First match the registered report IDs, then derive the budget correction.
// Inputs are in dollars in Sheets and in thousands of dollars in the web sample.
function reviewLinks(register, links) {
  const byId = new Map();
  for (const [id, department, actual, plan] of register) {
    if (!/^D[0-9]+$/.test(id) || byId.has(id) || typeof department !== 'string' ||
        !department.trim() || ![actual, plan].every(Number.isFinite)) {
      throw Error('Check the register for missing amounts, invalid or repeated department IDs.');
    }
    byId.set(id, {department, actual, plan});
  }
  if (!register.length || links.length !== register.length) throw Error('Expected exactly one report per department.');
  const seen = new Set();
  return links.map(([owner, budgetId]) => {
    if (!byId.has(owner) || !byId.has(budgetId) || seen.has(owner)) {
      throw Error('Each owner must appear once and both IDs must be in the register.');
    }
    seen.add(owner);
    const {department, actual, plan} = byId.get(owner);
    const before = byId.get(budgetId).plan;
    return {owner, department, actual, before, plan, budgetId,
      change:owner !== budgetId, oldVariance:actual-before, newVariance:actual-plan};
  });
}
if (typeof module !== 'undefined') module.exports = reviewLinks;
