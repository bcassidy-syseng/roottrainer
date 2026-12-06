/*
 * Duels (NEX-199, 1 Dec 2026): challenge a friend to the same 10 questions, played whenever suits you
 * both within 24 hours.
 *
 *   - The set is picked once, from questions neither player has seen lately, and kept with the duel
 *     (a snapshot, like the daily), so both get exactly the same questions. Each player's answers are
 *     shuffled on their own.
 *   - Normal feedback for each player. The other player's score stays hidden until you've finished.
 *   - Scored like any round (100 a right answer plus the speed bonus). Higher score wins; equal is a tie.
 *   - 24 hours from the challenge: if both have started by then, unfinished rounds count at their score so
 *     far and the duel is decided; if one never started, it expires with no result.
 *   - No self-duels; one open per pair, at most 10 sent in a rolling day, and a cooldown after declined/expired invitations.
 *   - Duels don't touch topic bests, records or Overall. They have their own won–lost on your stats, and
 *     the 18 Duel achievements.
 *   - The challenged player gets a Discord DM; so does whoever finished first, when the result is in.
 *
 * Storage: duel:<id> (the duel and both plays), duels:<player> (their duel ids, newest first).
 * Installed on Hub.prototype by hub.js.
 */
import { CATEGORY } from './questions.js';
import { noteDuel, award, shown } from './achievements.js';

