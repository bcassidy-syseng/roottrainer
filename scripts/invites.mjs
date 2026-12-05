// Combines the main team secret with an optional second one, so teams can be added without
// re-entering the first (GitHub never shows a saved secret). Errors never include secret values.
function parse(name, raw) {
  const shape = name + ' must be a JSON object such as {"my-team":"<24+ random chars>"}. (Value not shown.)';
  let teams;
  try { teams = JSON.parse(raw); } catch { throw Error(shape); }
  if (!teams || Array.isArray(teams) || typeof teams !== 'object' || !Object.keys(teams).length) throw Error(shape);
  if (Object.entries(teams).some(([k, v]) => !/^[a-z0-9-]{1,40}$/.test(k) || typeof v !== 'string' || v.length < 24))
    throw Error(name + ': team names use a-z, 0-9 and hyphens; codes need at least 24 characters. (Value not shown.)');
  return teams;
}

export function combineInvites(main, extra) {
  const teams = parse('ROOTTRAINER_INVITES', main);
  if (extra && extra.trim()) {
    for (const [k, v] of Object.entries(parse('ROOTTRAINER_INVITES_EXTRA', extra))) {
      if (Object.hasOwn(teams, k)) throw Error('A team name appears in both invite secrets. (Value not shown.)');
      teams[k] = v;
    }
  }
  if (new Set(Object.values(teams)).size !== Object.keys(teams).length) throw Error('Every team needs a different invite code.');
  return JSON.stringify(teams);
}
