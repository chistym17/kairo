import { LINKS, REPO_URL } from "../landing/links";

export type DocPageId =
  | "overview"
  | "architecture"
  | "install"
  | "usage"
  | "security"
  | "scope";

export interface TocEntry {
  id: string;
  label: string;
  depth?: 2 | 3;
}

export interface DocPageMeta {
  id: DocPageId;
  path: string;
  navLabel: string;
  title: string;
  description: string;
  group: string;
  toc: TocEntry[];
}

export const DOC_PAGES: DocPageMeta[] = [
  {
    id: "overview",
    path: "/docs",
    navLabel: "Overview",
    title: "Kairo documentation",
    description:
      "A local coding agent that reads a repository, proposes a scoped change, waits for approval, and reports what it verified.",
    group: "Getting started",
    toc: [
      { id: "what-is-kairo", label: "What Kairo is" },
      { id: "core-workflow", label: "Core workflow" },
      { id: "quickstart", label: "Quickstart" },
      { id: "documentation-index", label: "Documentation index" },
    ],
  },
  {
    id: "install",
    path: "/docs/install",
    navLabel: "Install",
    title: "Install",
    description:
      "Install a prebuilt binary, configure a model provider, verify the CLI, and start the local browser interface.",
    group: "Getting started",
    toc: [
      { id: "requirements", label: "Platform and requirements" },
      { id: "install", label: "Install command" },
      { id: "path", label: "PATH troubleshooting" },
      { id: "configure", label: "Configure a provider" },
      { id: "verify", label: "Verify the install" },
      { id: "browser-ui", label: "Local browser UI" },
      { id: "build-from-source", label: "Build from source" },
      { id: "troubleshooting", label: "Troubleshooting" },
    ],
  },
  {
    id: "usage",
    path: "/docs/usage",
    navLabel: "Usage",
    title: "Usage",
    description:
      "Modes, the scoped-change workflow, approval controls, verification states, and local sessions.",
    group: "Getting started",
    toc: [
      { id: "modes", label: "Modes" },
      { id: "walkthrough", label: "Scoped change walkthrough" },
      { id: "approval-controls", label: "Approval controls" },
      { id: "verification-states", label: "Verification states" },
      { id: "sessions", label: "Sessions" },
      { id: "example-commands", label: "Example commands" },
    ],
  },
  {
    id: "architecture",
    path: "/docs/architecture",
    navLabel: "Architecture",
    title: "Architecture",
    description:
      "One Rust runtime, two interfaces, and the core request and event flow.",
    group: "Concepts",
    toc: [
      { id: "system-overview", label: "System overview" },
      { id: "main-parts", label: "Main runtime parts" },
      { id: "request-and-event-flow", label: "Request and event flow" },
      { id: "local-browser-server", label: "Local browser server" },
      { id: "deliberate-boundaries", label: "Deliberate boundaries" },
    ],
  },
  {
    id: "security",
    path: "/docs/security",
    navLabel: "Security and data",
    title: "Security and data boundaries",
    description:
      "Approval boundaries, provider context, the local browser server, and the hosted demo.",
    group: "Boundaries",
    toc: [
      { id: "approval-policy", label: "Approval is policy" },
      { id: "project-scripts", label: "Project scripts and tools" },
      { id: "local-not-offline", label: "Local is not offline" },
      { id: "model-provider-context", label: "Provider context and config" },
      { id: "local-server", label: "Local browser server" },
      { id: "hosted-demo", label: "Hosted demo boundaries" },
      { id: "audit-status", label: "Audit status" },
      { id: "warnings", label: "Warnings" },
    ],
  },
  {
    id: "scope",
    path: "/docs/scope",
    navLabel: "V1 scope and limitations",
    title: "V1 scope and limitations",
    description:
      "What Kairo is good at today, known limitations, and explicit non-goals.",
    group: "Boundaries",
    toc: [
      { id: "good-at", label: "What Kairo is good at" },
      { id: "known-limitations", label: "Known limitations" },
      { id: "safety-boundaries", label: "Safety and data boundaries" },
      { id: "non-goals", label: "V1 non-goals" },
      { id: "related", label: "Related documents" },
    ],
  },
];

export const DOC_PAGE_BY_ID = Object.fromEntries(
  DOC_PAGES.map((page) => [page.id, page]),
) as Record<DocPageId, DocPageMeta>;

export const DOC_ORDER: DocPageId[] = DOC_PAGES.map((page) => page.id);

export interface DocNavItem {
  label: string;
  to?: string;
  href?: string;
}

export interface DocNavGroup {
  label: string;
  items: DocNavItem[];
}

export const DOC_NAV_GROUPS: DocNavGroup[] = [
  {
    label: "Getting started",
    items: [
      { label: "Overview", to: "/docs" },
      { label: "Install", to: "/docs/install" },
      { label: "Usage", to: "/docs/usage" },
    ],
  },
  {
    label: "Concepts",
    items: [{ label: "Architecture", to: "/docs/architecture" }],
  },
  {
    label: "Boundaries",
    items: [
      { label: "Security and data", to: "/docs/security" },
      { label: "V1 scope and limitations", to: "/docs/scope" },
    ],
  },
  {
    label: "External",
    items: [
      { label: "GitHub", href: REPO_URL },
      { label: "Releases", href: LINKS.releases },
    ],
  },
];

export function getPager(pageId: DocPageId): {
  previous: DocPageMeta | null;
  next: DocPageMeta | null;
} {
  const index = DOC_ORDER.indexOf(pageId);
  return {
    previous: index > 0 ? DOC_PAGE_BY_ID[DOC_ORDER[index - 1]] : null,
    next:
      index >= 0 && index < DOC_ORDER.length - 1
        ? DOC_PAGE_BY_ID[DOC_ORDER[index + 1]]
        : null,
  };
}
