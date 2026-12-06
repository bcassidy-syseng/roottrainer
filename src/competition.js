// Team policy comes from the authenticated session, never request parameters.
export const FRIENDLY_MIN = 5;
// No activity-dependent aggregate, threshold signal or timestamp, even for large teams.
export const privateTeamProgress = () => ({ available: false, reason: 'private-progress' });
export function projectBoard(mode, board) {
  if (mode === 'competitive') return { ...board, competitionMode: mode };
  if (mode !== 'friendly') return { competitionMode: 'collaborative' };
  // Completed rows only, minimum cohort per period; recalculate ranks without excluded rows.
  const anonymous = (rows, daily) => {
    const eligible = (rows || []).filter(r => daily ? r.done === true : Number.isFinite(r.days) && r.days > 0)
      .filter(r => Number.isFinite(r.score)).sort((a,b) => b.score-a.score);
    if (eligible.length < FRIENDLY_MIN) return [];
    let last, rank;
    return eligible.map((r,i) => {
      if (i === 0 || r.score !== last) rank = i+1;
      last = r.score;
      return { rank, name: r.you ? 'You' : 'Anonymous', you: !!r.you, score: r.score,
        ...(daily ? { right: r.right, done: true } : { days: r.days }) };
    });
  };
  return { competitionMode: mode, today: board.today, yesterday: board.yesterday, weeklyStart: board.weeklyStart,
    weekly: anonymous(board.weekly, false), daily: anonymous(board.daily, true), dailyYesterday: anonymous(board.dailyYesterday, true) };
}
export function projectPersonal(mode, data) {
  if (mode === 'competitive' || !data || typeof data !== 'object') return data;
  const out = {...data};
  delete out.record;
  if (out.daily && typeof out.daily === 'object') {
    out.daily = {...out.daily};
    delete out.daily.rank; delete out.daily.of; delete out.daily.wins;
  }
  for (const key of ['done','result','feedback']) if (out[key] && typeof out[key] === 'object') out[key] = projectPersonal(mode,out[key]);
  for (const key of ['list','achievements']) if (Array.isArray(out[key])) out[key] = out[key].map(({by,...item})=>item);
  delete out.players;
  return out;
}
