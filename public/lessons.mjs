/* Public, unscored teaching content only. Never import the ranked question banks here. */
export const LESSON_TOPICS = {
  "linux-cli": "Linux Command Line",
  "linux-admin": "Linux Administration",
  "ansible-core": "Ansible Fundamentals",
  "ssh-troubleshooting": "SSH Troubleshooting",
  "log-collection": "Log Collection & Analysis",
  "boot-recovery": "Boot & Recovery",
  "network-troubleshooting": "Network Troubleshooting"
};
export const LESSONS = [
  {
    "category": "ssh-troubleshooting",
    "id": "ssh-stages",
    "tier": "foundation",
    "title": "Locate the SSH failure",
    "objective": "Separate transport, server identity and user authentication before making changes.",
    "minutes": 4,
    "platform": "Ubuntu Server 24.04 LTS",
    "sections": [
      {
        "heading": "Think in stages",
        "body": "Resolve the host name, establish TCP, negotiate SSH and verify the host key, then authenticate the user. A later-stage error shows that earlier stages progressed, but not that every possible connection path works."
      },
      {
        "heading": "Collect both viewpoints",
        "body": "Use client verbosity to identify the stage. With authorized console access, compare the local listener and relevant server journal. A refusal suggests rejection; a timeout may indicate filtering or path failure. Neither alone establishes the root cause."
      },
      {
        "heading": "Worked example",
        "body": "The connection reached SSH authentication. Changing DNS or opening a firewall port would not address this observed failure.",
        "code": "$ ssh -v ops@192.0.2.10\n...\ndebug1: Authentications that can continue: publickey\nops@192.0.2.10: Permission denied (publickey)."
      }
    ],
    "check": {
      "prompt": "A teammate reports Permission denied (publickey). What evidence should you collect next?",
      "options": [
        {
          "text": "Change the configured default gateway.",
          "feedback": "That targets routing, but the SSH authentication stage was reached."
        },
        {
          "text": "Check the intended account, selected client identity and server authentication logs.",
          "feedback": "Correct. Investigate the authentication layer before changing network policy."
        },
        {
          "text": "Delete the client's trusted host-key list.",
          "feedback": "Host trust and user authentication are different checks. Deleting trusted keys can weaken your ability to detect impersonation."
        }
      ],
      "correct": 1
    },
    "takeaway": "Locate the failing stage, then collect evidence from that stage.",
    "sources": [
      "https://manpages.ubuntu.com/manpages/noble/man8/sshd.8.html",
      "https://manpages.ubuntu.com/manpages/noble/man5/ssh_config.5.html"
    ]
  },
  {
    "category": "ssh-troubleshooting",
    "id": "ssh-keys",
    "tier": "applied",
    "title": "Diagnose rejected keys",
    "objective": "Trace key selection, account identity and path permissions without weakening access controls.",
    "minutes": 4,
    "platform": "Ubuntu Server 24.04 LTS",
    "sections": [
      {
        "heading": "Know the two identities",
        "body": "The client verifies the server host key; the server verifies the user's public-key authentication. Never share a private key. An unexpected host-key change needs verification through a trusted channel before updating known_hosts."
      },
      {
        "heading": "Inspect the client and server",
        "body": "Use ssh -G to inspect client settings without connecting. With console access, inspect account existence and ownership of the authorized_keys path. StrictModes may reject unsafe ownership or permissions; repair only the affected path.",
        "code": "ssh -G lab\ngetent passwd ops\nnamei -l /home/ops/.ssh/authorized_keys"
      },
      {
        "heading": "Worked example",
        "body": "The SSH agent offers unrelated identities before the intended one. Narrow the client identity selection; do not raise server authentication limits globally.",
        "code": "ssh -o IdentitiesOnly=yes -i ~/.ssh/lab ops@192.0.2.10"
      }
    ],
    "check": {
      "prompt": "The correct key exists, but the server reports bad ownership or modes. Which next step best isolates the cause?",
      "options": [
        {
          "text": "Inspect each directory component and the key file with namei -l.",
          "feedback": "Correct. Check ownership and search permissions before a targeted repair."
        },
        {
          "text": "Make the entire home directory writable by all users.",
          "feedback": "That would weaken security and can make StrictModes reject the key."
        },
        {
          "text": "Increase MaxAuthTries for everyone.",
          "feedback": "That changes the attempt limit, not file ownership or modes."
        }
      ],
      "correct": 0
    },
    "takeaway": "Check identity and permission boundaries; never bypass them to make a login work.",
    "sources": [
      "https://manpages.ubuntu.com/manpages/noble/man5/ssh_config.5.html",
      "https://manpages.ubuntu.com/manpages/noble/man5/sshd_config.5.html"
    ]
  },
  {
    "category": "ssh-troubleshooting",
    "id": "ssh-socket",
    "tier": "advanced",
    "title": "Troubleshoot Ubuntu SSH socket activation",
    "objective": "Distinguish the configured policy from the actual port and activation state on Noble.",
    "minutes": 4,
    "platform": "Ubuntu Server 24.04 LTS",
    "sections": [
      {
        "heading": "Ubuntu-specific behavior",
        "body": "On the default socket-activated OpenSSH installation in Ubuntu 24.04, systemd can own the listener and launch ssh.service when a connection arrives. Noble's generator reads listening settings from SSH configuration. Customized or upgraded hosts may differ."
      },
      {
        "heading": "Read-only checks first",
        "body": "Compare the actual listener, socket state, unit configuration and effective server settings. sshd -t validates syntax and keys; sshd -T evaluates effective policy, with -C for relevant Match parameters.",
        "code": "sudo ss -ltnp\nsystemctl status ssh.socket ssh.service\nsystemctl cat ssh.socket\nsudo sshd -t"
      },
      {
        "heading": "Worked example",
        "body": "A port edit is syntactically valid but the live listener remains on the old port. Inspect generator output and drop-ins. A planned daemon reload and socket restart can interrupt access: retain console access, validate policy and test a second connection before closing the first."
      }
    ],
    "check": {
      "prompt": "ssh.service is inactive, but ssh.socket is listening on the intended port. What does that establish?",
      "options": [
        {
          "text": "The SSH package is missing.",
          "feedback": "A listening socket is evidence against that conclusion."
        },
        {
          "text": "The SSH configuration is definitely correct.",
          "feedback": "A listener does not prove authentication or effective policy is correct."
        },
        {
          "text": "Socket activation may be operating normally; verify an authorized connection.",
          "feedback": "Correct. Service inactivity alone does not establish an outage with socket activation."
        }
      ],
      "correct": 2
    },
    "takeaway": "Inspect effective configuration and live state separately.",
    "sources": [
      "https://documentation.ubuntu.com/release-notes/24.04/#openssh",
      "https://manpages.ubuntu.com/manpages/noble/man8/sshd.8.html",
      "https://manpages.ubuntu.com/manpages/noble/man1/systemctl.1.html"
    ]
  },
  {
    "category": "log-collection",
    "id": "logs-scope",
    "tier": "foundation",
    "title": "Find the right logs",
    "objective": "Use the journal to collect relevant service and kernel evidence.",
    "minutes": 4,
    "platform": "Ubuntu Server 24.04 LTS",
    "sections": [
      {
        "heading": "Choose the source",
        "body": "On a standard systemd Ubuntu host, the journal can hold service, kernel and other messages. Traditional files such as auth.log depend on logging configuration; don't assume every installation has them."
      },
      {
        "heading": "Filter by scope",
        "body": "Start with the unit and current boot. Use -n for recent entries, -f to follow new messages, and -k for kernel messages. Ctrl+C ends following without stopping a service.",
        "code": "sudo journalctl -b -u demo.service -n 50\nsudo journalctl -k -b"
      },
      {
        "heading": "Worked example",
        "body": "A service fails after a restart. Its current status gives a snapshot; the earlier journal can show what actually happened.",
        "code": "12:04 demo[1024]: configuration parse failed\n12:04 systemd[1]: demo.service: Failed\n12:07 systemd[1]: Started demo.service"
      }
    ],
    "check": {
      "prompt": "The service works now. Which evidence best explains the earlier failure?",
      "options": [
        {
          "text": "Only the current service PID.",
          "feedback": "A current PID cannot show the earlier error."
        },
        {
          "text": "The service journal covering the failure and recovery.",
          "feedback": "Correct. Preserve the original error and nearby events."
        },
        {
          "text": "Only the current uptime.",
          "feedback": "Uptime cannot identify the failed service's cause."
        }
      ],
      "correct": 1
    },
    "takeaway": "Collect the correct source and time window before attempting remediation.",
    "sources": [
      "https://manpages.ubuntu.com/manpages/noble/man1/journalctl.1.html"
    ]
  },
  {
    "category": "log-collection",
    "id": "logs-timeline",
    "tier": "applied",
    "title": "Build an incident timeline",
    "objective": "Correlate timestamps, boots and unit messages without confusing missing evidence with success.",
    "minutes": 4,
    "platform": "Ubuntu Server 24.04 LTS",
    "sections": [
      {
        "heading": "Use a common time reference",
        "body": "Record the affected host, boot, and time zone. Use UTC for cross-host correlation and full dates for historical windows. Wall-clock corrections can complicate ordering; monotonic timestamps help within one boot."
      },
      {
        "heading": "Keep the surrounding context",
        "body": "Filter a bounded window around the incident, not just error-priority messages. Startup warnings and successful retries can explain why an error appeared. Use --list-boots before selecting a prior boot.",
        "code": "journalctl --list-boots\njournalctl --utc -u demo.service --since '2026-11-30 14:00 UTC' --until '2026-11-30 14:10 UTC'"
      },
      {
        "heading": "Worked example",
        "body": "The sample shows a dependency failure followed by recovery. It supports an ordering hypothesis, but correlation alone does not prove causation.",
        "code": "14:04:58 dependency: connection refused\n14:05:01 demo: startup failed\n14:06:09 dependency: ready\n14:06:13 demo: started"
      }
    ],
    "check": {
      "prompt": "Two events have wall-clock timestamps that went backward after clock correction. What helps establish their order within the same boot?",
      "options": [
        {
          "text": "Only the service PID.",
          "feedback": "PIDs do not provide a reliable event timeline."
        },
        {
          "text": "The total journal size.",
          "feedback": "Storage size is unrelated to event ordering."
        },
        {
          "text": "Journal monotonic timestamps for that boot.",
          "feedback": "Correct. A monotonic clock helps order events within a boot, not across unrelated hosts."
        }
      ],
      "correct": 2
    },
    "takeaway": "Record time, boot identity and surrounding evidence; distinguish correlation from cause.",
    "sources": [
      "https://manpages.ubuntu.com/manpages/noble/man1/journalctl.1.html"
    ]
  },
  {
    "category": "log-collection",
    "id": "logs-preserve",
    "tier": "advanced",
    "title": "Collect and preserve useful evidence",
    "objective": "Handle retention gaps, structured exports and sensitive operational data safely.",
    "minutes": 4,
    "platform": "Ubuntu Server 24.04 LTS",
    "sections": [
      {
        "heading": "Retention is a constraint",
        "body": "Prior boot logs may be absent because journal storage was volatile, rotated or limited. Check available boots and disk usage. Do not clear logs to free space during an investigation without an approved preservation plan."
      },
      {
        "heading": "Gather a scoped export",
        "body": "Use structured output when a teammate needs to correlate fields such as unit and boot ID. The example prints selected entries rather than writing files. On a real system use authorized access and protect any saved output.",
        "code": "sudo journalctl --list-boots\nsudo journalctl --disk-usage\nsudo journalctl -b -u demo.service -o json"
      },
      {
        "heading": "Worked example",
        "body": "An export contains connection strings, usernames and tokens. Retain the original securely under policy; produce a sanitized copy with relevant time, boot and error fields. Avoid forwarding raw core dumps or full journals by default."
      }
    ],
    "check": {
      "prompt": "A prior boot is missing from --list-boots. What is the sound conclusion?",
      "options": [
        {
          "text": "Available logs do not cover it; investigate retention and other authorized evidence.",
          "feedback": "Correct. Absence of retained entries is not proof that the boot or incident never happened."
        },
        {
          "text": "The machine definitely never rebooted.",
          "feedback": "Missing evidence cannot establish that."
        },
        {
          "text": "Delete current journals to recreate the previous boot's entries.",
          "feedback": "Deletion cannot recover logs and risks destroying remaining evidence."
        }
      ],
      "correct": 0
    },
    "takeaway": "Preserve, scope and sanitize evidence without destroying the originals.",
    "sources": [
      "https://manpages.ubuntu.com/manpages/noble/man1/journalctl.1.html"
    ]
  },
  {
    "category": "boot-recovery",
    "id": "boot-stages",
    "tier": "foundation",
    "title": "Identify the boot stage",
    "objective": "Separate firmware, GRUB, kernel/initramfs and systemd userspace problems.",
    "minutes": 4,
    "platform": "Ubuntu Server 24.04 LTS",
    "sections": [
      {
        "heading": "Think in stages",
        "body": "On a typical Ubuntu Server installation using GRUB, firmware starts the bootloader, the bootloader loads the kernel and initramfs, and the kernel transitions to the normal root filesystem and userspace. Configurations such as UEFI, encryption and alternative bootloaders can change details."
      },
      {
        "heading": "Use the last visible milestone",
        "body": "A firmware error is different from a GRUB menu, an initramfs shell or a normal login prompt. Capture the exact message and the last successful stage. A running userspace allows systemd diagnostics; an initramfs shell may not."
      },
      {
        "heading": "Worked example",
        "body": "A console displays an initramfs prompt and a missing root UUID. That points toward root-device discovery or mounting, not a failed application.",
        "code": "ALERT! UUID=1111-2222 does not exist.\nDropping to a shell!\n(initramfs)"
      }
    ],
    "check": {
      "prompt": "A host reaches a normal login, but one service fails. What is the first useful investigation?",
      "options": [
        {
          "text": "Reinstall the bootloader.",
          "feedback": "The normal login shows that the major boot stages completed."
        },
        {
          "text": "Inspect the service status and journal.",
          "feedback": "Correct. Start at the failed userspace layer."
        },
        {
          "text": "Reformat the EFI partition.",
          "feedback": "That is destructive and unrelated to the observed service failure."
        }
      ],
      "correct": 1
    },
    "takeaway": "Identify the last successful stage before choosing a recovery path.",
    "sources": [
      "https://manpages.ubuntu.com/manpages/noble/man7/bootup.7.html",
      "https://manpages.ubuntu.com/manpages/noble/man1/systemctl.1.html"
    ]
  },
  {
    "category": "boot-recovery",
    "id": "boot-mounts",
    "tier": "applied",
    "title": "Diagnose missing boot mounts",
    "objective": "Compare intended fstab entries with actual filesystem identities and boot dependencies.",
    "minutes": 4,
    "platform": "Ubuntu Server 24.04 LTS",
    "sections": [
      {
        "heading": "Declarative versus actual state",
        "body": "fstab describes intended mounts. systemd generates mount units from it. A device can disappear or its filesystem UUID can change; never guess from a device name alone."
      },
      {
        "heading": "Inspect from an authorized console",
        "body": "Use lsblk -f to identify filesystems, findmnt for live mounts, and the journal for timeout evidence. In a minimal rescue shell, some tools may be unavailable; use a suitable recovery environment.",
        "code": "lsblk -f\ncat /etc/fstab\nfindmnt\njournalctl -b -p warning"
      },
      {
        "heading": "Worked example",
        "body": "An optional archive disk was detached, but fstab still expects it. Determine whether it is genuinely optional. nofail can remove the mount's requirement from normal boot targets; a service that needs the disk still needs an explicit dependency and must not write to the bare mountpoint."
      }
    ],
    "check": {
      "prompt": "A required data mount is missing during boot. What should you do before adding nofail?",
      "options": [
        {
          "text": "Confirm the device identity and dependent services; determine whether the mount is actually optional.",
          "feedback": "Correct. Booting without required storage may cause writes to the wrong filesystem."
        },
        {
          "text": "Add nofail to every mount including root.",
          "feedback": "That ignores required storage and can make recovery worse."
        },
        {
          "text": "Replace every UUID with /dev/sdb1.",
          "feedback": "Device names can change and may refer to a different disk."
        }
      ],
      "correct": 0
    },
    "takeaway": "Verify storage identity and dependencies before changing boot policy.",
    "sources": [
      "https://manpages.ubuntu.com/manpages/noble/man5/systemd.mount.5.html",
      "https://manpages.ubuntu.com/manpages/noble/man7/bootup.7.html"
    ]
  },
  {
    "category": "boot-recovery",
    "id": "boot-delays",
    "tier": "advanced",
    "title": "Investigate slow or failed startup",
    "objective": "Use systemd timing and dependency evidence to isolate a delay.",
    "minutes": 4,
    "platform": "Ubuntu Server 24.04 LTS",
    "sections": [
      {
        "heading": "Inspect the evidence",
        "body": "On a booted system, systemd-analyze time summarizes available boot phases. critical-chain identifies time-critical ordering paths, not necessarily the sole cause. Parallel startup and socket activation can distort simplistic interpretations.",
        "code": "systemd-analyze time\nsystemd-analyze critical-chain\nsystemctl --failed"
      },
      {
        "heading": "Trace a dependency",
        "body": "If network-online or a mount delays startup, inspect which interface or mount is required and which services need it. Use unit status, dependencies and current or previous boot logs. Don't disable wait-online just because it appears slow."
      },
      {
        "heading": "Worked example",
        "body": "A remote mount needs connectivity. The wait-online unit spends time waiting for a misconfigured required interface. Correctly identify the interface and dependency before changing readiness behavior; verify the dependent service after a controlled reboot."
      }
    ],
    "check": {
      "prompt": "The critical chain includes a slow wait-online unit. What does it prove?",
      "options": [
        {
          "text": "The unit is useless and can safely be disabled.",
          "feedback": "Its role depends on which services require a configured network."
        },
        {
          "text": "The firmware is defective.",
          "feedback": "Userspace ordering evidence does not establish a firmware defect."
        },
        {
          "text": "A network readiness dependency warrants investigation; inspect required links and dependent services.",
          "feedback": "Correct. Timing identifies a path to investigate, not a safe remediation by itself."
        }
      ],
      "correct": 2
    },
    "takeaway": "Treat startup timing as evidence, not permission to disable dependencies.",
    "sources": [
      "https://manpages.ubuntu.com/manpages/noble/man1/systemd-analyze.1.html",
      "https://manpages.ubuntu.com/manpages/noble/man1/systemctl.1.html"
    ]
  },
  {
    "category": "network-troubleshooting",
    "id": "net-layers",
    "tier": "foundation",
    "title": "Trace a failed connection",
    "objective": "Check link, address, route, resolution and application transport in a deliberate order.",
    "minutes": 4,
    "platform": "Ubuntu Server 24.04 LTS",
    "sections": [
      {
        "heading": "Start with the affected path",
        "body": "Confirm which interface is involved and whether it has carrier and a usable address. Check the route to the actual destination, then name resolution if a hostname is used, then the service port. On-link reachability differs from gateway reachability."
      },
      {
        "heading": "Use read-only tools",
        "body": "These commands inspect local state without changing configuration. Substitute the actual authorized target and interface; the addresses shown are documentation examples.",
        "code": "ip -br link\nip -br addr\nip route get 192.0.2.25\nresolvectl status\nss -ltn"
      },
      {
        "heading": "Worked example",
        "body": "A local service is reachable by IP but not by hostname. Investigate resolution, including whether the name resolves to an unexpected address or family. A valid route alone is not proof that the server responds."
      }
    ],
    "check": {
      "prompt": "The application works using its IP but its hostname fails to resolve. What comes next?",
      "options": [
        {
          "text": "Reinstall the operating system's networking packages.",
          "feedback": "That changes the system without isolating the failing layer."
        },
        {
          "text": "Inspect resolver settings and query the hostname.",
          "feedback": "Correct. Investigate name resolution before changing the network."
        },
        {
          "text": "Disable the host firewall globally.",
          "feedback": "That is a broad security change and does not establish a DNS cause."
        }
      ],
      "correct": 1
    },
    "takeaway": "Separate local link, addressing, route, DNS and transport evidence.",
    "sources": [
      "https://manpages.ubuntu.com/manpages/noble/man1/resolvconf.1.html",
      "https://manpages.ubuntu.com/manpages/noble/man1/systemctl.1.html"
    ]
  },
  {
    "category": "network-troubleshooting",
    "id": "net-dns",
    "tier": "applied",
    "title": "Troubleshoot Ubuntu DNS",
    "objective": "Understand systemd-resolved, per-link DNS and address-family differences.",
    "minutes": 4,
    "platform": "Ubuntu Server 24.04 LTS",
    "sections": [
      {
        "heading": "Understand the resolver",
        "body": "On an Ubuntu system using systemd-resolved's stub, /etc/resolv.conf may show 127.0.0.53. This is a local stub, not necessarily the upstream DNS server. resolvectl status displays per-link settings and domains."
      },
      {
        "heading": "Compare the query path",
        "body": "Use resolvectl query for the system resolver and getent ahosts to inspect application-style name service results. If dig is installed, a direct query to an authorized DNS server can help compare answers; it does not always reproduce the system resolver path.",
        "code": "resolvectl status\nresolvectl query app.example.test\ngetent ahosts app.example.test"
      },
      {
        "heading": "Worked example",
        "body": "A VPN has a route-only domain for a private namespace. A query for that suffix may use the VPN's resolver rather than the default link. Inspect link domains and DNS servers before editing resolv.conf."
      }
    ],
    "check": {
      "prompt": "resolv.conf shows 127.0.0.53. Where should you look for actual link-specific upstream DNS configuration?",
      "options": [
        {
          "text": "Only at the default gateway in ip route.",
          "feedback": "Routing does not show the resolver's upstream DNS choices."
        },
        {
          "text": "At the local SSH authorized_keys file.",
          "feedback": "That concerns login authorization, not DNS."
        },
        {
          "text": "Use resolvectl status on the system using resolved.",
          "feedback": "Correct. It displays active per-link DNS settings and domains."
        }
      ],
      "correct": 2
    },
    "takeaway": "Inspect the resolver's effective policy, not just the stub address.",
    "sources": [
      "https://manpages.ubuntu.com/manpages/noble/man1/resolvconf.1.html"
    ]
  },
  {
    "category": "network-troubleshooting",
    "id": "net-netplan",
    "tier": "advanced",
    "title": "Change network configuration safely",
    "objective": "Distinguish Netplan intent, renderer state and effective live networking.",
    "minutes": 4,
    "platform": "Ubuntu Server 24.04 LTS",
    "sections": [
      {
        "heading": "Know the configuration layers",
        "body": "Netplan YAML describes networking and generates configuration for a backend, often systemd-networkd on servers or NetworkManager on desktops. Inspect the merged intent and active renderer; cloud images may have generated configuration."
      },
      {
        "heading": "Plan a safe change",
        "body": "netplan generate validates and generates backend files without applying them to live interfaces. It is not a read-only command. netplan try applies a candidate with a confirmation deadline and intended rollback; limitations mean rollback must be checked. These are supervised lab or approved maintenance actions, never automatic app commands."
      },
      {
        "heading": "Worked example",
        "body": "Before changing a remote interface, obtain console access, back up approved configuration, document route/DNS state and identify the renderer. Test the candidate from the console, verify a fresh remote connection and relevant services, then confirm. If rollback is needed, verify both live state and on-disk configuration.",
        "code": "# Read-only inspection before a planned change:\nnetplan get\nip -br addr\nip route show\nresolvectl status"
      }
    ],
    "check": {
      "prompt": "You must change the only remote management interface. Which plan is safest?",
      "options": [
        {
          "text": "Arrange console access, validate the candidate, use a controlled try and verify connectivity or rollback.",
          "feedback": "Correct. A confirmation timeout is a safeguard, not a replacement for recovery access and verification."
        },
        {
          "text": "Apply immediately and close the only working SSH session.",
          "feedback": "This risks losing the only recovery path."
        },
        {
          "text": "Flush routes and disable the firewall before editing YAML.",
          "feedback": "This adds unrelated disruptive changes and makes diagnosis harder."
        }
      ],
      "correct": 0
    },
    "takeaway": "Use console access, controlled changes and explicit verification—not blind restarts.",
    "sources": [
      "https://netplan.readthedocs.io/en/0.106/netplan-generate/",
      "https://netplan.readthedocs.io/en/0.106/netplan-try/"
    ]
  },
  {
    "category": "ssh-troubleshooting",
    "id": "ssh-alias-resolution",
    "tier": "foundation",
    "title": "Understand SSH aliases",
    "objective": "Predict how client aliases select a destination and login identity.",
    "minutes": 5,
    "platform": "Ubuntu Server 24.04 LTS",
    "sections": [
      {
        "heading": "Understand the mechanism",
        "body": "A Host pattern groups settings. HostName selects the destination, User the remote account and Port the TCP port."
      },
      {
        "heading": "Gather evidence",
        "body": "Inspect the evaluated client configuration before attempting a connection. OpenSSH generally keeps the first obtained value for each parameter, so specific rules belong before broad defaults."
      },
      {
        "heading": "Worked example",
        "body": "The alias lab maps to a documentation-only IP and a nonstandard port. Inspect the effective values rather than guessing from the alias name.",
        "code": "Host lab\n  HostName 192.0.2.15\n  User deploy\n  Port 2222\n\n# Inspect, without connecting:\nssh -G lab"
      }
    ],
    "check": {
      "prompt": "A lab alias resolves to an unexpected account. Which evidence best distinguishes a client rule from a server-side login policy?",
      "options": [
        {
          "text": "The User value in the evaluated client configuration",
          "feedback": "Correct. This shows which account the client intends to request."
        },
        {
          "text": "The contents of the server's known_hosts file",
          "feedback": "That file concerns remote host identity, not client alias selection."
        },
        {
          "text": "The number of failed services on the destination",
          "feedback": "Service failures do not establish which account the client selected."
        }
      ],
      "correct": 0
    },
    "takeaway": "Inspect effective configuration, not just a single config file.",
    "sources": [
      "https://manpages.ubuntu.com/manpages/noble/man5/ssh_config.5.html",
      "https://manpages.ubuntu.com/manpages/noble/man1/ssh.1.html"
    ]
  },
  {
    "category": "ssh-troubleshooting",
    "id": "ssh-agent-selection",
    "tier": "applied",
    "title": "Identify the key your client offers",
    "objective": "Separate a loaded agent identity from the intended login identity.",
    "minutes": 5,
    "platform": "Ubuntu Server 24.04 LTS",
    "sections": [
      {
        "heading": "Understand the mechanism",
        "body": "An agent makes private-key operations available to clients without handing each client the raw private key. Several identities may be loaded."
      },
      {
        "heading": "Gather evidence",
        "body": "List agent fingerprints and compare the intended public key fingerprint. A specific identity and IdentitiesOnly can limit unintended offers; check effective configuration."
      },
      {
        "heading": "Worked example",
        "body": "The commands below display fingerprints and configuration. They do not remove keys or disclose a private key.",
        "code": "ssh-add -l\nssh-keygen -lf ~/.ssh/id_ed25519.pub\nssh -G lab"
      }
    ],
    "check": {
      "prompt": "Your expected public key fingerprint is absent from the agent. What is justified?",
      "options": [
        {
          "text": "Delete all public keys from the remote account.",
          "feedback": "This would disrupt authorized access without establishing what the client offered."
        },
        {
          "text": "Disable host key verification.",
          "feedback": "Server identity verification is a separate security check."
        },
        {
          "text": "Check whether the intended key is available by file or another configured identity mechanism.",
          "feedback": "Correct. Absence from the agent does not prove that the client cannot use the key."
        }
      ],
      "correct": 2
    },
    "takeaway": "Compare public fingerprints and intended identity without sharing private keys.",
    "sources": [
      "https://manpages.ubuntu.com/manpages/noble/man1/ssh-keygen.1.html",
      "https://manpages.ubuntu.com/manpages/noble/man5/ssh_config.5.html",
      "https://manpages.ubuntu.com/manpages/noble/man1/ssh-add.1.html"
    ]
  },
  {
    "category": "ssh-troubleshooting",
    "id": "ssh-policy-layers",
    "tier": "advanced",
    "title": "Distinguish login and forwarding policy",
    "objective": "Recognize that successful authentication does not authorize every SSH feature.",
    "minutes": 5,
    "platform": "Ubuntu Server 24.04 LTS",
    "sections": [
      {
        "heading": "Understand the mechanism",
        "body": "SSH authentication grants an authenticated connection. Server policy can separately limit shell access, commands and forwarding."
      },
      {
        "heading": "Gather evidence",
        "body": "With authorized console access, inspect effective server policy using a representative connection context. Match blocks can alter restrictions by user or address. Keep existing access and do not weaken policy just to test a guess."
      },
      {
        "heading": "Worked example",
        "body": "This illustrative server-side check displays effective settings for a synthetic user and client context. It does not start or reload sshd.",
        "code": "sudo sshd -T -C user=deploy,host=client.example,addr=192.0.2.20\n# Inspect relevant policy in the output."
      }
    ],
    "check": {
      "prompt": "A user can run a remote command but a requested TCP forward is rejected. Which approach is appropriate?",
      "options": [
        {
          "text": "Replace the server's host key.",
          "feedback": "Host identity does not govern permission to forward connections."
        },
        {
          "text": "Check forwarding restrictions for that user and connection.",
          "feedback": "Correct. Authentication success does not override forwarding policy."
        },
        {
          "text": "Rotate every authorized key immediately.",
          "feedback": "There is no evidence of key compromise or failed authentication."
        }
      ],
      "correct": 1
    },
    "takeaway": "Diagnose permissions at the feature that actually failed.",
    "sources": [
      "https://manpages.ubuntu.com/manpages/noble/man8/sshd.8.html",
      "https://manpages.ubuntu.com/manpages/noble/man5/sshd_config.5.html"
    ]
  },
  {
    "category": "log-collection",
    "id": "journal-query-scope",
    "tier": "foundation",
    "title": "Scope a log query",
    "objective": "Collect the relevant boot, unit and time range without flooding an incident report.",
    "minutes": 5,
    "platform": "Ubuntu Server 24.04 LTS",
    "sections": [
      {
        "heading": "Understand the mechanism",
        "body": "The journal stores records across services and, if retained, across boots. Unrestricted output can obscure the event of interest."
      },
      {
        "heading": "Gather evidence",
        "body": "Select the service and boot, then constrain the time window. Record the time zone. A filter that is too narrow can omit related evidence."
      },
      {
        "heading": "Worked example",
        "body": "This example selects a synthetic service over a dated UTC time window and avoids a pager.",
        "code": "journalctl -b -u demo.service --utc \\\n  --since '2026-12-04 14:00:00 UTC' \\\n  --until '2026-12-04 14:10:00 UTC' --no-pager"
      }
    ],
    "check": {
      "prompt": "A teammate provides a precise failure time but no service name. What is a useful initial query scope?",
      "options": [
        {
          "text": "The relevant boot and a bounded time window, without assuming a unit.",
          "feedback": "Correct. Narrow by known facts first and identify the source from the records."
        },
        {
          "text": "The most recent line from an arbitrary service.",
          "feedback": "That may exclude the failure and assumes a service without evidence."
        },
        {
          "text": "Every log from every machine since installation.",
          "feedback": "That is unnecessarily broad and may expose unrelated data."
        }
      ],
      "correct": 0
    },
    "takeaway": "Filter using known facts, then refine as evidence improves.",
    "sources": [
      "https://manpages.ubuntu.com/manpages/noble/man1/journalctl.1.html"
    ]
  },
  {
    "category": "log-collection",
    "id": "journal-structured-fields",
    "tier": "applied",
    "title": "Read journal metadata",
    "objective": "Use metadata to distinguish message text from the process and boot that produced it.",
    "minutes": 5,
    "platform": "Ubuntu Server 24.04 LTS",
    "sections": [
      {
        "heading": "Understand the mechanism",
        "body": "A journal entry has fields beyond MESSAGE. Trusted fields such as _PID and _BOOT_ID can help correlate events."
      },
      {
        "heading": "Gather evidence",
        "body": "Use verbose output for inspection and JSON output for authorized machine processing. Scope process IDs by boot and time because they are reused."
      },
      {
        "heading": "Worked example",
        "body": "The example shows metadata for a synthetic PID during the current boot. The same PID could have belonged to multiple processes over time.",
        "code": "journalctl -b _PID=1234 -o verbose --no-pager"
      }
    ],
    "check": {
      "prompt": "Two entries contain identical message text. Which information helps determine whether they came from the same process lifetime?",
      "options": [
        {
          "text": "The message text by itself.",
          "feedback": "Different services can emit identical text."
        },
        {
          "text": "The number of characters in the message.",
          "feedback": "Length says nothing about process identity."
        },
        {
          "text": "Boot identifier, process metadata and timestamps together.",
          "feedback": "Correct. Multiple fields establish context better than matching message text alone."
        }
      ],
      "correct": 2
    },
    "takeaway": "Treat log text as one field, not the complete evidence.",
    "sources": [
      "https://manpages.ubuntu.com/manpages/noble/man1/journalctl.1.html"
    ]
  },
  {
    "category": "log-collection",
    "id": "journal-evidence-gaps",
    "tier": "advanced",
    "title": "Evaluate missing or inconsistent evidence",
    "objective": "Avoid interpreting an empty result as proof that an event did not occur.",
    "minutes": 5,
    "platform": "Ubuntu Server 24.04 LTS",
    "sections": [
      {
        "heading": "Understand the mechanism",
        "body": "Logging can be volatile, access restricted or records rotated. Clock offsets can also complicate comparisons across hosts."
      },
      {
        "heading": "Gather evidence",
        "body": "Check available boots, access level, selected fields and time window. Internal journal verification can help investigate corruption but does not prove a complete record of all events."
      },
      {
        "heading": "Worked example",
        "body": "These read-only commands inspect retained boots, disk usage and journal consistency. Run with appropriate authorization and note any inaccessible files.",
        "code": "journalctl --list-boots\njournalctl --disk-usage\njournalctl --verify"
      }
    ],
    "check": {
      "prompt": "A previous-boot incident has no retained journal records. What should the handoff say?",
      "options": [
        {
          "text": "The journal must have been deliberately tampered with.",
          "feedback": "Retention or access limits are ordinary alternative explanations."
        },
        {
          "text": "The available journal cannot establish what happened during that boot.",
          "feedback": "Correct. State the evidence gap and seek authorized alternative records."
        },
        {
          "text": "The system definitely had no errors during that boot.",
          "feedback": "Absence of retained records cannot prove that."
        }
      ],
      "correct": 1
    },
    "takeaway": "Report uncertainty explicitly rather than inventing a cause.",
    "sources": [
      "https://manpages.ubuntu.com/manpages/noble/man1/journalctl.1.html"
    ]
  },
  {
    "category": "boot-recovery",
    "id": "boot-mount-observation",
    "tier": "foundation",
    "title": "Distinguish intended and active mounts",
    "objective": "Recognize the difference between a configured mount and a mounted filesystem.",
    "minutes": 5,
    "platform": "Ubuntu Server 24.04 LTS",
    "sections": [
      {
        "heading": "Understand the mechanism",
        "body": "fstab describes intended mounts. A plain directory can exist even when the filesystem intended for it is absent."
      },
      {
        "heading": "Gather evidence",
        "body": "Inspect the exact mountpoint and the filesystem containing a path. The commands answer different questions; check both when a service writes to a data directory."
      },
      {
        "heading": "Worked example",
        "body": "If no exact mount is reported but the target query reports root, the directory is currently on the root filesystem.",
        "code": "findmnt --mountpoint /srv/data\nfindmnt --target /srv/data"
      }
    ],
    "check": {
      "prompt": "A configured data volume is absent, but its mount directory exists. What does that directory prove?",
      "options": [
        {
          "text": "Only that the directory exists, not that the intended volume is mounted.",
          "feedback": "Correct. Inspect the live mount table to establish the active filesystem."
        },
        {
          "text": "The data volume is mounted correctly.",
          "feedback": "A directory alone is not evidence of a live mount."
        },
        {
          "text": "The data volume is permanently corrupted.",
          "feedback": "An absent mount has many possible causes."
        }
      ],
      "correct": 0
    },
    "takeaway": "Observe the mounted filesystem before changing or writing data.",
    "sources": [
      "https://manpages.ubuntu.com/manpages/noble/man8/findmnt.8.html",
      "https://manpages.ubuntu.com/manpages/noble/man5/fstab.5.html"
    ]
  },
  {
    "category": "boot-recovery",
    "id": "boot-unit-config",
    "tier": "applied",
    "title": "Compare loaded unit state and files",
    "objective": "Understand why a service definition on disk may differ from the manager's current view.",
    "minutes": 5,
    "platform": "Ubuntu Server 24.04 LTS",
    "sections": [
      {
        "heading": "Understand the mechanism",
        "body": "systemd maintains loaded unit definitions and runtime state. Unit files and drop-ins on disk can change independently."
      },
      {
        "heading": "Gather evidence",
        "body": "Inspect unit text and loaded properties before deciding whether manager reload, service reload or an approved restart is needed. Do not conflate these operations."
      },
      {
        "heading": "Worked example",
        "body": "The example reads source files and the manager's current properties for a synthetic unit.",
        "code": "systemctl cat demo.service\nsystemctl show demo.service -p FragmentPath -p DropInPaths -p NeedDaemonReload"
      }
    ],
    "check": {
      "prompt": "A drop-in was edited, but the manager reports that a daemon reload is needed. What does this tell you?",
      "options": [
        {
          "text": "The service necessarily has a failed process.",
          "feedback": "Configuration staleness and process failure are distinct."
        },
        {
          "text": "Every service on the host must immediately be restarted.",
          "feedback": "A manager reload is not a blanket restart."
        },
        {
          "text": "The manager may still use its previously loaded unit configuration.",
          "feedback": "Correct. Plan a manager reload and any separate service action under normal change control."
        }
      ],
      "correct": 2
    },
    "takeaway": "Distinguish on-disk configuration, loaded configuration and running processes.",
    "sources": [
      "https://manpages.ubuntu.com/manpages/noble/man1/systemctl.1.html"
    ]
  },
  {
    "category": "boot-recovery",
    "id": "boot-mount-safe-recovery",
    "tier": "advanced",
    "title": "Investigate an unexpected root-volume write",
    "objective": "Preserve data when an application writes below an absent mount.",
    "minutes": 5,
    "platform": "Ubuntu Server 24.04 LTS",
    "sections": [
      {
        "heading": "Understand the mechanism",
        "body": "A service can write into an ordinary directory while the expected data volume is missing. A later mount hides those underlying files rather than deleting them."
      },
      {
        "heading": "Gather evidence",
        "body": "Establish the filesystem, intended mount configuration, application writes and backup requirements. Coordinate any stop or mount operation with the owner."
      },
      {
        "heading": "Worked example",
        "body": "These commands gather the active filesystem, intended fstab entry and unit status without mounting over files.",
        "code": "findmnt --target /srv/data\nfindmnt --fstab --mountpoint /srv/data\nsystemctl status srv-data.mount"
      }
    ],
    "check": {
      "prompt": "An application created important files in a mount directory while the data disk was absent. What must happen before restoring the mount?",
      "options": [
        {
          "text": "Force every filesystem in fstab to mount immediately.",
          "feedback": "This can change unrelated mount state before the data has been assessed."
        },
        {
          "text": "Plan how to preserve and reconcile those files and coordinate application writes.",
          "feedback": "Correct. Mounting over them may hide evidence and create two divergent data locations."
        },
        {
          "text": "Delete all files in the directory to make the mount clean.",
          "feedback": "That risks irreversible loss of application data."
        }
      ],
      "correct": 1
    },
    "takeaway": "Recovery is a data-preservation task, not merely a successful mount command.",
    "sources": [
      "https://manpages.ubuntu.com/manpages/noble/man8/findmnt.8.html",
      "https://manpages.ubuntu.com/manpages/noble/man5/fstab.5.html",
      "https://manpages.ubuntu.com/manpages/noble/man8/mount.8.html"
    ]
  },
  {
    "category": "network-troubleshooting",
    "id": "net-config-vs-runtime",
    "tier": "foundation",
    "title": "Compare configured and active networking",
    "objective": "Recognize when network intent differs from runtime state.",
    "minutes": 5,
    "platform": "Ubuntu Server 24.04 LTS",
    "sections": [
      {
        "heading": "Understand the mechanism",
        "body": "Netplan describes intended network configuration. Its renderer applies that intent; running kernel and resolver state are separate evidence."
      },
      {
        "heading": "Gather evidence",
        "body": "Read merged configuration, then compare link addresses and current resolver settings. Do not assume an on-disk change was successfully applied."
      },
      {
        "heading": "Worked example",
        "body": "These commands inspect configured YAML, active addresses and active DNS state. Use authorized access and redact internal details before sharing.",
        "code": "netplan get\nip -br address\nresolvectl status"
      }
    ],
    "check": {
      "prompt": "A static address is in the merged YAML but not shown on the interface. What should you conclude?",
      "options": [
        {
          "text": "The intended address is not currently observed on that interface; investigate backend state.",
          "feedback": "Correct. The discrepancy narrows the problem without claiming its cause."
        },
        {
          "text": "The configured address must already be active.",
          "feedback": "Configuration alone does not establish runtime behavior."
        },
        {
          "text": "The DNS cache must be corrupt.",
          "feedback": "The evidence concerns interface configuration, not a name lookup."
        }
      ],
      "correct": 0
    },
    "takeaway": "Compare desired state with actual state before applying changes.",
    "sources": [
      "https://manpages.ubuntu.com/manpages/noble/man8/netplan.8.html",
      "https://manpages.ubuntu.com/manpages/noble/man1/resolvectl.1.html"
    ]
  },
  {
    "category": "network-troubleshooting",
    "id": "net-split-dns",
    "tier": "applied",
    "title": "Trace split DNS selection",
    "objective": "Understand why different names can use different DNS links.",
    "minutes": 5,
    "platform": "Ubuntu Server 24.04 LTS",
    "sections": [
      {
        "heading": "Understand the mechanism",
        "body": "systemd-resolved can route DNS queries using per-link routing domains. A more specific matching suffix takes precedence over a broader one."
      },
      {
        "heading": "Gather evidence",
        "body": "Inspect current resolver status and test a representative internal name. Do not infer DNS server choice solely from the contents of a stub resolv.conf."
      },
      {
        "heading": "Worked example",
        "body": "Suppose an authorized lab VPN owns ~dev.example.org while another link owns ~example.org. The more specific suffix wins for names within dev.example.org.",
        "code": "resolvectl status\nresolvectl query api.dev.example.org"
      }
    ],
    "check": {
      "prompt": "A VPN owns ~dev.example.org and the LAN owns ~example.org. Which link is preferred for build.dev.example.org?",
      "options": [
        {
          "text": "The LAN link because its suffix is shorter.",
          "feedback": "A broader match does not override the more specific one."
        },
        {
          "text": "Both links always receive every DNS query.",
          "feedback": "Resolved selects links according to routing rules; it does not always query all links."
        },
        {
          "text": "The VPN link with the more specific matching domain.",
          "feedback": "Correct. The longest matching routing domain guides selection."
        }
      ],
      "correct": 2
    },
    "takeaway": "Investigate the resolver's domain-routing rules, not only the configured server address.",
    "sources": [
      "https://manpages.ubuntu.com/manpages/noble/man1/resolvectl.1.html"
    ]
  },
  {
    "category": "network-troubleshooting",
    "id": "net-dhcp-routes",
    "tier": "advanced",
    "title": "Diagnose competing DHCP routes",
    "objective": "Interpret DHCP route preference and avoid accidental remote lockout.",
    "minutes": 5,
    "platform": "Ubuntu Server 24.04 LTS",
    "sections": [
      {
        "heading": "Understand the mechanism",
        "body": "Two interfaces may receive default routes from DHCP. Routes in the same table with comparable prefixes can be distinguished by metrics; policy rules may select another table entirely."
      },
      {
        "heading": "Gather evidence",
        "body": "Inspect route tables and rules as well as the merged Netplan YAML. Check which renderer is in use. A DHCP route-metric override changes route preference, not the DHCP address assignment itself."
      },
      {
        "heading": "Worked example",
        "body": "These commands gather routing intent and runtime route selection for a synthetic destination without sending test packets or changing networking.",
        "code": "netplan get\nip rule show\nip route show table all\nip route get 192.0.2.50"
      }
    ],
    "check": {
      "prompt": "A second DHCP link receives a lower-metric default route in the same table. What should be checked before changing its metric?",
      "options": [
        {
          "text": "Whether the journal uses UTC timestamps.",
          "feedback": "Time presentation does not select a network route."
        },
        {
          "text": "Actual destination route selection and any policy routing rules.",
          "feedback": "Correct. Metrics are not the only determinant of route selection."
        },
        {
          "text": "Whether the SSH host key has changed.",
          "feedback": "Host identity does not explain kernel route choice."
        }
      ],
      "correct": 1
    },
    "takeaway": "Validate routing decisions and rollback access before changing remote network configuration.",
    "sources": [
      "https://manpages.ubuntu.com/manpages/noble/man5/netplan.5.html",
      "https://manpages.ubuntu.com/manpages/noble/man8/netplan.8.html"
    ]
  },
  {
    "category": "linux-cli",
    "tier": "foundation",
    "platform": "Ubuntu Server 24.04 LTS",
    "id": "cli-terminal-shell",
    "title": "Understand the terminal and shell",
    "objective": "Identify the command, option and operand in a simple command, and distinguish input from output.",
    "minutes": 4,
    "sections": [
      {
        "heading": "Terminal, shell and prompt",
        "body": "A terminal is the interface where you enter text and see results. Bash is a shell: it interprets what you type and runs built-in commands or other programs. The examples use $ to mark a regular-user prompt; type only the command after it. A prompt may look different on your own system."
      },
      {
        "heading": "Read a command before running it",
        "body": "Read from left to right: the command selects an action, options modify its behavior, and operands identify the data or paths to use. Here ls lists directory entries; -a includes names beginning with a dot, and /tmp is the directory to list. Options are case-sensitive unless the command documents otherwise.",
        "code": "$ ls -a /tmp"
      },
      {
        "heading": "Observe what success looks like",
        "body": "In this simulated Bash session, pwd reports the current directory and printf displays the supplied text. Output is not another command to type. Bash returns to the prompt when the foreground command finishes. A command may succeed without printing anything, so silence alone does not prove failure.",
        "code": "$ pwd\n/home/sam\n$ printf 'Ready\\n'\nReady\n$"
      }
    ],
    "check": {
      "prompt": "A runbook shows $ ls -a /tmp. You want to perform the observation on your authorized lab host. What should you enter?",
      "options": [
        {
          "text": "$ ls -a /tmp",
          "feedback": "The leading $ represents the example's prompt; it is not part of this command."
        },
        {
          "text": "ls -a /tmp",
          "feedback": "Enter the command and its arguments, leaving the displayed prompt out."
        },
        {
          "text": "/tmp ls -a",
          "feedback": "The first word selects the command. /tmp is its directory operand, not a program to run."
        }
      ],
      "correct": 1
    },
    "takeaway": "Read the command, options and destination first. Leave the example prompt out.",
    "sources": [
      "https://manpages.ubuntu.com/manpages/noble/man1/bash.1.html",
      "https://manpages.ubuntu.com/manpages/noble/man1/ls.1.html"
    ]
  },
  {
    "category": "linux-cli",
    "tier": "foundation",
    "platform": "Ubuntu Server 24.04 LTS",
    "id": "cli-paths",
    "title": "Paths and directory navigation",
    "objective": "Predict where a relative path resolves and verify the working directory before acting.",
    "minutes": 4,
    "sections": [
      {
        "heading": "Two ways to locate a file",
        "body": "An absolute path begins with / and starts at the process's filesystem root. A relative path begins at the current working directory. A dot names the current directory and two dots name its parent. Bash expands an unquoted leading ~ to the home directory."
      },
      {
        "heading": "Make your location visible",
        "body": "In this example, pwd shows that the shell is in /home/sam/projects. ls lists two entries. Assuming reports is a directory, cd reports enters it. Running pwd again confirms the change.",
        "code": "$ pwd\n/home/sam/projects\n$ ls -1\nnotes.txt\nreports\n$ cd reports\n$ pwd\n/home/sam/projects/reports"
      },
      {
        "heading": "Read a file without moving",
        "body": "While inside reports, the relative pathname ../notes.txt resolves to the notes file one level above. cat displays the readable file's contents but does not change the shell's current directory. A leading slash instead starts lookup at the filesystem root. Check paths before copying, moving or removing anything.",
        "code": "$ cat ../notes.txt\nLab notes\n$ pwd\n/home/sam/projects/reports"
      }
    ],
    "check": {
      "prompt": "You are in /home/sam/projects/reports. Which command reads /home/sam/projects/notes.txt while leaving your current directory unchanged?",
      "options": [
        {
          "text": "cat notes.txt",
          "feedback": "This looks for notes.txt inside reports, not in its parent directory."
        },
        {
          "text": "cd ../notes.txt",
          "feedback": "cd changes the working directory and requires a directory, not a regular text file."
        },
        {
          "text": "cat ../notes.txt",
          "feedback": "The .. component refers to the parent directory; cat reads the file without moving your shell."
        }
      ],
      "correct": 2
    },
    "takeaway": "Use pwd to establish your location. Resolve relative paths from that location before acting.",
    "sources": [
      "https://manpages.ubuntu.com/manpages/noble/man7/path_resolution.7.html",
      "https://manpages.ubuntu.com/manpages/noble/man1/bash.1.html",
      "https://manpages.ubuntu.com/manpages/noble/man1/ls.1.html",
      "https://manpages.ubuntu.com/manpages/noble/man1/cat.1.html"
    ]
  },
  {
    "category": "linux-cli",
    "tier": "foundation",
    "platform": "Ubuntu Server 24.04 LTS",
    "id": "cli-files",
    "title": "Work with files safely",
    "objective": "Select an appropriate file operation and verify its outcome without overwriting important data.",
    "minutes": 5,
    "sections": [
      {
        "heading": "Choose the intended operation",
        "body": "mkdir creates directories. touch creates an empty file if it is absent, but updates timestamps if it already exists. cat reads text. cp duplicates a file; mv moves or renames it. Both copy and move can overwrite an existing destination, so check the source, destination and authorization before running either."
      },
      {
        "heading": "Create a separate lab directory",
        "body": "This simulated session starts inside an authorized empty training directory. mkdir creates scratch, then touch creates scratch/draft.txt. ls -1 displays its name on a separate line. These are examples, not commands that RootTrainer executes.",
        "code": "$ mkdir scratch\n$ touch scratch/draft.txt\n$ ls -1 scratch\ndraft.txt"
      },
      {
        "heading": "Copy, rename and verify",
        "body": "Within scratch, cp -i makes a copy named review.txt and requests confirmation before overwriting an existing destination. mv -i renames the copy to final.txt, also prompting before overwrite. The final listing shows that draft.txt remains. A filename listing verifies names, not identical contents. Use a trusted backup for important data; an interactive prompt is not a backup.",
        "code": "$ cd scratch\n$ cp -i draft.txt review.txt\n$ mv -i review.txt final.txt\n$ ls -1\ndraft.txt\nfinal.txt"
      }
    ],
    "check": {
      "prompt": "In your authorized scratch directory, draft.txt must remain unchanged. You need a separate copy named audit.txt and want confirmation if that destination already exists. Which action fits?",
      "options": [
        {
          "text": "cp -i draft.txt audit.txt",
          "feedback": "Copy preserves the source and -i prompts before overwriting an existing destination."
        },
        {
          "text": "mv -i draft.txt audit.txt",
          "feedback": "Move renames the source; draft.txt would no longer remain at its original name after a successful move."
        },
        {
          "text": "touch audit.txt",
          "feedback": "Touch creates a missing empty file or updates timestamps. It does not copy the source contents."
        }
      ],
      "correct": 0
    },
    "takeaway": "Inspect first, choose copy or move intentionally, and verify the result before further changes.",
    "sources": [
      "https://manpages.ubuntu.com/manpages/noble/man1/mkdir.1.html",
      "https://manpages.ubuntu.com/manpages/noble/man1/touch.1.html",
      "https://manpages.ubuntu.com/manpages/noble/man1/cat.1.html",
      "https://manpages.ubuntu.com/manpages/noble/man1/cp.1.html",
      "https://manpages.ubuntu.com/manpages/noble/man1/mv.1.html",
      "https://manpages.ubuntu.com/manpages/noble/man1/ls.1.html"
    ]
  },
  {
    "category": "linux-cli",
    "tier": "foundation",
    "platform": "Ubuntu Server 24.04 LTS",
    "id": "cli-streams",
    "title": "Pipes, streams and redirection",
    "objective": "Predict where normal output and diagnostics go when a shell command uses a pipe or redirection.",
    "minutes": 5,
    "sections": [
      {
        "heading": "Three standard streams",
        "body": "Programs conventionally receive input through standard input (0), write ordinary results to standard output (1), and send diagnostics to standard error (2). These may appear together in a terminal, but Bash can route them separately."
      },
      {
        "heading": "Connect commands with a pipe",
        "body": "A pipe sends the left command's standard output to the right command's standard input. Here printf produces three lines and grep selects the line containing ERROR. A plain pipe does not automatically include the left command's standard error.",
        "code": "$ printf '%s\\n' INFO ERROR READY |\n>   grep ERROR\nERROR"
      },
      {
        "heading": "Save output without losing evidence",
        "body": "In normal Bash settings, > creates or truncates the destination, while >> appends. Use 2> to write diagnostics separately; 2>> appends them. The example starts with an existing notes.txt containing the first line. Appending preserves that line. Verify the target before redirecting, especially when it contains evidence.",
        "code": "$ cat notes.txt\nFirst observation\n$ printf 'Second observation\\n' \\\n>   >> notes.txt\n$ cat notes.txt\nFirst observation\nSecond observation"
      }
    ],
    "check": {
      "prompt": "An authorized lab command report prints findings to standard output and errors to standard error. findings.txt already contains earlier observations. Which command appends the findings while leaving diagnostics in the terminal?",
      "options": [
        {
          "text": "report > findings.txt",
          "feedback": "This redirects standard output but normally truncates the existing file instead of appending."
        },
        {
          "text": "report >> findings.txt",
          "feedback": "Append redirects standard output to the end of the file. Standard error remains at its existing terminal destination."
        },
        {
          "text": "report 2>> findings.txt",
          "feedback": "Descriptor 2 is standard error. This appends diagnostics rather than the normal findings."
        }
      ],
      "correct": 1
    },
    "takeaway": "A pipe connects commands; redirection selects a destination. Use append deliberately to preserve prior evidence.",
    "sources": [
      "https://manpages.ubuntu.com/manpages/noble/man1/bash.1.html",
      "https://manpages.ubuntu.com/manpages/noble/man1/grep.1.html",
      "https://manpages.ubuntu.com/manpages/noble/man1/cat.1.html"
    ]
  },
  {
    "category": "linux-admin",
    "id": "admin-identity",
    "tier": "foundation",
    "title": "Users, groups and permissions",
    "objective": "Interpret ordinary file permissions alongside the current account's group membership.",
    "minutes": 5,
    "platform": "Ubuntu Server 24.04 LTS",
    "sections": [
      {
        "heading": "Identity and access",
        "body": "A process has user and group identities. Files have an owning user and group. Use id to inspect your current identity and supplementary groups. Privileged processes may have different access rules."
      },
      {
        "heading": "Read permission bits",
        "body": "After the file type character, three sets of read (r), write (w) and execute (x) bits describe access for owner, group and others. Here alex owns the file and ops is its group. Directory search permission is also needed along the path.",
        "code": "$ stat -c '%A %U %G' report.txt\n-rw-r----- alex ops"
      },
      {
        "heading": "Compare identity with ownership",
        "body": "In this synthetic session sam belongs to ops but is not alex. Assuming ordinary permission bits alone and accessible parent directories, sam can read the file but cannot write it. Access control lists and security policies can change actual access. Inspect before requesting a narrow permission change.",
        "code": "$ id -un\nsam\n$ id -Gn\nsam ops"
      }
    ],
    "check": {
      "prompt": "Sam belongs to ops, the owning group of a regular file with mode -rw-r-----. Sam is not its owner. Assuming only ordinary permission bits and accessible parent directories, what access does sam have?",
      "options": [
        {
          "text": "Read and write the file",
          "feedback": "The owner has write access, but sam belongs to the group rather than being the owner."
        },
        {
          "text": "Read the file, but not write it",
          "feedback": "The group bits are r--, which grant reading but not writing."
        },
        {
          "text": "Neither read nor write the file",
          "feedback": "The others bits grant neither, but sam belongs to the file's group."
        }
      ],
      "correct": 1
    },
    "takeaway": "Compare identity, ownership and mode bits before changing access.",
    "sources": [
      "https://manpages.ubuntu.com/manpages/noble/man1/id.1.html",
      "https://manpages.ubuntu.com/manpages/noble/man1/stat.1.html",
      "https://manpages.ubuntu.com/manpages/noble/man2/chmod.2.html"
    ]
  },
  {
    "category": "linux-admin",
    "id": "admin-processes",
    "tier": "foundation",
    "title": "Processes and service states",
    "objective": "Distinguish a running process from systemd enablement and application health.",
    "minutes": 5,
    "platform": "Ubuntu Server 24.04 LTS",
    "sections": [
      {
        "heading": "Programs and processes",
        "body": "A program is executable code; a process is a running instance with a process identifier (PID). ps provides a snapshot. A systemd service unit describes how the manager starts and supervises a service, which may have multiple processes."
      },
      {
        "heading": "Inspect before acting",
        "body": "Here systemd reports the main process identifier, and ps shows the corresponding command. A process may exit or a PID may be reused between observations. A PID alone is not a permanent identity.",
        "code": "$ systemctl show -p MainPID \\\n>   demo.service\nMainPID=842\n$ ps -p 842 -o pid,comm\n    PID COMMAND\n    842 demo"
      },
      {
        "heading": "Runtime versus startup",
        "body": "Enablement describes activation configuration, whereas active describes runtime state. A disabled service can still be active after a manual start. Active does not establish that client requests succeed. Check authorized service behavior and relevant logs before proposing a restart.",
        "code": "$ systemctl is-enabled demo.service\ndisabled\n$ systemctl is-active demo.service\nactive"
      }
    ],
    "check": {
      "prompt": "A service is active but disabled, and users report failed requests. Which next step best establishes whether the service is functioning?",
      "options": [
        {
          "text": "Enable the service and assume recovery",
          "feedback": "Enablement changes activation configuration, not the result of a current request."
        },
        {
          "text": "Stop the service and check its state",
          "feedback": "Stopping changes availability without first investigating the reported symptom."
        },
        {
          "text": "Test an authorized request and inspect relevant logs",
          "feedback": "Active is runtime state; the reported failure needs a functional test and related evidence."
        }
      ],
      "correct": 2
    },
    "takeaway": "Treat process existence, runtime state, enablement and service health as separate observations.",
    "sources": [
      "https://manpages.ubuntu.com/manpages/noble/man1/ps.1.html",
      "https://manpages.ubuntu.com/manpages/noble/man1/systemctl.1.html"
    ]
  },
  {
    "category": "linux-admin",
    "id": "admin-packages",
    "tier": "foundation",
    "title": "Packages and repositories",
    "objective": "Distinguish repository information from installed package state and preview changes.",
    "minutes": 5,
    "platform": "Ubuntu Server 24.04 LTS",
    "sections": [
      {
        "heading": "Where software comes from",
        "body": "Ubuntu uses Debian packages and APT to obtain software from configured repositories. A package contains files and metadata. Dependencies describe requirements on other packages. APT uses indexes to select versions and resolve dependencies. Use approved trusted repositories."
      },
      {
        "heading": "Inspect installed state",
        "body": "apt update refreshes package indexes; it does not itself upgrade installed software. apt install requests installation or upgrade of named packages. The local dpkg database records package state. This synthetic query checks the status of tree without installing it.",
        "code": "$ dpkg-query -W \\\n>   -f='${Status}\\n' tree\ninstall ok installed"
      },
      {
        "heading": "Preview a change",
        "body": "apt-get -s simulates proposed package operations using current metadata. Inspect the planned installations, upgrades and removals. Simulation is not installation and does not guarantee a later run succeeds. Repository state can change. Refreshing indexes and installing packages require appropriate authorization.",
        "code": "$ apt-get -s install tree"
      }
    ],
    "check": {
      "prompt": "A teammate refreshed APT indexes and says tree must now be installed. Which observation directly checks its installed state?",
      "options": [
        {
          "text": "Query tree in the local dpkg database",
          "feedback": "dpkg-query reports recorded package state; inspect whether its status is installed."
        },
        {
          "text": "Read tree's available package description",
          "feedback": "Repository metadata may describe packages that have not been installed."
        },
        {
          "text": "Run another package index refresh",
          "feedback": "Refreshing available versions does not establish installed package state."
        }
      ],
      "correct": 0
    },
    "takeaway": "Separate available software, installed software and proposed changes. Preview before changing packages.",
    "sources": [
      "https://manpages.ubuntu.com/manpages/noble/man8/apt.8.html",
      "https://manpages.ubuntu.com/manpages/noble/man8/apt-get.8.html",
      "https://manpages.ubuntu.com/manpages/noble/man1/dpkg-query.1.html",
      "https://documentation.ubuntu.com/security/common-mistakes/deb-download-archive/"
    ]
  },
  {
    "category": "linux-admin",
    "id": "admin-storage",
    "tier": "foundation",
    "title": "Filesystems, mounts and storage",
    "objective": "Identify the filesystem containing a path and distinguish block capacity from inode capacity.",
    "minutes": 5,
    "platform": "Ubuntu Server 24.04 LTS",
    "sections": [
      {
        "heading": "Devices, filesystems and mounts",
        "body": "A storage device or partition can contain a filesystem that organizes files and directories. A mount attaches a filesystem to a path in the directory tree. A directory can be inside the root filesystem or on a separate mount. Its name alone does not identify the device."
      },
      {
        "heading": "Inspect the containing filesystem",
        "body": "findmnt can identify the filesystem containing a path; df reports capacity for that filesystem. Here /data is on a separate ext4 filesystem with 1.0G available. Space on other mounts does not establish space on this mount. The examples use selected output columns.",
        "code": "$ findmnt -no SOURCE,FSTYPE \\\n>   --target /data\n/dev/vdb1 ext4\n$ df -h --output=avail,target /data\nAvail Mounted on\n 1.0G /data"
      },
      {
        "heading": "Check inode capacity too",
        "body": "On ext4, files and directories require inodes for metadata. Free blocks do not guarantee that a new file can be created. df -i reports inode usage. Alternatively, --output=iavail,target displays just available inodes and the mountpoint; do not combine -i with --output. A full filesystem is not authorization to delete arbitrary files: establish the affected mount, retention needs and approved cleanup options.",
        "code": "$ df --output=iavail,target /data\nIFree Mounted on\n    0 /data"
      }
    ],
    "check": {
      "prompt": "An ext4 filesystem reports available data blocks but zero free inodes. Creating a new file fails. What should you investigate before proposing cleanup?",
      "options": [
        {
          "text": "Only available RAM on the host",
          "feedback": "RAM does not determine the number of available filesystem metadata entries."
        },
        {
          "text": "File counts and inode usage on that mount",
          "feedback": "Zero free inodes can prevent new file creation despite free blocks. Investigate consumed entries and retention needs."
        },
        {
          "text": "Only free space on the root mount",
          "feedback": "Capacity on a different mount does not explain inode exhaustion on the affected filesystem."
        }
      ],
      "correct": 1
    },
    "takeaway": "Identify the affected mount, then examine both data-block and inode capacity before making changes.",
    "sources": [
      "https://manpages.ubuntu.com/manpages/noble/man8/findmnt.8.html",
      "https://manpages.ubuntu.com/manpages/noble/man1/df.1.html"
    ]
  },
  {
    "category": "ansible-core",
    "id": "ansible-model",
    "tier": "foundation",
    "title": "Controller, managed hosts and inventory",
    "objective": "Identify where Ansible runs and what an inventory defines.",
    "minutes": 5,
    "platform": "Ubuntu Server 24.04 LTS",
    "sections": [
      {
        "heading": "Think about the two sides",
        "body": "The control node runs Ansible commands. Managed hosts are the systems you intend to manage. With typical Ubuntu SSH automation, no permanent Ansible agent is required on those hosts, but access and module prerequisites still matter. These lessons use ansible-core 2.16 documentation as a baseline; check your installed version with ansible --version and use its supported documentation."
      },
      {
        "heading": "Describe your lab",
        "body": "An inventory lists targets and can organize them into groups. This example is a static INI inventory saved as lab.ini. The lab group contains two host aliases; each alias has an address. The addresses below are reserved examples, not real hosts to connect to.",
        "code": "[lab]\nnode1 ansible_host=192.0.2.11\nnode2 ansible_host=192.0.2.12"
      },
      {
        "heading": "Separate a target list from an action",
        "body": "A single ad hoc command uses the ansible CLI. The pattern lab chooses the group, -i selects the inventory file, and --list-hosts previews the matched names without running a module on them. With a trusted static inventory and no additional configuration, this excerpt shows both names. Listing hosts does not test their connectivity.",
        "code": "$ ansible lab -i lab.ini \\\n>   --list-hosts\n  hosts (2):\n    node1\n    node2"
      }
    ],
    "check": {
      "prompt": "You have the two-node lab inventory on your control node. Before testing SSH or running a module, what establishes which hosts the lab pattern selects?",
      "options": [
        {
          "text": "List the matched hosts from lab.ini",
          "feedback": "The inventory and pattern determine the selected names; listing them does not run a remote module."
        },
        {
          "text": "Install Ansible on both managed hosts",
          "feedback": "Normal controller-driven automation does not require a permanent Ansible installation on each target, and installing it does not show pattern membership."
        },
        {
          "text": "Check the controller's IP address",
          "feedback": "The controller's address does not identify the hosts in the inventory group."
        }
      ],
      "correct": 0
    },
    "takeaway": "Know where the command runs and which targets it selects before performing any remote action.",
    "sources": [
      "https://docs.ansible.com/projects/ansible-core/2.16/getting_started/basic_concepts.html",
      "https://docs.ansible.com/projects/ansible-core/2.16/inventory_guide/intro_inventory.html",
      "https://docs.ansible.com/projects/ansible-core/2.16/cli/ansible.html"
    ]
  },
  {
    "category": "ansible-core",
    "id": "ansible-targets",
    "tier": "foundation",
    "title": "Host selection and connection identity",
    "objective": "Explain the difference between the inventory alias, connection address, login account and elevated identity.",
    "minutes": 5,
    "platform": "Ubuntu Server 24.04 LTS",
    "sections": [
      {
        "heading": "Select by inventory name",
        "body": "A host pattern can select a single inventory alias or a group. In this YAML inventory excerpt, sandbox is a group under all and web1 is a host in it. ansible_host gives the connection address; ansible_user gives the login account. Example values are fictional.",
        "code": "all:\n  children:\n    sandbox:\n      hosts:\n        web1:\n          ansible_host: 192.0.2.10\n          ansible_user: deploy"
      },
      {
        "heading": "Test the selected connection",
        "body": "Assume the preceding inventory was saved as lab.yml and the lab has authorized SSH access and usable Python. The following ad hoc command selects only web1, rather than all inventory hosts. A successful default ping module response indicates Ansible was able to connect and execute that module. It is not an ICMP echo test, and it does not prove all other tasks will succeed.",
        "code": "$ ansible web1 -i lab.yml \\\n>   -m ansible.builtin.ping\nweb1 | SUCCESS => {\n    \"changed\": false,\n    \"ping\": \"pong\"\n}"
      },
      {
        "heading": "Login and escalation are separate",
        "body": "The connection user deploy authenticates to the remote host. Ansible's become mechanism can request execution as another user through an existing privilege escalation system such as sudo. It does not grant new rights by itself. Check account authorization and use escalation only for tasks that need it. Keep host-key verification enabled and protect credentials."
      }
    ],
    "check": {
      "prompt": "The approved lab inventory uses deploy as the connection account. One later task needs an authorized privileged identity. What should you review?",
      "options": [
        {
          "text": "Rename web1 to root in inventory",
          "feedback": "The alias selects an inventory entry; renaming it does not grant permissions."
        },
        {
          "text": "Use the permitted become settings for that task",
          "feedback": "Privilege escalation is separate from login identity and depends on existing remote authorization."
        },
        {
          "text": "Replace ansible_host with root",
          "feedback": "ansible_host identifies the connection destination, not a privileged account."
        }
      ],
      "correct": 1
    },
    "takeaway": "Select the intended host, authenticate as the intended account, and request only authorized escalation.",
    "sources": [
      "https://docs.ansible.com/projects/ansible-core/2.16/inventory_guide/intro_inventory.html",
      "https://docs.ansible.com/projects/ansible-core/2.16/inventory_guide/intro_patterns.html",
      "https://docs.ansible.com/projects/ansible-core/2.16/collections/ansible/builtin/ping_module.html",
      "https://docs.ansible.com/projects/ansible-core/2.16/playbook_guide/playbooks_privilege_escalation.html"
    ]
  },
  {
    "category": "ansible-core",
    "id": "ansible-modules",
    "tier": "foundation",
    "title": "Modules and desired state",
    "objective": "Predict why a state-aware task can avoid repeating an unnecessary change.",
    "minutes": 5,
    "platform": "Ubuntu Server 24.04 LTS",
    "sections": [
      {
        "heading": "Ask for an outcome",
        "body": "An Ansible module is a unit of work that takes inputs and returns a result. Modules such as ansible.builtin.file can manage a requested condition instead of blindly repeating a shell command. For a task intended to ensure a directory exists, state: directory describes the target condition."
      },
      {
        "heading": "Read a small task",
        "body": "This is a YAML task excerpt for an already authorized lab play. It uses the built-in file module to ensure a directory at /tmp/roottrainer-demo with a specified mode. The mode is quoted to preserve its intended representation. This task can create a directory or alter permissions, so review the location and privileges before a real run.",
        "code": "- name: Ensure lab directory\n  ansible.builtin.file:\n    path: /tmp/roottrainer-demo\n    state: directory\n    mode: '0750'"
      },
      {
        "heading": "Interpret reported changes",
        "body": "If the directory is missing, the module can create it and report a change. If it already meets the requested state and permissions, the same task normally reports no change. In this illustrative recap excerpt, changed is zero on a successful run. This is idempotence for the requested condition, not a promise that every Ansible module or playbook is idempotent.",
        "code": "PLAY RECAP\n# node1 (selected fields)\nok=1 changed=0 failed=0"
      }
    ],
    "check": {
      "prompt": "A directory already meets the path, type and mode requested by the file task. Assuming no other changes and normal successful execution, what is the expected outcome?",
      "options": [
        {
          "text": "Delete and recreate it on every run",
          "feedback": "The requested directory state is already satisfied. Recreating it is unnecessary and is not the module's normal behavior."
        },
        {
          "text": "Report failure because it already exists",
          "feedback": "An existing compliant directory satisfies the requested condition instead of causing failure."
        },
        {
          "text": "Keep the directory and report no change",
          "feedback": "A state-aware module can leave an already compliant resource unchanged."
        }
      ],
      "correct": 2
    },
    "takeaway": "Describe the desired state, inspect what the module reports, and verify the actual result.",
    "sources": [
      "https://docs.ansible.com/projects/ansible-core/2.16/getting_started/basic_concepts.html",
      "https://docs.ansible.com/projects/ansible-core/2.16/collections/ansible/builtin/file_module.html"
    ]
  },
  {
    "category": "ansible-core",
    "id": "ansible-safe-run",
    "tier": "foundation",
    "title": "Preview, scope and verify automation",
    "objective": "Choose a safe validation sequence before applying an approved change.",
    "minutes": 5,
    "platform": "Ubuntu Server 24.04 LTS",
    "sections": [
      {
        "heading": "Inspect scope and structure first",
        "body": "Use a trusted static inventory, read the entire playbook and confirm the target set. A syntax check checks playbook structure without executing its tasks; --list-hosts shows selected inventory hosts. A limit narrows the play's host selection; it does not replace approval. Example commands assume an approved lab.yml inventory and site.yml playbook with a node1 target.",
        "code": "$ ansible-playbook -i lab.yml \\\n>   site.yml --syntax-check\n$ ansible-playbook -i lab.yml \\\n>   site.yml --limit node1 \\\n>   --list-hosts"
      },
      {
        "heading": "Understand simulation limits",
        "body": "Check mode predicts changes for supported modules and may skip unsupported tasks. Review the playbook first: check_mode: false can force real execution even during a check-mode run. Check mode is not a security sandbox. Do not run untrusted automation. Diff mode can reveal sensitive configuration; use it only when the output is safe to handle.",
        "code": "$ ansible-playbook -i lab.yml \\\n>   site.yml --limit node1 --check"
      },
      {
        "heading": "Verify the outcome, not just the recap",
        "body": "After a separately approved real lab run, inspect its results and the actual intended resource. For the directory example, the stat module can inspect the path; look at its returned existence, type and mode rather than assuming that changed means the intended state was achieved. The following example targets only node1.",
        "code": "$ ansible node1 -i lab.yml \\\n>   -m ansible.builtin.stat \\\n>   -a 'path=/tmp/roottrainer-demo'"
      }
    ],
    "check": {
      "prompt": "A reviewed playbook's check-mode run reports predicted changes for node1. What should you conclude before any real run?",
      "options": [
        {
          "text": "The preview is useful, but still review its scope, module support and any overrides",
          "feedback": "Check mode is conditional on module behavior and task settings; approval and verification are still required."
        },
        {
          "text": "The playbook has already installed the predicted changes",
          "feedback": "A prediction from a supporting module is not evidence that the change has been applied."
        },
        {
          "text": "Every task is guaranteed harmless because --check was supplied",
          "feedback": "Tasks can override check mode, and it is not a security boundary for untrusted code."
        }
      ],
      "correct": 0
    },
    "takeaway": "Review scope, preview supported changes, obtain approval, then verify the actual outcome.",
    "sources": [
      "https://docs.ansible.com/projects/ansible-core/2.16/cli/ansible-playbook.html",
      "https://docs.ansible.com/projects/ansible-core/2.16/playbook_guide/playbooks_checkmode.html",
      "https://docs.ansible.com/projects/ansible-core/2.16/collections/ansible/builtin/stat_module.html"
    ]
  }
];
