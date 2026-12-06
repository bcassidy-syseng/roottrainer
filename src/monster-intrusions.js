import {encounterView,encounterPolicyKey,enabledEncounter} from './encounters.js';
import {monsterSettings} from './monster-catalog.js';
import {NEW_TAUNTS} from './monster-taunts.js';
// Original, authored technical banter. No player names, personal performance, or attendance references.
export const TAUNTS=Object.freeze({
  ...NEW_TAUNTS,
  "kernel-golem": {
    "intro": [
      "Another week. Another terminal at my gates.",
      "My uptime begins anew. Let the challenge commence.",
      "The kernel is loaded. I await your command.",
      "A fresh boot, a familiar enemy.",
      "Behold, challengers. My defenses are online.",
      "My stone armor survived the reboot.",
      "The next maintenance window belongs to me."
    ],
    "reference": [
      "Consult the manual. Even stone respects documentation.",
      "Looking up commands? Sensible. You'll need them.",
      "There is no man page for my magnificent armor.",
      "Perhaps grep can find a weakness in my defenses.",
      "A useful reference. An unfortunate enemy.",
      "Read the flags carefully; my core is not forgiving.",
      "The manual did not mention a golem, did it?"
    ],
    "playbooks": [
      "Planning my downfall? How ambitious.",
      "A runbook against a mountain of stone. Interesting.",
      "Document every step. I intend to make it difficult.",
      "I suppose even heroes need a rollback plan.",
      "A plan is good. My armor is better.",
      "Your playbook has my undivided attention.",
      "My defense requires no change ticket."
    ],
    "strong": [
      "My core is still humming magnificently.",
      "Stone does not yield to a gentle ping.",
      "My uptime is looking excellent.",
      "These walls are built to last.",
      "I am the final boss of your maintenance window.",
      "My armor has survived worse than a reboot.",
      "My health bar is rather comfortable."
    ],
    "weak": [
      "Who approved this change to my armor?",
      "I demand a rollback!",
      "My core is throwing unexpected warnings.",
      "That was a particularly effective patch.",
      "The stone is cracking. How inconvenient.",
      "Perhaps I should have scheduled downtime.",
      "My defenses are experiencing a kernel panic."
    ],
    "defeated": [
      "The kernel yields. Well played.",
      "I concede. No reboot will save this encounter.",
      "You have brought down a mountain of stone.",
      "Change successful. I must admit defeat.",
      "System halted. Your victory is recorded.",
      "I was outmaneuvered. Respect where it is due.",
      "The final log entry reads: defeated."
    ],
    "rematch": [
      "Miss me? I've applied a few patches.",
      "I have returned with reinforced armor.",
      "Same kernel. New configuration.",
      "You thought a week of silence would stop me?",
      "My latest build is rather formidable.",
      "Behold the next revision of my defenses.",
      "The rematch is now in my maintenance window."
    ],
    "general": [
      "I am not a removable package.",
      "No, sudo will not defeat me by itself.",
      "I have rock-solid dependencies.",
      "Try a different approach. I enjoy variety.",
      "My armor is not world-writable.",
      "Even my backup has a backup.",
      "I would laugh, but my stone jaw is rather heavy.",
      "My core has never heard of imposter syndrome.",
      "The shell is open. The gates remain closed."
    ]
  },
  "packet-wraith": {
    "intro": [
      "A new week, a new route through my domain.",
      "Your next packet has an interesting destination.",
      "I have claimed this network for the week.",
      "The fog has returned to the routing table.",
      "Welcome to my little corner of the subnet.",
      "Another session established. How delightful.",
      "The Wraith is listening on all interfaces."
    ],
    "reference": [
      "Looking for a route? I can make it scenic.",
      "Read the DNS notes. I do enjoy a good mystery.",
      "Traceroute won't tell you everything about me.",
      "Keep the diagnostic tools close.",
      "That reference might just resolve something.",
      "A little documentation clears the fog. How irritating.",
      "I see you brought a packet of commands."
    ],
    "playbooks": [
      "An orderly plan for a disorderly network. Charming.",
      "I hope your runbook has a troubleshooting branch.",
      "Planning ahead? I may have to reroute.",
      "An excellent time to check your assumptions.",
      "My routes refuse to follow your flowchart.",
      "Your playbook is going places. So am I.",
      "Don't forget to check both ends of the connection."
    ],
    "strong": [
      "My packets are taking the scenic route.",
      "The fog remains remarkably thick.",
      "You can ping me, but can you find me?",
      "I have plenty of bandwidth for this encounter.",
      "My routes are still delightfully elusive.",
      "My firewall is feeling quite theatrical.",
      "The network is mine, for the moment."
    ],
    "weak": [
      "Who cleared my routing table?",
      "I appear to be losing my connection.",
      "That was an unexpectedly direct route.",
      "The fog is thinning. How rude.",
      "My buffers are nearly empty.",
      "I would like to report severe packet loss.",
      "Connection interrupted! Wait, that was me."
    ],
    "defeated": [
      "Connection established. You win.",
      "All routes lead to your victory, apparently.",
      "The fog lifts. I concede.",
      "My last packet carries congratulations.",
      "The network is yours. Until next time.",
      "No more retransmissions. Well played.",
      "You found your way through. Impressive."
    ],
    "rematch": [
      "Back online. My routes have changed.",
      "Miss me? I changed a few routes.",
      "The fog is thicker this revision.",
      "I never promised to stay offline.",
      "A fresh session for an old rival.",
      "Your next hop looks suspiciously familiar.",
      "Reconnection successful. Let's try that again."
    ],
    "general": [
      "My address is not in your hosts file.",
      "I haunt the space between requests.",
      "No, I won't disclose my private routes.",
      "A timeout is merely dramatic suspense.",
      "I prefer a network with a little mystery.",
      "That echo request had character.",
      "My favorite protocol? Mischief.",
      "A connection can be quite a good adventure.",
      "I can be reached, but never quite caught."
    ]
  },
  "automation-hydra": {
    "intro": [
      "The first task of the week: face the Hydra.",
      "I have initialized every head.",
      "A new inventory. The same formidable automation.",
      "Prepare for a play in several acts.",
      "My routines have been scheduled.",
      "All hosts are ready. Begin!",
      "A fresh run awaits your cleverest strategies."
    ],
    "reference": [
      "Checking the module docs? Excellent procedure.",
      "Do consult the examples. Syntax can be treacherous.",
      "The documentation is not my enemy. You are.",
      "I admire a carefully researched task.",
      "The correct module makes all the difference.",
      "My heads have read the manual twice.",
      "Every variable deserves a little context."
    ],
    "playbooks": [
      "A playbook? Finally, a worthy format.",
      "I shall review your plan with all three heads.",
      "You have written a plan. I have written contingency plans.",
      "Make your tasks idempotent. I dislike unnecessary repetition.",
      "Your roles are assigned. Mine are all very important.",
      "I hope you included a handler for my dramatic exit.",
      "A well-ordered playbook is an alarming sight."
    ],
    "strong": [
      "My routines are running beautifully.",
      "All heads report healthy.",
      "Every task is proceeding according to my plan.",
      "My inventory is still full of surprises.",
      "No handlers have been notified. How peaceful.",
      "My defenses are delightfully idempotent.",
      "The automation remains operational."
    ],
    "weak": [
      "Task failed! Which head wrote that?",
      "Unexpected changed status!",
      "My final handler is being notified.",
      "I did not authorize this variable override.",
      "Somebody has dismantled my routine.",
      "This play is becoming alarmingly short.",
      "My heads are disagreeing about the rollback."
    ],
    "defeated": [
      "Play recap: challengers victorious.",
      "All tasks complete. You have defeated me.",
      "I concede, in a very orderly fashion.",
      "Your changes were effective. Nicely done.",
      "The Hydra has reached its final state.",
      "Three heads, one admission of defeat.",
      "No further changes required. Excellent work."
    ],
    "rematch": [
      "New variables. Old rivalries.",
      "I have refactored my defenses.",
      "The inventory has been updated.",
      "My revised playbook is ready.",
      "All heads have received the upgrade.",
      "A rerun was inevitable, you know.",
      "My routines have returned with improvements."
    ],
    "general": [
      "One head for each contingency.",
      "Even my contingency has a contingency.",
      "I object to unnecessary shell tasks.",
      "My favorite task name is 'remain undefeated'.",
      "A clear variable name is a beautiful thing.",
      "I have a role for every occasion.",
      "I never automate my dramatic speeches.",
      "Three heads make code review rather lively.",
      "No secrets in plain text, challengers."
    ]
  },
  "incident-devourer": {
    "intro": [
      "A new incident has entered the queue.",
      "Chaos has opened a fresh ticket.",
      "The week begins with a magnificent alert.",
      "I have reserved the entire incident room.",
      "Welcome, challengers, to my dramatic escalation.",
      "A new mystery awaits your investigation.",
      "The Devourer has declared an encounter."
    ],
    "reference": [
      "Gather evidence. I do love a thorough investigation.",
      "Consult your references; the plot thickens.",
      "Logs first, dramatic theories later.",
      "That diagnostic command may spoil my surprise.",
      "A little research can tame a great deal of chaos.",
      "Keep your notes close and your hypotheses flexible.",
      "The evidence may reveal more than I intended."
    ],
    "playbooks": [
      "An incident runbook against me? Excellent drama.",
      "A containment plan! How inconvenient.",
      "I hope your playbook includes a plot twist.",
      "Plan carefully. Chaos dislikes preparation.",
      "Your response procedure has my attention.",
      "An orderly checklist is my natural rival.",
      "A good recovery plan is quite a formidable weapon."
    ],
    "strong": [
      "The chaos remains magnificently contained by me.",
      "My alert queue is positively theatrical.",
      "This incident is still very much open.",
      "The mystery has barely begun.",
      "The dramatic tension is splendid.",
      "My status is unresolved, by design.",
      "The Devourer remains in excellent spirits."
    ],
    "weak": [
      "Who contained my chaos?",
      "My incident is approaching resolution!",
      "This was not in my escalation plan.",
      "My dramatic reveal has been spoiled by evidence.",
      "The alert storm is getting suspiciously quiet.",
      "I appear to require a recovery procedure.",
      "My final twist is looking rather small."
    ],
    "defeated": [
      "Incident resolved. Well done.",
      "Close the ticket. You have prevailed.",
      "The post-incident review will be rather flattering.",
      "Chaos contained. I yield the stage.",
      "Your investigation was effective. I concede.",
      "All clear. Enjoy the quiet.",
      "The Devourer is defeated. A fine conclusion."
    ],
    "rematch": [
      "The incident has reopened. Surprise!",
      "I have returned with a new plot twist.",
      "A fresh alert, a familiar adversary.",
      "The next incident has a new chapter.",
      "My chaos has been carefully reconfigured.",
      "I am back on the schedule.",
      "The Devourer returns for the sequel."
    ],
    "general": [
      "I specialize in inconvenient mysteries.",
      "Even chaos needs a sensible escalation path.",
      "My incident title is intentionally dramatic.",
      "Never trust a mystery without evidence.",
      "I prefer root cause to random guessing.",
      "My favorite sound is an imaginary alarm.",
      "Every good mystery has a timeline.",
      "A quiet dashboard makes me nervous.",
      "A lesson learned is a plot twist I respect."
    ]
  }
});
export const INTRUSION_COOLDOWN=45*60*1000, INTRUSION_LIMIT=3, RECENT_LIMIT=24;
export const intrusionKey=id=>'encounter-intrusion:'+id;
export const CONTEXTS=Object.freeze(['home','reference','playbooks','progress','achievements','topic']);
export function intrusionDay(now){
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(now)).map(x=>[x.type,x.value]));
 return p.year+'-'+p.month+'-'+p.day;
}
const defaults=()=>({enabled:true,day:'',count:0,lastAt:0,recent:[],lastWeek:'',farewellWeek:''});
const load=async(tx,acct)=>({...defaults(),...await tx.get(intrusionKey(acct.id))});
export async function intrusionPreference(tx,acct,enabled){
 const saved=await load(tx,acct);
 if(typeof enabled==='boolean'&&saved.enabled!==enabled){saved.enabled=enabled;await tx.put(intrusionKey(acct.id),saved);}
 return {enabled:saved.enabled};
}
export function selectTaunt(encounter,context,saved,rng=Math.random){
 const bank=TAUNTS[encounter.monster];if(!bank)return null;
 const ratio=encounter.hp/encounter.maxHp,defeated=encounter.status==='defeated'||encounter.hp===0;
 if(defeated&&saved.farewellWeek===encounter.week)return null;
 // Rematch lines are only eligible when the encounter engine actually marks a returning boss.
 const rematch=encounter.generation>0||encounter.rematch===true;
 const groups=defeated?['defeated']:ratio<=.5?['weak','general']:saved.lastWeek!==encounter.week?(rematch?['rematch','intro','general']:['intro','general']):context==='reference'||context==='playbooks'?[context,'general',...(ratio>.75?['strong']:[])]:ratio>.75?['strong','general']:['general','intro'];
 for(const group of groups){
  const all=bank[group].map((line,i)=>({id:encounter.monster+':'+group+':'+i,line}));
  const available=all.filter(x=>!saved.recent.includes(x.id));
  if(available.length)return available[Math.floor(Math.max(0,Math.min(.999999999,rng()))*available.length)];
 }
 // If every matching line was recently shown, skip rather than repeat or use the wrong emotional state.
 return null;
}
export async function claimIntrusion(tx,acct,context,now,rng=Math.random){
 if(!CONTEXTS.includes(context))return {intrusion:null};
 const policy=await tx.get(encounterPolicyKey(acct.team)),settings=monsterSettings(policy);
 if(!enabledEncounter(policy)||!settings.taunts)return {intrusion:null};
 const saved=await load(tx,acct),day=intrusionDay(now),count=saved.day===day?saved.count:0;
 if(saved.enabled!==true||count>=settings.dailyLimit||(saved.lastAt&&now-saved.lastAt<settings.cooldownMinutes*60000))return {intrusion:null};
 const encounter=await encounterView(tx,acct,now);
 if(!encounter.enabled)return {intrusion:null};
 const line=selectTaunt(encounter,context,saved,rng);
 if(!line)return {intrusion:null};
 const defeated=encounter.status==='defeated'||encounter.hp===0;
 await tx.put(intrusionKey(acct.id),{...saved,day,count:count+1,lastAt:now,lastWeek:encounter.week,farewellWeek:defeated?encounter.week:saved.farewellWeek,recent:[line.id,...saved.recent.filter(id=>id!==line.id)].slice(0,RECENT_LIMIT)});
 return {intrusion:{id:line.id,line:line.line,monster:encounter.monster,generation:encounter.generation||0,week:encounter.week,state:defeated?'defeated':encounter.hp/encounter.maxHp<=.25?'enraged':encounter.hp/encounter.maxHp<.75?'damaged':'idle'}};
}
