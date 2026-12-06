// Stable encounter IDs and original artwork. Never derive a path from a user-supplied URL.
export const MONSTER_CATALOG=Object.freeze({
  "kernel-golem": {
    "name": "The Kernel Golem",
    "theme": "Linux administration",
    "personality": "Stoic, impossibly stubborn",
    "description": "A walking mountain of ancient stone and emerald circuitry. Its living kernel powers layers of runic armor.",
    "lines": [
      "The system stands. Prove what you know.",
      "You have found the cracks in my defenses.",
      "My core… is destabilizing.",
      "The kernel yields. You worked as one.",
      "I endure. Another challenge awaits."
    ],
    "drops": [
      "kernel-heart",
      "kernel-crown"
    ]
  },
  "packet-wraith": {
    "name": "The Packet Wraith",
    "theme": "Networking and DNS",
    "personality": "Elusive, sarcastic",
    "description": "A storm-born specter with lightning wings and a body woven from electric-blue routes and spectral packets.",
    "lines": [
      "Your packets must pass through me.",
      "Your signals pierce the fog.",
      "My routes are collapsing.",
      "Connection established. You prevailed.",
      "The network awaits another attempt."
    ],
    "drops": [
      "wraith-compass",
      "wraith-lantern"
    ]
  },
  "automation-hydra": {
    "name": "The Automation Hydra",
    "theme": "Automation and Ansible",
    "personality": "Meticulous, pedantic",
    "description": "Three molten mechanical heads share an immense clockwork body, each executing a different contingency plan.",
    "lines": [
      "Every task is a trial. Begin.",
      "Your solutions dismantle my routines.",
      "My final task is failing.",
      "All tasks complete. The hydra is defeated.",
      "I remain online. Another week, another trial."
    ],
    "drops": [
      "hydra-grimoire",
      "hydra-staff"
    ]
  },
  "incident-devourer": {
    "name": "The Incident Devourer",
    "theme": "Incident response",
    "personality": "Theatrical, chaotic",
    "description": "A ravenous violet breach wrapped in chains and broken clocks, swallowing time until a crisis is resolved.",
    "lines": [
      "Chaos approaches. Bring your knowledge.",
      "Your evidence weakens the chaos.",
      "The incident is nearly contained.",
      "Incident resolved. Your team stands together.",
      "The chaos fades, but I shall return."
    ],
    "drops": [
      "devourer-hourglass",
      "devourer-seal"
    ]
  },
  "root-revenant": {
    "name": "The Root Revenant",
    "theme": "Permissions and security",
    "personality": "Regal, imperious",
    "description": "An undead sovereign draped in scarlet velvet, wielding an ancient golden key and the authority of a lost system.",
    "lines": [
      "Kneel before the keeper of root.",
      "You have challenged my privileges.",
      "My authority is slipping away.",
      "I relinquish the master key. Well earned.",
      "My permissions remain. Return when you are ready."
    ],
    "drops": [
      "kernel-heart",
      "kernel-crown"
    ]
  },
  "cache-mimic": {
    "name": "The Cache Mimic",
    "theme": "Caching and storage",
    "personality": "Greedy, mischievous",
    "description": "A gilded treasure chest with spider legs and a cavernous jaw, forever hoarding stale entries and shiny objects.",
    "lines": [
      "Come closer. I have exactly what you need.",
      "That entry should not have expired!",
      "My hoard is running low.",
      "Fine! Take a treasure. Leave the chest.",
      "I shall keep your reward cached for next time."
    ],
    "drops": [
      "wraith-compass",
      "wraith-lantern"
    ]
  },
  "bastion-behemoth": {
    "name": "The Bastion Behemoth",
    "theme": "Firewalls and infrastructure",
    "personality": "Militaristic, honorable",
    "description": "An armored siege tortoise carrying an entire citadel, its molten furnace glowing beneath layered stone walls.",
    "lines": [
      "No passage through these gates.",
      "You have breached the outer walls.",
      "The inner keep is under siege.",
      "The gates are open. Your resolve is proven.",
      "The fortress endures another week."
    ],
    "drops": [
      "kernel-heart",
      "kernel-crown"
    ]
  },
  "log-lich": {
    "name": "The Log Lich",
    "theme": "Logs and observability",
    "personality": "Scholarly, ominous",
    "description": "A spectral archivist surrounded by glowing records and scrolls, preserving every forgotten event in its forbidden tome.",
    "lines": [
      "Every event has been recorded. Begin.",
      "You have deciphered the first entries.",
      "The final record approaches.",
      "The evidence is conclusive. You prevailed.",
      "The archive is not yet complete."
    ],
    "drops": [
      "hydra-grimoire",
      "hydra-staff"
    ]
  },
  "deadlock-twins": {
    "name": "The Deadlock Twins",
    "theme": "Concurrency and troubleshooting",
    "personality": "Bickering, synchronized",
    "description": "Ice and flame knights bound by unbreakable chains, each waiting on a resource the other refuses to release.",
    "lines": [
      "Ice: After you. Flame: No, after YOU.",
      "One of our chains has broken!",
      "We cannot keep waiting like this.",
      "Fine. We agree: you win.",
      "We are still waiting. Naturally."
    ],
    "drops": [
      "wraith-compass",
      "wraith-lantern"
    ]
  },
  "null-sovereign": {
    "name": "The Null Sovereign",
    "theme": "Debugging and recovery",
    "personality": "Ancient, cryptic",
    "description": "A cosmic dragon crowned in silver thorns, holding an impossibly dark singularity at its chest.",
    "lines": [
      "From the void comes the final question.",
      "Your answers illuminate the void.",
      "The singularity is collapsing.",
      "Something has prevailed over nothing.",
      "The void persists. I shall return."
    ],
    "drops": [
      "hydra-grimoire",
      "hydra-staff"
    ]
  },
  "purrminator": {
    "name": "The Purrminator",
    "theme": "A well-earned break",
    "personality": "Adorable, completely unbothered",
    "description": "A little tabby with a bell, a very comfortable scarf, and absolutely no understanding of why it is a boss.",
    "lines": [
      "Mrrp. Is this keyboard warm?",
      "Prrr… excellent chin scratches.",
      "I am becoming dangerously sleepy.",
      "Purrrrr. You have earned a treat. I am taking a nap.",
      "I was napping. We can play again next week."
    ],
    "drops": [
      "devourer-hourglass",
      "devourer-seal"
    ],
    "cat": true
  }
});
export const MONSTERS=Object.freeze(Object.keys(MONSTER_CATALOG));
export const DEFAULT_DAMAGE=Object.freeze({foundation:10,applied:15,advanced:20,recall:15,daily:25,lesson:30});
const DEFAULTS=Object.freeze({roster:MONSTERS,nextMonster:'auto',hpMode:'adaptive',fixedHp:1000,rematches:true,taunts:true,cooldownMinutes:45,dailyLimit:3,personalCap:3000,damage:DEFAULT_DAMAGE});
const within=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
// Full replacement only. No coercion of booleans, numeric values, or unknown boss IDs.
export function validateMonsterSettings(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
 const {roster,nextMonster,hpMode,fixedHp,rematches,taunts,cooldownMinutes,dailyLimit,personalCap,damage}=raw;
 if(!Array.isArray(roster)||!roster.length||roster.length>MONSTERS.length||new Set(roster).size!==roster.length||!roster.every(id=>MONSTERS.includes(id)))return null;
 if(nextMonster!=='auto'&&!roster.includes(nextMonster))return null;
 if(!['adaptive','fixed'].includes(hpMode)||!within(fixedHp,300,25000)||typeof rematches!=='boolean'||typeof taunts!=='boolean')return null;
 if(!within(cooldownMinutes,45,1440)||!within(dailyLimit,0,3)||!within(personalCap,100,3000))return null;
 if(!damage||typeof damage!=='object'||Array.isArray(damage)||!Object.keys(DEFAULT_DAMAGE).every(k=>within(damage[k],0,100)))return null;
 return {roster:MONSTERS.filter(id=>roster.includes(id)),nextMonster,hpMode,fixedHp,rematches,taunts,cooldownMinutes,dailyLimit,personalCap,damage:Object.fromEntries(Object.keys(DEFAULT_DAMAGE).map(k=>[k,damage[k]]))};
}
export function monsterSettings(policy){
 return validateMonsterSettings(policy?.settings)||{...DEFAULTS,roster:[...MONSTERS],damage:{...DEFAULT_DAMAGE}};
}
