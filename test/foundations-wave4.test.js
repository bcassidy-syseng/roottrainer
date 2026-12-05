import {test} from 'node:test';
import assert from 'node:assert/strict';
import {POOL} from '../src/questions.js';
const groups = [
  {
    "category": "linux-cli",
    "ids": [
      "cli-0046",
      "cli-0047",
      "cli-0048",
      "cli-0049",
      "cli-0050",
      "cli-0051",
      "cli-0052",
      "cli-0053",
      "cli-0054",
      "cli-0055",
      "cli-0056",
      "cli-0057",
      "cli-0058",
      "cli-0059",
      "cli-0060",
      "cli-0061",
      "cli-0062",
      "cli-0063",
      "cli-0064",
      "cli-0065"
    ]
  },
  {
    "category": "linux-admin",
    "ids": [
      "adm-0046",
      "adm-0047",
      "adm-0048",
      "adm-0049",
      "adm-0050",
      "adm-0051",
      "adm-0052",
      "adm-0053",
      "adm-0054",
      "adm-0055",
      "adm-0056",
      "adm-0057",
      "adm-0058",
      "adm-0059",
      "adm-0060",
      "adm-0061",
      "adm-0062",
      "adm-0063",
      "adm-0064",
      "adm-0065"
    ]
  },
  {
    "category": "ansible-core",
    "ids": [
      "ans-0046",
      "ans-0047",
      "ans-0048",
      "ans-0049",
      "ans-0050",
      "ans-0051",
      "ans-0052",
      "ans-0053",
      "ans-0054",
      "ans-0055",
      "ans-0056",
      "ans-0057",
      "ans-0058",
      "ans-0059",
      "ans-0060",
      "ans-0061",
      "ans-0062",
      "ans-0063",
      "ans-0064",
      "ans-0065"
    ]
  },
  {
    "category": "ansible-playbooks",
    "ids": [
      "pb-0046",
      "pb-0047",
      "pb-0048",
      "pb-0049",
      "pb-0050",
      "pb-0051",
      "pb-0052",
      "pb-0053",
      "pb-0054",
      "pb-0055",
      "pb-0056",
      "pb-0057",
      "pb-0058",
      "pb-0059",
      "pb-0060",
      "pb-0061",
      "pb-0062",
      "pb-0063",
      "pb-0064",
      "pb-0065"
    ]
  },
  {
    "category": "networking-dns",
    "ids": [
      "networking-dns-0033",
      "networking-dns-0034",
      "networking-dns-0035",
      "networking-dns-0036",
      "networking-dns-0037",
      "networking-dns-0038",
      "networking-dns-0039",
      "networking-dns-0040",
      "networking-dns-0041",
      "networking-dns-0042"
    ]
  },
  {
    "category": "incident-response",
    "ids": [
      "incident-response-0033",
      "incident-response-0034",
      "incident-response-0035",
      "incident-response-0036",
      "incident-response-0037",
      "incident-response-0038",
      "incident-response-0039",
      "incident-response-0040",
      "incident-response-0041",
      "incident-response-0042"
    ]
  },
  {
    "category": "spot-the-bug",
    "ids": [
      "spot-the-bug-0033",
      "spot-the-bug-0034",
      "spot-the-bug-0035",
      "spot-the-bug-0036",
      "spot-the-bug-0037",
      "spot-the-bug-0038",
      "spot-the-bug-0039",
      "spot-the-bug-0040",
      "spot-the-bug-0041",
      "spot-the-bug-0042"
    ]
  },
  {
    "category": "ssh-troubleshooting",
    "ids": [
      "ssh-troubleshooting-0031",
      "ssh-troubleshooting-0032",
      "ssh-troubleshooting-0033",
      "ssh-troubleshooting-0034",
      "ssh-troubleshooting-0035",
      "ssh-troubleshooting-0036",
      "ssh-troubleshooting-0037",
      "ssh-troubleshooting-0038",
      "ssh-troubleshooting-0039",
      "ssh-troubleshooting-0040"
    ]
  },
  {
    "category": "log-collection",
    "ids": [
      "log-collection-0031",
      "log-collection-0032",
      "log-collection-0033",
      "log-collection-0034",
      "log-collection-0035",
      "log-collection-0036",
      "log-collection-0037",
      "log-collection-0038",
      "log-collection-0039",
      "log-collection-0040"
    ]
  },
  {
    "category": "boot-recovery",
    "ids": [
      "boot-recovery-0031",
      "boot-recovery-0032",
      "boot-recovery-0033",
      "boot-recovery-0034",
      "boot-recovery-0035",
      "boot-recovery-0036",
      "boot-recovery-0037",
      "boot-recovery-0038",
      "boot-recovery-0039",
      "boot-recovery-0040"
    ]
  },
  {
    "category": "network-troubleshooting",
    "ids": [
      "network-troubleshooting-0031",
      "network-troubleshooting-0032",
      "network-troubleshooting-0033",
      "network-troubleshooting-0034",
      "network-troubleshooting-0035",
      "network-troubleshooting-0036",
      "network-troubleshooting-0037",
      "network-troubleshooting-0038",
      "network-troubleshooting-0039",
      "network-troubleshooting-0040"
    ]
  }
];
test('Foundations expansion: every new ID remains served as difficulty 1',()=>{
  for(const {category,ids} of groups) for(const id of ids){
    const q=POOL.byId[id]; assert.ok(q,id); assert.equal(q.category,category,id); assert.equal(q.difficulty,1,id); assert.ok(POOL.byCategory[category].includes(id),id);
  }
  assert.equal(groups.flatMap(g=>g.ids).length,150);
});
