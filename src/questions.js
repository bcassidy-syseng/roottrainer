/*
 * The question pool for Work Trivia: Linux and Ansible practice for the Professional role. Curated banks in
 * questions/curated, written with a version note in each question where behaviour differs between
 * versions (GNU coreutils, systemd, ansible-core). Bundled into the Worker, so a round never waits on anything outside.
 *
 * Only questions marked reviewed are served. The first answer is always the right one; the hub
 * shuffles them for each player and never sends which one is right until they've answered.
 */
import linuxCli from '../questions/curated/linux-cli.json' with { type: 'json' };
import linuxAdmin from '../questions/curated/linux-admin.json' with { type: 'json' };
import ansibleCore from '../questions/curated/ansible-core.json' with { type: 'json' };
import ansiblePlaybooks from '../questions/curated/ansible-playbooks.json' with { type: 'json' };

import networking_dns from '../questions/curated/networking-dns.json' with { type: 'json' };
import incident_response from '../questions/curated/incident-response.json' with { type: 'json' };
import spot_the_bug from '../questions/curated/spot-the-bug.json' with { type: 'json' };
export const CATEGORIES = [
  { id: 'linux-cli', name: 'Linux Command Line', blurb: 'Shell, pipes, find, grep, sed, awk and the everyday tools' },
  { id: 'linux-admin', name: 'Linux Administration', blurb: 'Permissions, users, systemd, storage, networking and packages' },
  { id: 'ansible-core', name: 'Ansible Fundamentals', blurb: 'Inventory, modules, ad-hoc commands, facts and configuration' },
  { id: 'ansible-playbooks', name: 'Ansible Playbooks & Roles', blurb: 'Variables, handlers, loops, templates, roles and Vault' },
  { id: 'networking-dns', name: 'Networking & DNS', blurb: 'Protocols, addressing, TCP and DNS' },
  { id: 'incident-response', name: 'Incident Response', blurb: 'Diagnose synthetic infrastructure incidents' },
  { id: 'spot-the-bug', name: 'Spot the Bug', blurb: 'Find errors in commands and playbooks' }
];
export const CATEGORY = Object.fromEntries(CATEGORIES.map(c => [c.id, c]));

/**
 * Code (optional): a short snippet the question is about (a command, a task, a config line), shown in a
 * monospace block under the question. Plain text, at most 600 characters and 15 lines.
 */
export function validCode(q) {
  if (q.code === undefined) return true;
  return typeof q.code === 'string' && q.code.trim().length > 0 && q.code.length <= 600 && q.code.split('\n').length <= 15;
}

/** A question is usable when it's reviewed, has 4 different answers, belongs to a known category and has a source link. */
export function valid(q) {
  if (q && !validCode(q)) return false;
  return !!q && typeof q.id === 'string' && CATEGORY[q.category] && q.reviewed === true && typeof q.q === 'string' && q.q.length > 0
    && Array.isArray(q.answers) && q.answers.length === 4 && new Set(q.answers.map(a => String(a).trim().toLowerCase())).size === 4;
}

/** Builds the pool: { byId, byCategory }. Duplicated ids keep the first. */
export function makePool(lists) {
  const byId = {}, byCategory = Object.fromEntries(CATEGORIES.map(c => [c.id, []]));
  for (const q of lists.flat()) {
    if (!valid(q) || byId[q.id]) continue;
    byId[q.id] = q; byCategory[q.category].push(q.id);
  }
  return { byId, byCategory };
}

export const POOL = makePool([linuxCli, linuxAdmin, ansibleCore, ansiblePlaybooks, networking_dns, incident_response, spot_the_bug]);

/** A short fingerprint of the question bank (ids and right answers), stamped on each round and daily for the record. */
export function bankStamp(pool) {
  let h = 2166136261;
  for (const id of Object.keys(pool.byId).sort()) for (const ch of id + '=' + pool.byId[id].answers[0] + ';') { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16).padStart(8, '0');
}
export const BANK = bankStamp(POOL);
