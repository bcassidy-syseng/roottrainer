import {test} from 'node:test';
import assert from 'node:assert/strict';
import {POOL} from '../src/questions.js';
const groups = [
  {
    "category": "linux-cli",
    "ids": [
      "cli-0091",
      "cli-0092",
      "cli-0093",
      "cli-0094",
      "cli-0095",
      "cli-0096",
      "cli-0097",
      "cli-0098",
      "cli-0099",
      "cli-0100"
    ]
  },
  {
    "category": "linux-admin",
    "ids": [
      "adm-0091",
      "adm-0092",
      "adm-0093",
      "adm-0094",
      "adm-0095",
      "adm-0096",
      "adm-0097",
      "adm-0098",
      "adm-0099",
      "adm-0100"
    ]
  },
  {
    "category": "ansible-core",
    "ids": [
      "ans-0091",
      "ans-0092",
      "ans-0093",
      "ans-0094",
      "ans-0095",
      "ans-0096",
      "ans-0097",
      "ans-0098",
      "ans-0099",
      "ans-0100"
    ]
  },
  {
    "category": "ansible-playbooks",
    "ids": [
      "pb-0091",
      "pb-0092",
      "pb-0093",
      "pb-0094",
      "pb-0095",
      "pb-0096",
      "pb-0097",
      "pb-0098",
      "pb-0099",
      "pb-0100"
    ]
  },
  {
    "category": "networking-dns",
    "ids": [
      "networking-dns-0063",
      "networking-dns-0064",
      "networking-dns-0065",
      "networking-dns-0066",
      "networking-dns-0067",
      "networking-dns-0068",
      "networking-dns-0069",
      "networking-dns-0070",
      "networking-dns-0071",
      "networking-dns-0072"
    ]
  },
  {
    "category": "incident-response",
    "ids": [
      "incident-response-0063",
      "incident-response-0064",
      "incident-response-0065",
      "incident-response-0066",
      "incident-response-0067",
      "incident-response-0068",
      "incident-response-0069",
      "incident-response-0070",
      "incident-response-0071",
      "incident-response-0072"
    ]
  },
  {
    "category": "spot-the-bug",
    "ids": [
      "spot-the-bug-0063",
      "spot-the-bug-0064",
      "spot-the-bug-0065",
      "spot-the-bug-0066",
      "spot-the-bug-0067",
      "spot-the-bug-0068",
      "spot-the-bug-0069",
      "spot-the-bug-0070",
      "spot-the-bug-0071",
      "spot-the-bug-0072"
    ]
  },
  {
    "category": "ssh-troubleshooting",
    "ids": [
      "ssh-troubleshooting-0061",
      "ssh-troubleshooting-0062",
      "ssh-troubleshooting-0063",
      "ssh-troubleshooting-0064",
      "ssh-troubleshooting-0065",
      "ssh-troubleshooting-0066",
      "ssh-troubleshooting-0067",
      "ssh-troubleshooting-0068",
      "ssh-troubleshooting-0069",
      "ssh-troubleshooting-0070"
    ]
  },
  {
    "category": "log-collection",
    "ids": [
      "log-collection-0061",
      "log-collection-0062",
      "log-collection-0063",
      "log-collection-0064",
      "log-collection-0065",
      "log-collection-0066",
      "log-collection-0067",
      "log-collection-0068",
      "log-collection-0069",
      "log-collection-0070"
    ]
  },
  {
    "category": "boot-recovery",
    "ids": [
      "boot-recovery-0061",
      "boot-recovery-0062",
      "boot-recovery-0063",
      "boot-recovery-0064",
      "boot-recovery-0065",
      "boot-recovery-0066",
      "boot-recovery-0067",
      "boot-recovery-0068",
      "boot-recovery-0069",
      "boot-recovery-0070"
    ]
  },
  {
    "category": "network-troubleshooting",
    "ids": [
      "network-troubleshooting-0061",
      "network-troubleshooting-0062",
      "network-troubleshooting-0063",
      "network-troubleshooting-0064",
      "network-troubleshooting-0065",
      "network-troubleshooting-0066",
      "network-troubleshooting-0067",
      "network-troubleshooting-0068",
      "network-troubleshooting-0069",
      "network-troubleshooting-0070"
    ]
  }
];
test('Foundations Wave 7: all 110 new vocabulary questions are served at difficulty 1',()=>{
 for(const {category,ids} of groups) for(const id of ids){
  const q=POOL.byId[id]; assert.ok(q,id); assert.equal(q.category,category,id); assert.equal(q.difficulty,1,id); assert.ok(POOL.byCategory[category].includes(id),id);
 }
 assert.equal(groups.flatMap(g=>g.ids).length,110);
});
