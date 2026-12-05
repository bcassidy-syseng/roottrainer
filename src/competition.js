// Team policy is read from the authenticated session, never request parameters.
// Stored results are retained; projection also applies to previously completed rounds.
export function projectBoard(mode, board) {
  if (mode === 'competitive') return { ...board, competitionMode: mode };
  if (mode !== 'friendly') return { competitionMode: 'collaborative' };
  const anonymous = rows => (rows || []).map(r => ({
    rank: r.rank, name: r.you ? 'You' : 'Anonymous', you: !!r.you,
    score: r.score, ...(typeof r.right === 'number' ? {right:r.right} : {}),
    ...(typeof r.n === 'number' ? {n:r.n} : {}),
    ...(typeof r.done === 'boolean' ? {done:r.done} : {}),
    ...(typeof r.days === 'number' ? {days:r.days} : {})
  }));
  return { competitionMode: mode, today: board.today, yesterday: board.yesterday, weeklyStart: board.weeklyStart,
    weekly:anonymous(board.weekly), daily:anonymous(board.daily), dailyYesterday:anonymous(board.dailyYesterday) };
}
export function projectPersonal(mode, data) {
  if (mode === 'competitive' || !data || typeof data !== 'object') return data;
  // Known personal response envelopes only; leave own scores, recap, duel results and earned progress intact.
  const out = {...data};
  delete out.record;
  if (out.daily && typeof out.daily === 'object') {
    out.daily = {...out.daily};
    if (mode !== 'friendly') { delete out.daily.rank; delete out.daily.of; }
    delete out.daily.wins;
  }
  for (const key of ['done','result','feedback']) if(out[key] && typeof out[key] === 'object') out[key]=projectPersonal(mode,out[key]);
  if (Array.isArray(out.list)) out.list=out.list.map(({by,...item})=>item);
  delete out.players;
  return out;
}
