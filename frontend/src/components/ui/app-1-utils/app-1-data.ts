import { type ChartConfig } from "@/components/ui/chart";

export interface App1User {
  name: string;
  initials: string;
  avatar: string;
  role: string;
  email: string;
}

export interface App1TeamMember {
  name: string;
  initials: string;
  avatar: string;
}

export interface App1Project {
  id: string;
  name: string;
  description: string;
  status: "In progress" | "In review" | "Planning";
  progress: number;
  dueDate: string;
  team: App1TeamMember[];
}

export interface App1ActivityEntry {
  id: string;
  person: {
    name: string;
    initials: string;
    avatar: string;
  };
  action: string;
  time: string;
}

export interface App1ChartPoint {
  week: string;
  opened: number;
  completed: number;
}

export const app1User: App1User = {
  name: "Ram Admin",
  initials: "RA",
  avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
  role: "Lead Security Architect",
  email: "ram@auditlogger.sec",
};

export const app1ChartConfig: ChartConfig = {
  opened: {
    label: "Security alerts detected",
    color: "hsl(var(--muted-foreground, 215 16% 47%))",
  },
  completed: {
    label: "Incidents resolved & audited",
    color: "#4F7CFE", // Electric Blue accent strictly adhering to DESIGN-auditlogger.md
  },
};

export const app1Chart: App1ChartPoint[] = [
  { week: "W1", opened: 38, completed: 32 },
  { week: "W2", opened: 45, completed: 41 },
  { week: "W3", opened: 52, completed: 49 },
  { week: "W4", opened: 68, completed: 62 },
  { week: "W5", opened: 61, completed: 58 },
  { week: "W6", opened: 74, completed: 71 },
  { week: "W7", opened: 82, completed: 79 },
  { week: "W8", opened: 95, completed: 88 },
];

export const app1Projects: App1Project[] = [
  {
    id: "proj-1",
    name: "Privilege Escalation Investigation (INC-4029)",
    description: "LangGraph AI telemetry correlation on anomalous admin role assignment across distributed nodes.",
    status: "In progress",
    progress: 78,
    dueDate: "Today, 18:00 UTC",
    team: [
      {
        name: "Ram Admin",
        initials: "RA",
        avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
      },
      {
        name: "Marcus Vance",
        initials: "MV",
        avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80",
      },
    ],
  },
  {
    id: "proj-2",
    name: "SOC2 Type II Tamper-Evidence Verification",
    description: "Cryptographic SHA-256 Merkle tree verification across 10,000+ immutable audit log entries.",
    status: "In review",
    progress: 92,
    dueDate: "Nov 28, 2026",
    team: [
      {
        name: "Sarah Jenkins",
        initials: "SJ",
        avatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80",
      },
      {
        name: "Alex Rivera",
        initials: "AR",
        avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80",
      },
    ],
  },
  {
    id: "proj-3",
    name: "Confidential Document Lifecycle Audit",
    description: "Enforcing automated 90-day retention policies and soft-delete anomaly quarantine procedures.",
    status: "Planning",
    progress: 35,
    dueDate: "Dec 05, 2026",
    team: [
      {
        name: "Marcus Vance",
        initials: "MV",
        avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80",
      },
    ],
  },
  {
    id: "proj-4",
    name: "Multi-Cloud Telemetry Ingest Pipeline",
    description: "Integrating Groq AI reasoning agent with real-time audit log streaming webhooks.",
    status: "In progress",
    progress: 64,
    dueDate: "Dec 12, 2026",
    team: [
      {
        name: "Ram Admin",
        initials: "RA",
        avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
      },
      {
        name: "Sarah Jenkins",
        initials: "SJ",
        avatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80",
      },
    ],
  },
];

export const app1Activity: App1ActivityEntry[] = [
  {
    id: "act-1",
    person: {
      name: "Ram Admin",
      initials: "RA",
      avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
    },
    action: "executed autonomous LangGraph AI forensic investigation on incident #INC-4029",
    time: "4 minutes ago",
  },
  {
    id: "act-2",
    person: {
      name: "Marcus Vance",
      initials: "MV",
      avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80",
    },
    action: "quarantined suspended user credential after anomalous off-hours access attempt",
    time: "24 minutes ago",
  },
  {
    id: "act-3",
    person: {
      name: "Sarah Jenkins",
      initials: "SJ",
      avatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80",
    },
    action: "signed off cryptographic verification for SOC2 Type II working paper documents",
    time: "1 hour ago",
  },
  {
    id: "act-4",
    person: {
      name: "Alex Rivera",
      initials: "AR",
      avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80",
    },
    action: "approved document classification elevation from INTERNAL to CONFIDENTIAL",
    time: "3 hours ago",
  },
];
