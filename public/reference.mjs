/* Authored public reference material, never import scored question banks. */
export const REFERENCE_GROUPS = {
  "linux-cli": "Linux command line",
  "services": "Services & processes",
  "logs": "Logs & incident evidence",
  "storage": "Storage & filesystems",
  "networking": "Networking & DNS",
  "ssh": "SSH",
  "packages": "Packages & updates",
  "permissions": "Users & permissions",
  "boot": "Boot & recovery",
  "ansible": "Ansible"
};
export const REFERENCE_ENTRIES = [
  {
    "id": "find-files",
    "category": "linux-cli",
    "title": "Find files by name",
    "command": "find /var/log -type f -name '*.log'",
    "description": "Recursively find regular files matching a name pattern.",
    "note": "Quote the pattern so the shell does not expand it first. Access errors can omit paths.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man1/find.1.html",
    "kind": "inspect"
  },
  {
    "id": "grep-lines",
    "category": "linux-cli",
    "title": "Search text in files",
    "command": "grep -nE 'error|failed' app.log",
    "description": "Show matching lines with line numbers; -E enables extended regular expressions.",
    "note": "Example pattern is case-sensitive. Review output for sensitive values.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man1/grep.1.html",
    "kind": "inspect"
  },
  {
    "id": "tail-follow",
    "category": "linux-cli",
    "title": "Follow a rotating log",
    "command": "tail -F app.log",
    "description": "Follow a filename and retry opening it after rotation or temporary absence.",
    "note": "Stop with Ctrl+C. Requires a readable log file.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man1/tail.1.html",
    "kind": "inspect"
  },
  {
    "id": "sort-count",
    "category": "linux-cli",
    "title": "Count repeated lines",
    "command": "sort events.txt | uniq -c | sort -nr",
    "description": "Group identical lines and sort groups by descending frequency.",
    "note": "Grouping is by complete line, not semantic event type.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man1/uniq.1.html",
    "kind": "inspect"
  },
  {
    "id": "command-path",
    "category": "linux-cli",
    "title": "Find the selected executable",
    "command": "command -v python3",
    "description": "Show how a POSIX-compatible shell resolves a command.",
    "note": "Aliases, functions and PATH may differ between interactive and service environments.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man1/bash.1.html",
    "kind": "inspect"
  },
  {
    "id": "failed-services",
    "category": "services",
    "title": "Find failed units",
    "command": "systemctl --failed",
    "description": "List units systemd currently considers failed.",
    "note": "A failed unit is a symptom; inspect its status and journal.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man1/systemctl.1.html",
    "kind": "inspect"
  },
  {
    "id": "service-status",
    "category": "services",
    "title": "Inspect a service",
    "command": "systemctl status demo.service",
    "description": "Show current unit state, recent messages and process information.",
    "note": "Replace demo.service with the actual unit; status is not the full log.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man1/systemctl.1.html",
    "kind": "inspect"
  },
  {
    "id": "unit-definition",
    "category": "services",
    "title": "Inspect unit files and drop-ins",
    "command": "systemctl cat demo.service",
    "description": "Show backing unit files and drop-ins.",
    "note": "Files on disk may differ from the manager's loaded configuration.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man1/systemctl.1.html",
    "kind": "inspect"
  },
  {
    "id": "process-cpu",
    "category": "services",
    "title": "Find high-CPU processes",
    "command": "ps -eo pid,user,%cpu,%mem,args --sort=-%cpu",
    "description": "List processes ordered by reported CPU utilization.",
    "note": "CPU percentage is a lifetime average in ps; use top for interval-based observation. Arguments may contain secrets.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man1/ps.1.html",
    "kind": "inspect"
  },
  {
    "id": "memory",
    "category": "services",
    "title": "Check memory availability",
    "command": "free -h",
    "description": "Display memory and swap statistics in readable units.",
    "note": "On Linux, available memory is usually more informative than free alone.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man1/free.1.html",
    "kind": "inspect"
  },
  {
    "id": "service-restart",
    "category": "services",
    "title": "Restart a service",
    "command": "sudo systemctl restart demo.service",
    "description": "Stop and start the specified service.",
    "note": "Changes live state and can interrupt users. Verify the unit, dependencies, impact and authorization before proceeding.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man1/systemctl.1.html",
    "kind": "change"
  },
  {
    "id": "unit-journal",
    "category": "logs",
    "title": "Collect current-boot service logs",
    "command": "journalctl -b -u demo.service -n 100 --no-pager",
    "description": "Read up to the last 100 entries for the named unit this boot.",
    "note": "Replace the unit name. Privileges and retention affect visibility.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man1/journalctl.1.html",
    "kind": "inspect"
  },
  {
    "id": "previous-boot",
    "category": "logs",
    "title": "Read previous-boot kernel logs",
    "command": "journalctl -b -1 -k",
    "description": "Inspect kernel messages from the previous retained boot.",
    "note": "No results can mean that the previous boot was not retained.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man1/journalctl.1.html",
    "kind": "inspect"
  },
  {
    "id": "priority-errors",
    "category": "logs",
    "title": "Find errors or worse",
    "command": "journalctl -b -p err --no-pager",
    "description": "Filter current-boot journal entries to error priority or more severe.",
    "note": "An error priority is not proof of root cause; read nearby context.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man1/journalctl.1.html",
    "kind": "inspect"
  },
  {
    "id": "journal-window",
    "category": "logs",
    "title": "Bound an incident time window",
    "command": "journalctl --utc --since '2026-12-04 14:00:00 UTC' --until '2026-12-04 14:10:00 UTC' --no-pager",
    "description": "Collect entries within an explicit dated UTC window.",
    "note": "Replace both times and check the host's clock synchronization. Redact sensitive data before sharing.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man1/journalctl.1.html",
    "kind": "inspect"
  },
  {
    "id": "journal-boots",
    "category": "logs",
    "title": "List available boot records",
    "command": "journalctl --list-boots",
    "description": "List boot identifiers and retained time ranges.",
    "note": "Only boots represented in accessible journal files appear.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man1/journalctl.1.html",
    "kind": "inspect"
  },
  {
    "id": "clock-status",
    "category": "logs",
    "title": "Check clock and time zone",
    "command": "timedatectl status",
    "description": "Inspect local time, time zone and clock synchronization state.",
    "note": "A synchronized indicator does not prove zero offset between hosts.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man1/timedatectl.1.html",
    "kind": "inspect"
  },
  {
    "id": "filesystem-usage",
    "category": "storage",
    "title": "Check filesystem space",
    "command": "df -hT",
    "description": "Show usage and type of mounted filesystems.",
    "note": "Does not reveal every directory consuming space; check inodes separately.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man1/df.1.html",
    "kind": "inspect"
  },
  {
    "id": "inode-usage",
    "category": "storage",
    "title": "Check inode exhaustion",
    "command": "df -i",
    "description": "Display inode usage for mounted filesystems.",
    "note": "A filesystem may run out of inodes even with free data blocks.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man1/df.1.html",
    "kind": "inspect"
  },
  {
    "id": "block-devices",
    "category": "storage",
    "title": "Inspect block devices",
    "command": "lsblk -f",
    "description": "List block devices and available filesystem metadata.",
    "note": "May omit metadata without sufficient access. Device presence does not mean mounted.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man8/lsblk.8.html",
    "kind": "inspect"
  },
  {
    "id": "directory-usage",
    "category": "storage",
    "title": "Find large directories",
    "command": "du -x -h --max-depth=1 /var",
    "description": "Measure allocated usage below /var without crossing filesystems.",
    "note": "May cause disk I/O and omit inaccessible paths. Open deleted files are not counted.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man1/du.1.html",
    "kind": "inspect"
  },
  {
    "id": "active-mount",
    "category": "storage",
    "title": "Identify the filesystem behind a path",
    "command": "findmnt --target /srv/data",
    "description": "Find the mounted filesystem containing a path.",
    "note": "The path must exist. This can return root when an intended data mount is absent.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man8/findmnt.8.html",
    "kind": "inspect"
  },
  {
    "id": "interface-addresses",
    "category": "networking",
    "title": "Inspect IP addresses",
    "command": "ip -br address",
    "description": "Show compact interface state and assigned addresses.",
    "note": "An address alone does not prove connectivity.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man8/ip-address.8.html",
    "kind": "inspect"
  },
  {
    "id": "route-selection",
    "category": "networking",
    "title": "Check destination route",
    "command": "ip route get 192.0.2.20",
    "description": "Ask the kernel how it would route to a sample destination.",
    "note": "Replace the documentation address with an authorized target. This does not test packet delivery.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man8/ip-route.8.html",
    "kind": "inspect"
  },
  {
    "id": "listening-sockets",
    "category": "networking",
    "title": "Find listening ports",
    "command": "ss -lntup",
    "description": "Display listening TCP and UDP sockets with numeric addresses and process information if permitted.",
    "note": "Process attribution can require elevated permissions; a listener does not prove external reachability.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man8/ss.8.html",
    "kind": "inspect"
  },
  {
    "id": "dns-state",
    "category": "networking",
    "title": "Inspect active DNS configuration",
    "command": "resolvectl status",
    "description": "Show resolver configuration and per-link DNS settings.",
    "note": "Requires systemd-resolved. Some applications use a separate resolver path.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man1/resolvectl.1.html",
    "kind": "inspect"
  },
  {
    "id": "dns-query",
    "category": "networking",
    "title": "Test the systemd resolver",
    "command": "resolvectl query example.com",
    "description": "Resolve an example name via systemd-resolved.",
    "note": "Sends a lookup if needed; use only authorized targets. Does not test every application's resolver.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man1/resolvectl.1.html",
    "kind": "probe"
  },
  {
    "id": "netplan-intent",
    "category": "networking",
    "title": "Read merged Netplan configuration",
    "command": "netplan get",
    "description": "Inspect the merged intended network configuration.",
    "note": "May require privileges and reveal sensitive configuration. Compare with live interface state.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man8/netplan.8.html",
    "kind": "inspect"
  },
  {
    "id": "ssh-client-config",
    "category": "ssh",
    "title": "Inspect SSH client settings",
    "command": "ssh -G lab",
    "description": "Display effective client configuration for an alias without establishing an SSH connection.",
    "note": "Use trusted client configuration; Match exec directives may execute local commands.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man1/ssh.1.html",
    "kind": "inspect"
  },
  {
    "id": "ssh-verbose",
    "category": "ssh",
    "title": "Diagnose SSH connection stages",
    "command": "ssh -v ops@192.0.2.20",
    "description": "Show verbose connection and authentication progress.",
    "note": "Replace the documentation address and account. Makes a real login attempt; only use authorized targets and redact logs.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man1/ssh.1.html",
    "kind": "probe"
  },
  {
    "id": "ssh-agent",
    "category": "ssh",
    "title": "Inspect agent identities",
    "command": "ssh-add -l",
    "description": "List fingerprints of identities available to the current SSH agent.",
    "note": "Requires a reachable agent. Does not list every key file on disk.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man1/ssh-add.1.html",
    "kind": "inspect"
  },
  {
    "id": "ssh-validate",
    "category": "ssh",
    "title": "Validate server configuration",
    "command": "sudo sshd -t",
    "description": "Check SSH daemon configuration validity and host-key sanity.",
    "note": "Requires appropriate privileges and installed server. Does not reload the service or guarantee remote access.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man8/sshd.8.html",
    "kind": "inspect"
  },
  {
    "id": "package-version",
    "category": "packages",
    "title": "Inspect installed and candidate package versions",
    "command": "apt-cache policy openssh-server",
    "description": "Show installed/candidate version and repository priorities.",
    "note": "Uses available local package metadata, which may be stale.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man8/apt-cache.8.html",
    "kind": "inspect"
  },
  {
    "id": "package-status",
    "category": "packages",
    "title": "Inspect installed package metadata",
    "command": "dpkg -s openssh-server",
    "description": "Show the local package status and metadata.",
    "note": "Replace the package name; status is not proof the service is running.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man1/dpkg.1.html",
    "kind": "inspect"
  },
  {
    "id": "package-audit",
    "category": "packages",
    "title": "Find partially installed packages",
    "command": "dpkg --audit",
    "description": "Check for incomplete or inconsistent package installation state.",
    "note": "Inspect output before taking recovery actions; this does not repair packages.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man1/dpkg.1.html",
    "kind": "inspect"
  },
  {
    "id": "package-simulation",
    "category": "packages",
    "title": "Preview package upgrade actions",
    "command": "apt-get -s upgrade",
    "description": "Simulate an upgrade against available metadata.",
    "note": "Simulation is not a guarantee of successful installation. Non-root simulations may have incomplete access.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man8/apt-get.8.html",
    "kind": "inspect"
  },
  {
    "id": "package-refresh",
    "category": "packages",
    "title": "Refresh package indexes",
    "command": "sudo apt-get update",
    "description": "Fetch current package metadata from configured repositories.",
    "note": "Changes local package indexes and contacts configured repositories. Does not itself install upgrades.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man8/apt-get.8.html",
    "kind": "change"
  },
  {
    "id": "identity",
    "category": "permissions",
    "title": "Inspect user and group identity",
    "command": "id",
    "description": "Show current user ID, group ID and supplementary groups.",
    "note": "A different service or login session may have different group membership.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man1/id.1.html",
    "kind": "inspect"
  },
  {
    "id": "path-permissions",
    "category": "permissions",
    "title": "Inspect permissions along a path",
    "command": "namei -l /srv/data/report.txt",
    "description": "Show ownership and modes for path components.",
    "note": "Useful when a parent directory blocks traversal; ACLs or confinement may also matter.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man1/namei.1.html",
    "kind": "inspect"
  },
  {
    "id": "file-metadata",
    "category": "permissions",
    "title": "Inspect file ownership and modes",
    "command": "stat /srv/data/report.txt",
    "description": "Show file metadata, including ownership and permission bits.",
    "note": "The example path must be replaced with the actual file.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man1/stat.1.html",
    "kind": "inspect"
  },
  {
    "id": "boot-kernel",
    "category": "boot",
    "title": "Identify the running kernel",
    "command": "uname -r",
    "description": "Print the kernel release actually running.",
    "note": "Installed kernel packages may differ from the booted kernel.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man1/uname.1.html",
    "kind": "inspect"
  },
  {
    "id": "boot-timing",
    "category": "boot",
    "title": "Inspect startup timing",
    "command": "systemd-analyze time",
    "description": "Summarize recorded boot timing.",
    "note": "Timing availability depends on boot environment; this is not a complete performance diagnosis.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man1/systemd-analyze.1.html",
    "kind": "inspect"
  },
  {
    "id": "boot-chain",
    "category": "boot",
    "title": "Inspect critical startup dependencies",
    "command": "systemd-analyze critical-chain",
    "description": "Show a time-critical unit activation chain.",
    "note": "Parallel activation and socket activation limit what this view explains.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man1/systemd-analyze.1.html",
    "kind": "inspect"
  },
  {
    "id": "fstab-check",
    "category": "boot",
    "title": "Check filesystem table",
    "command": "findmnt --verify",
    "description": "Check mount table configuration for usability.",
    "note": "Does not mount filesystems; investigate any warnings before altering fstab.",
    "source": "https://manpages.ubuntu.com/manpages/noble/man8/findmnt.8.html",
    "kind": "inspect"
  },
  {
    "id": "ansible-version",
    "category": "ansible",
    "title": "Check installed Ansible version",
    "command": "ansible --version",
    "description": "Show installed version and configuration location.",
    "note": "Use documentation matching the installed ansible-core and collection versions.",
    "source": "https://docs.ansible.com/projects/ansible/latest/cli/ansible.html",
    "kind": "inspect"
  },
  {
    "id": "inventory-graph",
    "category": "ansible",
    "title": "Inspect inventory group structure",
    "command": "ansible-inventory -i inventory.yml --graph",
    "description": "Show inventory groups and hosts.",
    "note": "Dynamic inventory plugins may contact external systems; use trusted authorized inventory.",
    "source": "https://docs.ansible.com/projects/ansible/latest/cli/ansible-inventory.html",
    "kind": "probe"
  },
  {
    "id": "module-docs",
    "category": "ansible",
    "title": "Read module documentation",
    "command": "ansible-doc ansible.builtin.service",
    "description": "Inspect installed module documentation and options.",
    "note": "Installed collections determine what is available.",
    "source": "https://docs.ansible.com/projects/ansible/latest/cli/ansible-doc.html",
    "kind": "inspect"
  },
  {
    "id": "syntax-check",
    "category": "ansible",
    "title": "Validate playbook syntax",
    "command": "ansible-playbook -i inventory.yml site.yml --syntax-check",
    "description": "Check playbook syntax without executing its tasks.",
    "note": "Does not prove runtime variables, connectivity or safe behavior; trusted plugins may still run.",
    "source": "https://docs.ansible.com/projects/ansible/latest/cli/ansible-playbook.html",
    "kind": "probe"
  },
  {
    "id": "list-hosts",
    "category": "ansible",
    "title": "Preview targeted hosts",
    "command": "ansible-playbook -i inventory.yml site.yml --list-hosts",
    "description": "List hosts matched by plays before executing tasks.",
    "note": "Dynamic inventory can contact systems. Confirm inventory and any limits before a real run.",
    "source": "https://docs.ansible.com/projects/ansible/latest/cli/ansible-playbook.html",
    "kind": "probe"
  },
  {
    "id": "list-tasks",
    "category": "ansible",
    "title": "Preview playbook tasks",
    "command": "ansible-playbook -i inventory.yml site.yml --list-tasks",
    "description": "List statically discoverable tasks without executing them.",
    "note": "Dynamic includes may not be expanded; this is not a complete guarantee of execution scope.",
    "source": "https://docs.ansible.com/projects/ansible/latest/cli/ansible-playbook.html",
    "kind": "probe"
  },
  {
    "id": "check-mode",
    "category": "ansible",
    "title": "Simulate playbook changes",
    "command": "ansible-playbook -i inventory.yml site.yml --check --limit lab",
    "description": "Run supported tasks in check mode against a limited group.",
    "note": "Not a universal dry run: tasks can override check mode, plugins may run, and some modules cannot predict changes. Review playbook and authorization first.",
    "source": "https://docs.ansible.com/projects/ansible/latest/playbook_guide/playbooks_checkmode.html",
    "kind": "change"
  }
];
export function findReferences(query = '', category = 'all') {
  const tokens = String(query).trim().toLowerCase().split(/\s+/).filter(Boolean);
  return REFERENCE_ENTRIES.filter(entry => (category === 'all' || entry.category === category) && tokens.every(token => [entry.title,entry.command,entry.description,entry.note,REFERENCE_GROUPS[entry.category]].join(' ').toLowerCase().includes(token)));
}