export const DUEL_HOURS = 24, DUEL_MAX_SENT = 10, DUEL_MAX_PAIR = 1, DUEL_LIST = 40;
const HOUR = 3600e3;
export const DUEL_COOLDOWN=24*HOUR, DUEL_DAILY_SENT=10;
const unavailable=()=>({error:'This challenge is not available right now. Try another activity or come back later.'});
const transaction=(hub,fn)=>typeof hub.storage.transaction==='function'?hub.storage.transaction(fn):fn(hub.storage);
const prefKey=id=>'duel-pref:'+id;
const sentKey=id=>'duel-sent:'+id;
const pairKey=(a,b)=>'duel-pair:'+a+':'+b;
const lastKey=(a,b)=>'duel-last:'+a+':'+b;
const isId = id => /^\d{17,20}$/.test(String(id || ''));
const clean = name => String(name || 'Someone').replace(/[*_~`|>@]/g, '').slice(0, 40);
const catName = c => (c === 'mixed' ? 'Mixed' : (CATEGORY[c] || {}).name || c);
const link = id => ({ label: 'Open the duel', url: '/#/duel/' + id });

export const duelMethods = {
  async duelPreference(player,enabled){
    return transaction(this,async tx=>{
      if(enabled!==undefined){if(typeof enabled!=='boolean')return {error:'Invalid preference.'};await tx.put(prefKey(player),enabled);}
      return {enabled:(await tx.get(prefKey(player)))!==false};
    });
  },
  /** Challenge a friend: picks and keeps the questions, and DMs them. */
  async createDuel(player, name, to, category, rematchOf, recipient = null) {
    to = String(to || ''); category = String(category || 'mixed');
    if (!isId(to)) return { error: 'Pick a friend to challenge.' };
    if (to === player) return { error: 'You can’t duel yourself.' };
    const known = (await this.storage.get('players')) || [];
    // The Worker may supply a membership-verified recipient, never client-provided identity.
    const them = recipient?.id === to ? recipient : known.includes(to) && await this.storage.get('p:' + to);
    if (!them) return { error: 'They haven’t played RootTrainer yet: duels are for people who have.' };
    if (category !== 'mixed' && (!CATEGORY[category] || !this.allowedTopic(category))) return { error: 'This topic is not available for your team.' };
    // Fast rejection before selecting questions; authoritative checks repeat
    // inside the transaction that commits the invitation.
    if(await this.storage.get(prefKey(to))===false||await this.storage.get(prefKey(player))===false)return unavailable();
    let prev = null;
    if (rematchOf) {
      prev = await this.storage.get('duel:' + String(rematchOf));
      if (!prev || ![prev.from.id, prev.to.id].includes(player) || ![prev.from.id, prev.to.id].includes(to) || prev.status === 'open') prev = null;
    }
    const ids = await this.duelPick(player, to, category);
    if (ids.length < 10) return { error: 'That topic doesn’t have enough questions for a duel yet.', soon: true };
    const id = 'd' + [...crypto.getRandomValues(new Uint8Array(10))].map(b => b.toString(16).padStart(2, '0')).join('');
    const now = this.now();
    const duel = { id, v: 1, from: { id: player, name: String(name || '').slice(0, 40) }, to: { id: to, name: them.name || 'Friend' }, category, created: now, expires: now + DUEL_HOURS * HOUR,
      ids, order: { [player]: ids.map(() => this.shuffle([0, 1, 2, 3])), [to]: ids.map(() => this.shuffle([0, 1, 2, 3])) }, plays: {}, status: 'open', ...(prev ? { rematchOf: prev.id } : {}) };
    await this.hydrate(duel);
    const committed=await transaction(this,async tx=>{
      const now=this.now();
      if(await tx.get(prefKey(to))===false||await tx.get(prefKey(player))===false)return false;
      const mine=(await tx.get('duels:'+player))||[],theirs=(await tx.get('duels:'+to))||[];
      const recent=(await tx.get(sentKey(player))||[]).filter(t=>Number.isFinite(t)&&t>now-DUEL_COOLDOWN);
      if(recent.length>=DUEL_DAILY_SENT)return false;
      const cooldown=await tx.get(pairKey(player,to));
      if(Number.isFinite(cooldown)&&cooldown>now)return false;
      // Directional last-invitation pointers keep pair limits independent
      // of the bounded visible history, including old invitations.
      const last=await tx.get(lastKey(player,to)),reverse=await tx.get(lastKey(to,player));
      const candidates=new Set([...mine,...[last,reverse].filter(Boolean)]);
      let openSent=0,openPair=0;
      for(const priorId of candidates){
        const prior=await tx.get('duel:'+priorId);
        if(!prior)continue;
        const pair=[prior.from.id,prior.to.id].includes(player)&&[prior.from.id,prior.to.id].includes(to);
        if(prior.status==='open'&&prior.expires>now){
          if(prior.from.id===player)openSent++;
          if(pair)openPair++;
        }
        if(pair&&prior.from.id===player){
          if(prior.status==='open'&&prior.expires<=now&&!prior.plays[to]&&prior.expires+DUEL_COOLDOWN>now)return false;
          if(prior.status==='declined'&&(prior.ended||prior.expires)+DUEL_COOLDOWN>now)return false;
          if(prior.status==='expired'&&!prior.plays[to]&&prior.expires+DUEL_COOLDOWN>now)return false;
        }
      }
      if(openSent>=DUEL_MAX_SENT||openPair>=DUEL_MAX_PAIR)return false;
      await tx.put(lastKey(player,to),id);
      await tx.put('duel:'+id,duel);
      await tx.put('duels:'+player,[id,...mine].slice(0,101));
      await tx.put('duels:'+to,[id,...theirs].slice(0,101));
      await tx.put(sentKey(player),[...recent,now]);
      return true;
    });
    if(!committed)return unavailable();
    // Notifications are participant-only, never disclose preference or cooldown.
    await this.duelDm(to, `⚔️ ${clean(duel.from.name)} challenged you to a RootTrainer duel${prev ? ' (a rematch)' : ''}: ${catName(category)}, 10 questions. You have ${DUEL_HOURS} hours to play.`, link(id));
    return { duel: this.duelView(duel, player) };
  },

  /** Ten questions neither player has seen lately, if there are enough (then ones only one has seen, then any). */
  async duelPick(a, b, category) {
    const pulled = await this.pulled();
    const seenA = new Set((await this.storage.get('seen:' + a)) || []), seenB = new Set((await this.storage.get('seen:' + b)) || []);
    const all = (category === 'mixed' ? this.allowedIds() : this.allowedTopic(category) ? this.pool.byCategory[category] || [] : []).filter(id => !pulled.has(id));
    const tiers = [all.filter(id => !seenA.has(id) && !seenB.has(id)), all.filter(id => seenA.has(id) !== seenB.has(id)), all.filter(id => seenA.has(id) && seenB.has(id))];
    let chosen = tiers.flatMap(t => this.shuffle(t));
    if (category === 'mixed') chosen = this.spread(chosen, this.rng);
    return chosen.slice(0, 10);
  },

  /** A player's duels (expired ones settled on the way), newest first. */
  async myDuels(player) {
    const out = [];
    for (const id of ((await this.storage.get('duels:' + player)) || []).slice(0, DUEL_LIST)) {
      const d = await this.storage.get('duel:' + id);
      if (d) out.push(await this.settleIfDue(d));
    }
    return out;
  },

  /** The Duels page: my duels and who I could challenge. */
  async duels(player, directory = null) {
    const list = await this.myDuels(player);
    const friends = Array.isArray(directory) ? directory.map(({id,name}) => ({id,name})) : [];
    if (!Array.isArray(directory)) for (const id of (await this.storage.get('players')) || []) { if (id === player) continue; const p = await this.storage.get('p:' + id); if (p && p.name) friends.push({ id, name: p.name }); }
    friends.sort((x, y) => x.name.localeCompare(y.name));
    const p = (await this.storage.get('p:' + player)) || {};
    return { duels: list.map(d => this.duelView(d, player)), friends, record: p.duelRecord || { w: 0, l: 0, t: 0 }, hours: DUEL_HOURS, preference:await this.duelPreference(player) };
  },

  async duel(player, id) {
    const d = await this.storage.get('duel:' + String(id || ''));
    if (!d || ![d.from.id, d.to.id].includes(player)) return { error: 'That duel isn’t one of yours.', gone: true };
    return { duel: this.duelView(await this.settleIfDue(d), player) };
  },

  /** The challenged player can say no before playing. */
  async declineDuel(player,id){
    return transaction(this,async tx=>{
      const d=await tx.get('duel:'+String(id||''));
      if(!d||![d.from.id,d.to.id].includes(player))return {error:'That duel isn’t one of yours.',gone:true};
      if(d.to.id!==player)return {error:'Only the challenged player can decline.'};
      if(d.status==='declined')return {duel:this.duelView(d,player)};
      if(d.status!=='open'||d.plays[player]||this.now()>=d.expires)return {error:'This challenge is no longer available.'};
      d.status='declined';d.ended=this.now();
      await tx.put('duel:'+d.id,d);
      await tx.put(pairKey(d.from.id,player),d.ended+DUEL_COOLDOWN);
      return {duel:this.duelView(d,player)};
    });
  },

  /** What one player sees of a duel: never the other's score before they've finished themselves. */
  duelView(d, me) {
    const you = d.from.id === me ? 'from' : 'to', other = you === 'from' ? d.to : d.from;
    const mine = d.plays[me] || null, theirs = d.plays[other.id] || null;
    const reveal = (mine && mine.done && d.status !== 'declined') || d.status === 'done';
    const side = (p, show) => p ? { started: true, done: !!p.done, n: p.n, ...(show ? { score: p.score, right: p.right } : {}) } : { started: false, done: false, n: 0 };
    const r = d.result;
    return { id: d.id, status: d.status, category: d.category, categoryName: catName(d.category), created: d.created, expires: d.expires, you, rematchOf: d.rematchOf || null,
      opponent: { id: other.id, name: other.name }, mine: side(mine, true), theirs: side(theirs, reveal),
      ...(r ? { result: { outcome: r.draw ? 'tied' : r.winner === me ? 'won' : 'lost', you: r.scores[me], them: r.scores[other.id] } } : {}),
      canPlay: d.status === 'open' && !(mine && mine.done) && this.now() < d.expires && (!!mine || this.allowedSnapshot(d)),
      canDecline: you === 'to' && d.status === 'open' && !mine && this.now()<d.expires };
  },

  /** Starts (or carries on) my round of a duel. */
  async startDuel(player, name, duelId, replace) {
    const d = await this.storage.get('duel:' + String(duelId || ''));
    if (!d || ![d.from.id, d.to.id].includes(player)) return { error: 'That duel isn’t one of yours.', gone: true };
    await this.settleIfDue(d);
    if (d.status !== 'open') return { error: d.status === 'declined' ? 'That duel was declined.' : 'That duel has finished.', closed: true };
    const mine = d.plays[player];
    if (mine && mine.done) return { error: 'You’ve played this duel: the result comes when they finish.', played: true };
    if (mine) return { error: 'You’ve started this duel: carry on with it.', resume: true };
    // Recheck decline and expiry atomically with opening the round. A
    // concurrent decline must never be overwritten by stale play state.
    const opened=await transaction(this,async tx=>{
    const latest=await tx.get('duel:'+d.id);
    if(!latest||latest.status!=='open'||this.now()>=latest.expires)return {error:'That duel has finished.',closed:true};
    if(latest.plays[player])return {error:'You’ve started this duel: carry on with it.',resume:true};
    if(!this.allowedSnapshot(latest))return {error:'This challenge contains a topic that is no longer available.'};
    const old=await tx.get('open:'+player),previous=old&&await tx.get('round:'+old);
    if(previous&&previous.n>0&&replace!==previous.id)return {error:replace?'That round changed: have another look.':'You have a round in progress.',conflict:true,stale:!!replace,inProgress:{round:previous.id,category:previous.category,from:previous.from||null,practice:!!previous.practice,daily:previous.daily||null,n:previous.n,total:previous.ids.length,score:previous.score}};
    if(old){await tx.delete('round:'+old);await tx.delete('open:'+player);}
    const id = [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join('');
    const round = { id, player, name: String(name || '').slice(0, 40), category: 'duel', duel: d.id, ids: d.ids, qs: d.qs, order: d.order[player], ...(d.bank ? { bank: d.bank } : {}),
      n: 0, asked: this.now(), score: 0, right: 0, combo: 0, bestCombo: 0, answers: [] };
    latest.plays[player] = { round: id, n: 0, score: 0, right: 0, base: 0, correct: [], started: this.now(), done: false };
    await tx.put('duel:' + latest.id, latest);
    await tx.put('round:' + id, round);
    await tx.put('open:' + player, id);
    await tx.put('seen:' + player, [...latest.ids, ...((await tx.get('seen:' + player)) || [])].slice(0, 300));
    return { round: id, category: 'duel', total: latest.ids.length, question: this.ask(round), duel: this.duelView(latest, player) };
    });
    if(opened.round)await this.achRecord(player);
    return opened;
  },

  /** After each answer in a duel round: the duel keeps the running score; the last answer may settle it. */
  async duelProgress(round,correct,points){
    const d=await transaction(this,async tx=>{
      const latest=await tx.get('duel:'+round.duel);
      if(!latest||latest.status!=='open'||!latest.plays[round.player])return null;
      const p=latest.plays[round.player];
      if(p.n>=round.n)return latest;
      p.n=round.n;p.score=round.score;p.right=round.right;p.base+=correct?100:0;p.correct.push(!!correct);
      if(round.n>=round.ids.length){p.done=true;p.at=this.now();}
      await tx.put('duel:'+latest.id,latest);
      return latest;
    });
    if(!d)return null;
    const other=d.from.id===round.player?d.to.id:d.from.id;
    if(d.plays[round.player].done&&d.plays[other]?.done)await this.settle(d,round.player);
    return d;
  },

  /** A duel round can't be answered once its duel is over (24 hours passed, or settled): it's cleared. */
  async closedDuel(round) {
    if (!round.duel) return false;
    const d = await this.storage.get('duel:' + round.duel);
    if (d) await this.settleIfDue(d);
    if (d && d.status === 'open') return false;
    await this.storage.delete('round:' + round.id);
    if ((await this.storage.get('open:' + round.player)) === round.id) await this.storage.delete('open:' + round.player);
    return true;
  },

  /** 24 hours up: decided on scores so far if both started; otherwise it expires with no result. */
  async settleIfDue(d) {
    if (d.status !== 'open' || this.now() < d.expires) return d;
    const latest=await transaction(this,async tx=>{
      const current=await tx.get('duel:'+d.id);
      if(!current||current.status!=='open'||this.now()<current.expires)return current||d;
      if(!current.plays[current.from.id]||!current.plays[current.to.id]){
        current.status='expired';current.ended=this.now();await tx.put('duel:'+current.id,current);
      }
      return current;
    });
    Object.assign(d,latest);
    if(d.status==='open'&&this.now()>=d.expires&&d.plays[d.from.id]&&d.plays[d.to.id])await this.settle(d,null);
    return d;
  },

  /** The result: both records, achievements for both, and a DM to whoever was waiting. */
  async settle(d, lastToFinish) {
    const claimed=await transaction(this,async tx=>{
      const latest=await tx.get('duel:'+d.id);
      if(!latest||latest.status!=='open'||!latest.plays[latest.from.id]||!latest.plays[latest.to.id])return {latest,claimed:false};
      const a=latest.from.id,b=latest.to.id,pa=latest.plays[a],pb=latest.plays[b];
      if(!(pa.done&&pb.done)&&this.now()<latest.expires)return {latest,claimed:false};
      const draw=pa.score===pb.score,winner=draw?null:pa.score>pb.score?a:b;
      latest.status='done';latest.ended=this.now();
      latest.result={draw,winner,scores:{[a]:{score:pa.score,right:pa.right},[b]:{score:pb.score,right:pb.right}}};
      await tx.put('duel:'+latest.id,latest);
      return {latest,claimed:true};
    });
    if(claimed.latest)Object.assign(d,claimed.latest);
    if(!claimed.claimed)return d;
    const a=d.from.id,b=d.to.id,pa=d.plays[a],pb=d.plays[b],{draw,winner}=d.result;
    const prev = d.rematchOf ? await this.storage.get('duel:' + d.rematchOf) : null;
    const earned = {};
    for (const [me, mp, op, oppId] of [[a, pa, pb, b], [b, pb, pa, a]]) {
      const outcome = draw ? 'tied' : winner === me ? 'won' : 'lost';
      let behind = 0, cm = 0, co = 0;
      for (let i = 0; i < d.ids.length; i++) { cm += mp.correct[i] ? 1 : 0; co += op.correct[i] ? 1 : 0; if (i < mp.correct.length && i < op.correct.length) behind = Math.max(behind, co - cm); }
      const hardRight = mp.correct.filter((ok, i) => ok && (d.qs[i] || {}).difficulty === 3).length;
      const n = d.ids.length;
      const rec = await this.achRecord(me);
      noteDuel(rec, { opponent: oppId, outcome, received: me === b, category: d.category, n, myRight: mp.right, oppRight: op.right, myBase: mp.base, oppBase: op.base,
        hardRight, trailedBy: behind, bothAccurate: mp.right / n >= 0.8 && op.right / n >= 0.8,
        rematchAfterLoss: !!(prev && prev.result && !prev.result.draw && prev.result.winner === oppId) });
      const fresh = award(rec, this.liveDefs, this.now());
      await this.storage.put('ach:' + me, rec);
      earned[me] = fresh.map(x => shown(x, rec));
      // Duel awards stay in personal records; no team-wide announcement.
      const p = await this.storage.get('p:' + me);
      if (p) { p.duelRecord = p.duelRecord || { w: 0, l: 0, t: 0 }; p.duelRecord[outcome === 'won' ? 'w' : outcome === 'lost' ? 'l' : 't']++; await this.storage.put('p:' + me, p); }
    }
    d.earned = earned;
    await this.storage.put('duel:' + d.id, d);
    // The one who finished first has been waiting: tell them how it went.
    const waiting = lastToFinish ? (lastToFinish === a ? b : a) : null;
    for (const me of waiting ? [waiting] : [a, b]) {
      const other = me === a ? d.to.name : d.from.name, mine = d.result.scores[me].score, theirs = d.result.scores[me === a ? b : a].score;
      const head = draw ? `🤝 Your RootTrainer duel with ${clean(other)} is a tie` : winner === me ? `🏆 You won your RootTrainer duel with ${clean(other)}` : `⚔️ ${clean(other)} won your RootTrainer duel`;
      await this.duelDm(me, `${head}: ${mine.toLocaleString('en-US')} to ${theirs.toLocaleString('en-US')}.`, link(d.id));
    }
    return d;
  },

  /** A duel DM, at most 20 a day for each player. */
  async duelDm(to, text, button) {
    const key = 'duelDms:' + to + ':' + new Date(this.now()).toISOString().slice(0, 10), n = (await this.storage.get(key)) || 0;
    if (n >= 20) return;
    await this.storage.put(key, n + 1);
    try { await this.dm(to, text, button); } catch { /* the Duels page still has it */ }
  }
};
