import {test} from 'node:test';
import assert from 'node:assert/strict';
import {POOL} from '../src/questions.js';
const groups = [
  {
    "category": "linux-cli",
    "ids": [
      "cli-0066",
      "cli-0067",
      "cli-0068",
      "cli-0069",
      "cli-0070",
      "cli-0071",
      "cli-0072",
      "cli-0073",
      "cli-0074",
      "cli-0075",
      "cli-0076",
      "cli-0077",
      "cli-0078",
      "cli-0079",
      "cli-0080"
    ]
  },
  {
    "category": "linux-admin",
    "ids": [
      "adm-0066",
      "adm-0067",
      "adm-0068",
      "adm-0069",
      "adm-0070",
      "adm-0071",
      "adm-0072",
      "adm-0073",
      "adm-0074",
      "adm-0075",
      "adm-0076",
      "adm-0077",
      "adm-0078",
      "adm-0079",
      "adm-0080"
    ]
  },
  {
    "category": "ansible-core",
    "ids": [
      "ans-0066",
      "ans-0067",
      "ans-0068",
      "ans-0069",
      "ans-0070",
      "ans-0071",
      "ans-0072",
      "ans-0073",
      "ans-0074",
      "ans-0075",
      "ans-0076",
      "ans-0077",
      "ans-0078",
      "ans-0079",
      "ans-0080"
    ]
  },
  {
    "category": "ansible-playbooks",
    "ids": [
      "pb-0066",
      "pb-0067",
      "pb-0068",
      "pb-0069",
      "pb-0070",
      "pb-0071",
      "pb-0072",
      "pb-0073",
      "pb-0074",
      "pb-0075",
      "pb-0076",
      "pb-0077",
      "pb-0078",
      "pb-0079",
      "pb-0080"
    ]
  },
  {
    "category": "networking-dns",
    "ids": [
      "networking-dns-0043",
      "networking-dns-0044",
      "networking-dns-0045",
      "networking-dns-0046",
      "networking-dns-0047",
      "networking-dns-0048",
      "networking-dns-0049",
      "networking-dns-0050",
      "networking-dns-0051",
      "networking-dns-0052"
    ]
  },
  {
    "category": "incident-response",
    "ids": [
      "incident-response-0043",
      "incident-response-0044",
      "incident-response-0045",
      "incident-response-0046",
      "incident-response-0047",
      "incident-response-0048",
      "incident-response-0049",
      "incident-response-0050",
      "incident-response-0051",
      "incident-response-0052"
    ]
  },
  {
    "category": "spot-the-bug",
    "ids": [
      "spot-the-bug-0043",
      "spot-the-bug-0044",
      "spot-the-bug-0045",
      "spot-the-bug-0046",
      "spot-the-bug-0047",
      "spot-the-bug-0048",
      "spot-the-bug-0049",
      "spot-the-bug-0050",
      "spot-the-bug-0051",
      "spot-the-bug-0052"
    ]
  },
  {
    "category": "ssh-troubleshooting",
    "ids": [
      "ssh-troubleshooting-0041",
      "ssh-troubleshooting-0042",
      "ssh-troubleshooting-0043",
      "ssh-troubleshooting-0044",
      "ssh-troubleshooting-0045",
      "ssh-troubleshooting-0046",
      "ssh-troubleshooting-0047",
      "ssh-troubleshooting-0048",
      "ssh-troubleshooting-0049",
      "ssh-troubleshooting-0050"
    ]
  },
  {
    "category": "log-collection",
    "ids": [
      "log-collection-0041",
      "log-collection-0042",
      "log-collection-0043",
      "log-collection-0044",
      "log-collection-0045",
      "log-collection-0046",
      "log-collection-0047",
      "log-collection-0048",
      "log-collection-0049",
      "log-collection-0050"
    ]
  },
  {
    "category": "boot-recovery",
    "ids": [
      "boot-recovery-0041",
      "boot-recovery-0042",
      "boot-recovery-0043",
      "boot-recovery-0044",
      "boot-recovery-0045",
      "boot-recovery-0046",
      "boot-recovery-0047",
      "boot-recovery-0048",
      "boot-recovery-0049",
      "boot-recovery-0050"
    ]
  },
  {
    "category": "network-troubleshooting",
    "ids": [
      "network-troubleshooting-0041",
      "network-troubleshooting-0042",
      "network-troubleshooting-0043",
      "network-troubleshooting-0044",
      "network-troubleshooting-0045",
      "network-troubleshooting-0046",
      "network-troubleshooting-0047",
      "network-troubleshooting-0048",
      "network-troubleshooting-0049",
      "network-troubleshooting-0050"
    ]
  }
];
test('Foundations Wave 5: all 130 new IDs are served as difficulty 1',()=>{
 for(const {category,ids} of groups) for(const id of ids){
  const q=POOL.byId[id]; assert.ok(q,id); assert.equal(q.category,category,id); assert.equal(q.difficulty,1,id); assert.ok(POOL.byCategory[category].includes(id),id);
 }
 assert.equal(groups.flatMap(g=>g.ids).length,130);
});
