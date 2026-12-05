import {test} from 'node:test';
import assert from 'node:assert/strict';
import {POOL,validCode} from '../src/questions.js';
const groups = [
  {
    "category": "linux-cli",
    "ids": [
      "cli-0081",
      "cli-0082",
      "cli-0083",
      "cli-0084",
      "cli-0085",
      "cli-0086",
      "cli-0087",
      "cli-0088",
      "cli-0089",
      "cli-0090"
    ]
  },
  {
    "category": "linux-admin",
    "ids": [
      "adm-0081",
      "adm-0082",
      "adm-0083",
      "adm-0084",
      "adm-0085",
      "adm-0086",
      "adm-0087",
      "adm-0088",
      "adm-0089",
      "adm-0090"
    ]
  },
  {
    "category": "ansible-core",
    "ids": [
      "ans-0081",
      "ans-0082",
      "ans-0083",
      "ans-0084",
      "ans-0085",
      "ans-0086",
      "ans-0087",
      "ans-0088",
      "ans-0089",
      "ans-0090"
    ]
  },
  {
    "category": "ansible-playbooks",
    "ids": [
      "pb-0081",
      "pb-0082",
      "pb-0083",
      "pb-0084",
      "pb-0085",
      "pb-0086",
      "pb-0087",
      "pb-0088",
      "pb-0089",
      "pb-0090"
    ]
  },
  {
    "category": "networking-dns",
    "ids": [
      "networking-dns-0053",
      "networking-dns-0054",
      "networking-dns-0055",
      "networking-dns-0056",
      "networking-dns-0057",
      "networking-dns-0058",
      "networking-dns-0059",
      "networking-dns-0060",
      "networking-dns-0061",
      "networking-dns-0062"
    ]
  },
  {
    "category": "incident-response",
    "ids": [
      "incident-response-0053",
      "incident-response-0054",
      "incident-response-0055",
      "incident-response-0056",
      "incident-response-0057",
      "incident-response-0058",
      "incident-response-0059",
      "incident-response-0060",
      "incident-response-0061",
      "incident-response-0062"
    ]
  },
  {
    "category": "spot-the-bug",
    "ids": [
      "spot-the-bug-0053",
      "spot-the-bug-0054",
      "spot-the-bug-0055",
      "spot-the-bug-0056",
      "spot-the-bug-0057",
      "spot-the-bug-0058",
      "spot-the-bug-0059",
      "spot-the-bug-0060",
      "spot-the-bug-0061",
      "spot-the-bug-0062"
    ]
  },
  {
    "category": "ssh-troubleshooting",
    "ids": [
      "ssh-troubleshooting-0051",
      "ssh-troubleshooting-0052",
      "ssh-troubleshooting-0053",
      "ssh-troubleshooting-0054",
      "ssh-troubleshooting-0055",
      "ssh-troubleshooting-0056",
      "ssh-troubleshooting-0057",
      "ssh-troubleshooting-0058",
      "ssh-troubleshooting-0059",
      "ssh-troubleshooting-0060"
    ]
  },
  {
    "category": "log-collection",
    "ids": [
      "log-collection-0051",
      "log-collection-0052",
      "log-collection-0053",
      "log-collection-0054",
      "log-collection-0055",
      "log-collection-0056",
      "log-collection-0057",
      "log-collection-0058",
      "log-collection-0059",
      "log-collection-0060"
    ]
  },
  {
    "category": "boot-recovery",
    "ids": [
      "boot-recovery-0051",
      "boot-recovery-0052",
      "boot-recovery-0053",
      "boot-recovery-0054",
      "boot-recovery-0055",
      "boot-recovery-0056",
      "boot-recovery-0057",
      "boot-recovery-0058",
      "boot-recovery-0059",
      "boot-recovery-0060"
    ]
  },
  {
    "category": "network-troubleshooting",
    "ids": [
      "network-troubleshooting-0051",
      "network-troubleshooting-0052",
      "network-troubleshooting-0053",
      "network-troubleshooting-0054",
      "network-troubleshooting-0055",
      "network-troubleshooting-0056",
      "network-troubleshooting-0057",
      "network-troubleshooting-0058",
      "network-troubleshooting-0059",
      "network-troubleshooting-0060"
    ]
  }
];
test('Foundations Wave 6: all 110 new snippet questions are active at difficulty 1',()=>{
 for(const {category,ids} of groups) for(const id of ids){
  const q=POOL.byId[id]; assert.ok(q,id); assert.equal(q.category,category,id); assert.equal(q.difficulty,1,id); assert.ok(POOL.byCategory[category].includes(id),id); assert.ok(q.code&&validCode(q),id);
 }
 assert.equal(groups.flatMap(g=>g.ids).length,110);
});