// Local-only personalization. Accept known stable reference IDs and bounded integer counts.
const REFERENCE_IDS = new Set(REFERENCE_ENTRIES.map(entry => entry.id));
const MAX_COPIES = 1000000;
const usageKey = accountId => typeof accountId === 'string' && accountId.length > 0 && accountId.length <= 128
  ? 'roottrainer:reference-copies:v1:' + accountId : null;
function cleanUsage(value) {
  const counts = Object.create(null);
  if (!value || typeof value !== 'object' || Array.isArray(value)) return counts;
  for (const id of REFERENCE_IDS) {
    const n = Object.hasOwn(value,id) ? value[id] : 0;
    if (Number.isSafeInteger(n) && n > 0) counts[id] = Math.min(n,MAX_COPIES);
  }
  return counts;
}
export function loadReferenceUsage(storage, accountId) {
  const key = usageKey(accountId);
  if (!key) return cleanUsage(null);
  try {
    const raw = storage?.getItem(key);
    return cleanUsage(raw && raw.length <= 16384 ? JSON.parse(raw) : null);
  } catch { return cleanUsage(null); }
}
export function recordReferenceCopy(storage, accountId, id, current) {
  const counts = cleanUsage(current);
  if (!REFERENCE_IDS.has(id)) return counts;
  // Re-read on each successful copy so another tab's earlier updates are not discarded.
  const stored = loadReferenceUsage(storage, accountId);
  for (const key of Object.keys(stored)) counts[key] = Math.max(counts[key] || 0,stored[key]);
  counts[id] = Math.min(MAX_COPIES,(counts[id] || 0) + 1);
  const key = usageKey(accountId);
  try { if (key) storage?.setItem(key,JSON.stringify(counts)); } catch {} // keep in-view counts if unavailable
  return counts;
}
export function orderReferences(matches, usage, promote = true) {
  const counts = cleanUsage(usage);
  // Stable sort: authored order is the tie-breaker, including unused commands.
  const ranked = [...matches].sort((a,b)=>(counts[b.id] || 0)-(counts[a.id] || 0));
  const popular = promote ? ranked.filter(entry=>counts[entry.id]>0).slice(0,5) : [];
  const promoted = new Set(popular.map(entry=>entry.id));
  return {popular,remaining:ranked.filter(entry=>!promoted.has(entry.id))};
}
