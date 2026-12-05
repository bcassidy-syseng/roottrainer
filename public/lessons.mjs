/* Public, unscored teaching content only. Never import the ranked question banks here. */
export const LESSON_TOPICS = {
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
  }
];
