import {test} from 'node:test';
import assert from 'node:assert/strict';
import {POOL} from '../src/questions.js';
const groups = [
  {
    "category": "linux-cli",
    "ids": [
      "cli-0101",
      "cli-0102",
      "cli-0103",
      "cli-0104",
      "cli-0105",
      "cli-0106",
      "cli-0107",
      "cli-0108",
      "cli-0109",
      "cli-0110",
      "cli-0111",
      "cli-0112",
      "cli-0113",
      "cli-0114",
      "cli-0115"
    ]
  },
  {
    "category": "linux-admin",
    "ids": [
      "adm-0101",
      "adm-0102",
      "adm-0103",
      "adm-0104",
      "adm-0105",
      "adm-0106",
      "adm-0107",
      "adm-0108",
      "adm-0109",
      "adm-0110",
      "adm-0111",
      "adm-0112",
      "adm-0113",
      "adm-0114",
      "adm-0115"
    ]
  },
  {
    "category": "ansible-core",
    "ids": [
      "ans-0101",
      "ans-0102",
      "ans-0103",
      "ans-0104",
      "ans-0105",
      "ans-0106",
      "ans-0107",
      "ans-0108",
      "ans-0109",
      "ans-0110",
      "ans-0111",
      "ans-0112",
      "ans-0113",
      "ans-0114",
      "ans-0115"
    ]
  },
  {
    "category": "ansible-playbooks",
    "ids": [
      "pb-0101",
      "pb-0102",
      "pb-0103",
      "pb-0104",
      "pb-0105",
      "pb-0106",
      "pb-0107",
      "pb-0108",
      "pb-0109",
      "pb-0110",
      "pb-0111",
      "pb-0112",
      "pb-0113",
      "pb-0114",
      "pb-0115"
    ]
  },
  {
    "category": "networking-dns",
    "ids": [
      "networking-dns-0073",
      "networking-dns-0074",
      "networking-dns-0075",
      "networking-dns-0076",
      "networking-dns-0077",
      "networking-dns-0078",
      "networking-dns-0079",
      "networking-dns-0080",
      "networking-dns-0081",
      "networking-dns-0082"
    ]
  },
  {
    "category": "incident-response",
    "ids": [
      "incident-response-0073",
      "incident-response-0074",
      "incident-response-0075",
      "incident-response-0076",
      "incident-response-0077",
      "incident-response-0078",
      "incident-response-0079",
      "incident-response-0080",
      "incident-response-0081",
      "incident-response-0082"
    ]
  },
  {
    "category": "spot-the-bug",
    "ids": [
      "spot-the-bug-0073",
      "spot-the-bug-0074",
      "spot-the-bug-0075",
      "spot-the-bug-0076",
      "spot-the-bug-0077",
      "spot-the-bug-0078",
      "spot-the-bug-0079",
      "spot-the-bug-0080",
      "spot-the-bug-0081",
      "spot-the-bug-0082"
    ]
  },
  {
    "category": "ssh-troubleshooting",
    "ids": [
      "ssh-troubleshooting-0071",
      "ssh-troubleshooting-0072",
      "ssh-troubleshooting-0073",
      "ssh-troubleshooting-0074",
      "ssh-troubleshooting-0075",
      "ssh-troubleshooting-0076",
      "ssh-troubleshooting-0077",
      "ssh-troubleshooting-0078",
      "ssh-troubleshooting-0079",
      "ssh-troubleshooting-0080"
    ]
  },
  {
    "category": "log-collection",
    "ids": [
      "log-collection-0071",
      "log-collection-0072",
      "log-collection-0073",
      "log-collection-0074",
      "log-collection-0075",
      "log-collection-0076",
      "log-collection-0077",
      "log-collection-0078",
      "log-collection-0079",
      "log-collection-0080"
    ]
  },
  {
    "category": "boot-recovery",
    "ids": [
      "boot-recovery-0071",
      "boot-recovery-0072",
      "boot-recovery-0073",
      "boot-recovery-0074",
      "boot-recovery-0075",
      "boot-recovery-0076",
      "boot-recovery-0077",
      "boot-recovery-0078",
      "boot-recovery-0079",
      "boot-recovery-0080"
    ]
  },
  {
    "category": "network-troubleshooting",
    "ids": [
      "network-troubleshooting-0071",
      "network-troubleshooting-0072",
      "network-troubleshooting-0073",
      "network-troubleshooting-0074",
      "network-troubleshooting-0075",
      "network-troubleshooting-0076",
      "network-troubleshooting-0077",
      "network-troubleshooting-0078",
      "network-troubleshooting-0079",
      "network-troubleshooting-0080"
    ]
  }
];
test('Foundations Wave 8: all 130 practical questions are served at difficulty 1',()=>{
 for(const {category,ids} of groups) for(const id of ids){
  const q=POOL.byId[id]; assert.ok(q,id); assert.equal(q.category,category,id); assert.equal(q.difficulty,1,id); assert.ok(POOL.byCategory[category].includes(id),id);
 }
 assert.equal(groups.flatMap(g=>g.ids).length,130);
});
