# Audit Logger — Design System & Visual Specification

**Document:** `DESIGN-auditlogger.md`  
**Project:** Audit Logger  
**Status:** Active Production Baseline  
**Scope:** Frontend visual design, interaction architecture, component specifications, responsive behavior, and accessibility standards.  
**Framework Alignment:** 9-pass Unslopping framework (`heydamir/unslop`) with IBM Carbon enterprise discipline and ClickHouse technical density.

---

## 1. Purpose & Core Philosophy

This specification defines the authoritative design system and visual standards for the **Audit Logger** frontend application.

The platform provides immutable audit logging, behavioral anomaly detection, multi-agent incident reasoning, and document management. In an enterprise security environment, operators, auditors, and administrators rely on clear information hierarchy, high legibility, and predictable interaction models.

### Primary Directives
1. **Auditability Over Decoration:** Timestamps, actor snapshots, cryptographic hashes, UUIDs, and state deltas must be immediately legible and discoverable without excessive mouse interactions or modal hunting.
2. **Strict Palette Discipline:** The entire interface is constructed from exactly two base colors and one accent. No decorative rainbow palettes or uncoordinated semantic hues.
3. **Calm, Authoritative Tone:** Interfaces communicate through structured data, tabular figures, and exact copy without exclamation points, promotional banners, or conversational greetings.
4. **Defensive Authorization Boundaries:** Role clearances and account states are visually reflected in navigation and page states, backed by strict server-side JWT and Row-Level Security verification.
5. **Two Purpose-Built Themes:** Dark mode (operational default) and Light mode (administrative daylight) are treated as first-class, meticulously balanced themes rather than inverted approximations.

---

## 2. Color Palette & Token Hierarchy

The design system enforces a strict color constraint: **2 base colors + 1 accent**.

```
Base Dark:    Midnight Navy  (#0B1220)
Base Light:   Cool Neutral   (#F3F6FA)
Accent:       Electric Blue  (#4F7CFE)
```

No independent green, red, yellow, orange, cyan, or purple brand colors are permitted. Statuses, alerts, and metrics are expressed through palette-derived tonal steps, neutral surface contrasts, uniform Lucide icons, and explicit text.

### 2.1 Brand Tokens

| Token | Hex Value | Primary Role |
| :--- | :--- | :--- |
| `brand-midnight` | `#0B1220` | Primary dark-canvas background, sidebar root, and strong contrast text in light mode |
| `brand-neutral` | `#F3F6FA` | Primary light-canvas background, primary text in dark mode, and soft neutral contrast |
| `brand-accent` | `#4F7CFE` | Sole accent; primary call-to-actions, selected navigation, active tabs, focus rings |

---

### 2.2 Dark Theme Tokens (Operational Default)

Dark theme delivers deep contrast with low eye fatigue for high-density monitoring and forensic log analysis.

| Tailwind Token | Hex / RGBA Value | Semantic Application |
| :--- | :--- | :--- |
| `dark-canvas` | `#0B1220` | Main application shell and viewport canvas |
| `dark-surface-1` | `#111B2B` | Persistent sidebar, top navigation bar, and primary containers |
| `dark-surface-2` | `#172337` | Content cards, table surfaces, and form groupings |
| `dark-surface-3` | `#202E43` | Hover states, elevated controls, and secondary buttons |
| `dark-border` | `#2B3A50` | Dividers, card outlines, table separators (6–10% hairline contrast) |
| `dark-text-primary` | `#F3F6FA` | Primary headings, table values, and active labels |
| `dark-text-secondary` | `#B7C2D2` | Descriptive paragraphs, subtitles, and metadata |
| `dark-text-muted` | `#8492A6` | Disabled states, placeholders, and secondary hints |
| `dark-accent` | `#4F7CFE` | Primary interactive highlights, active buttons, selection indicators |
| `dark-accent-hover` | `#6B90FF` | Interactive hover state for accent controls |
| `dark-accent-subtle` | `rgba(79, 124, 254, 0.14)` | Active table row backgrounds and highlighted chips |

---

### 2.3 Light Theme Tokens

Light theme provides a clean, neutral daylight workspace with soft boundaries.

| Tailwind Token | Hex / RGBA Value | Semantic Application |
| :--- | :--- | :--- |
| `light-canvas` | `#F3F6FA` | Main application viewport canvas |
| `light-surface-1` | `#FFFFFF` | Sidebar, header bar, and primary elevated panels |
| `light-surface-2` | `#EAF0F7` | Card surfaces, table containers, and filter bars |
| `light-surface-3` | `#DFE7F1` | Hovered controls, interactive chips, and borders |
| `light-border` | `#D5DEEA` | Hairline dividers, card outlines, and table lines |
| `light-text-primary` | `#0B1220` | High-contrast body text, headings, and labels |
| `light-text-secondary` | `#40516A` | Column labels, supporting descriptions, and subtitles |
| `light-text-muted` | `#65758B` | Timestamp hints, breadcrumbs, and disabled text |
| `light-accent` | `#4F7CFE` | Accent buttons, links, and active elements |
| `light-accent-hover` | `#315FE0` | Interactive hover state for accent controls |
| `light-accent-subtle` | `rgba(79, 124, 254, 0.10)` | Active navigation background and row highlights |

---

### 2.4 Status & Severity Communication

Status and severity levels must **never** introduce arbitrary rainbow hues. Instead, statuses combine neutral surface steps, explicit text, and palette-derived accent states:

- **Active / Operational / Success:** Palette accent subtle tint or neutral surface with explicit text (`Active`, `Operational`, `Resolved`).
- **Invited / Pending / In Review:** Cool neutral surface, muted secondary text, explicit status indicator.
- **Suspended / High-Risk / Failed:** High-contrast neutral step (`dark-surface-3` / `light-surface-3`), bold typography, explicit textual descriptor (`CRITICAL`, `FAILED`, `SUSPENDED`).
- **Never rely solely on color:** Every status badge must pair an icon (Lucide) with an exact, human-readable text label.

---

## 3. Typography & Numerical Precision

The typography system pairs IBM's open-source enterprise typefaces to balance reading comfort and technical clarity.

### 3.1 Typefaces
- **Primary Interface Typeface:** `IBM Plex Sans` (weights: 400, 500, 600)  
  Applied to all headers, navigation, buttons, paragraphs, tables, form fields, and modal titles.
- **Technical Monospace Typeface:** `IBM Plex Mono` (weights: 400, 500, 600)  
  Applied strictly to UUIDs, hashes, commit SHAs, IP addresses, request IDs, correlation IDs, timestamps, and structured JSON payloads.

### 3.2 Type Scale

| Role | Font Size | Weight | Line Height | Letter Spacing |
| :--- | :--- | :--- | :--- | :--- |
| Page Title | `24px` (`text-2xl`) | 600 | `32px` | `-0.01em` |
| Section Header | `18px` (`text-lg`) | 600 | `24px` | `-0.005em` |
| Card / Panel Heading | `15px` (`text-sm`) | 600 | `20px` | `normal` |
| Body Copy | `14px` (`text-sm`) | 400 | `20px` | `normal` |
| Table Cell Content | `13px` | 400 | `18px` | `normal` |
| Form Input & Button | `14px` (`text-sm`) | 500 / 600 | `20px` | `normal` |
| Metadata & Subtitles | `12px` (`text-xs`) | 400 / 500 | `16px` | `normal` |
| Technical Monospace | `12px` / `13px` | 400 / 500 | `16px` / `18px` | `0` |

### 3.3 Typography Rules
- **Sentence Case Everywhere:** Labels, headers, actions, and tabs use sentence case (`Workspace overview`, `User management`, `Create document`). Never use all-caps tracked typography (`WORKSPACE OVERVIEW`).
- **Tabular Figures:** Always apply `tabular-nums` to counts, metrics, percentages, and aligned timestamps to ensure stable layout alignment during dynamic refreshes.
- **No Truncation Ambiguity:** Long IDs (e.g. UUIDs) should be displayed with recognizable prefixes (e.g. `#c3aaee81`), accompanied by an inline one-click clipboard copy control.

---

## 4. Spacing, Geometry & Component Radii

The layout follows a strict **4px modular grid**. All margins, paddings, gaps, and component heights must align with multi-steps of 4px:

```
4px, 8px, 12px, 16px, 20px, 24px, 32px, 40px, 48px, 64px
```

Arbitrary or fractional steps (`mt-[13px]`, `py-0.2`, `h-[47px]`) are strictly forbidden.

### 4.1 Hybrid Component Radii Scale

To balance technical precision with approachable modern surfaces, the design system utilizes a hybrid radius scale defined in `tailwind.config.js`:

| Component Element | Radius | Tailwind Class | Semantic Context |
| :--- | :--- | :--- | :--- |
| Buttons | `6px` | `rounded-btn` | Interactive buttons, icon toggles, segmented controls |
| Form Inputs & Selects | `6px` | `rounded-input` | Text inputs, dropdowns, search boxes |
| Cards & Table Containers | `10px` | `rounded-card` / `rounded-table` | Metric cards, data containers, content panels |
| Dialogs & Drawers | `12px` | `rounded-dialog` | Modal overlays, slide-out investigation drawers |
| Badges & Status Tags | `4px` | `rounded-badge` | Metadata tags, severity badges, role labels |

---

## 5. Component Standards & Interaction Architecture

### 5.1 Buttons & Interactive Controls
- **Primary:** Electric Blue (`bg-brand-accent hover:bg-dark-accent-hover text-white`), 6px radius, `font-medium`. Used only for the single primary action in a view.
- **Secondary:** Tonal neutral surface (`bg-light-surface-2 dark:bg-dark-surface-2 border border-light-border dark:border-dark-border text-light-text-primary dark:text-dark-text-primary`).
- **Tertiary / Ghost:** Transparent background with subtle hover state (`hover:bg-light-surface-3 dark:hover:bg-dark-surface-3`).
- **Icon Buttons:** Uniform 32x32px or 36x36px bounding boxes with 16px or 18px Lucide line icons. No borders on header toggle icons.

### 5.2 Kokonut UI Component Registry
- Animated and interactive components are sourced from Kokonut UI via `@kokonutui`.
- Components are installed via the shadcn CLI: `npx shadcn@latest add @kokonutui/<name>`.
- Installed components become project code and are modified directly in `frontend/src/components/kokonutui/` to enforce the 2-color + 1-accent palette.

### 5.3 Data Tables
- Row height: 44px to 48px for balanced density.
- Headers: 12px font size, uppercase or sentence case, muted color, sticky on long scrolls.
- Row hover: Restrained background change (`hover:bg-light-surface-2 dark:hover:bg-dark-surface-2/60`).
- Dividers: Single 1px hairline border (`border-light-border dark:border-dark-border`). No heavy zebra striping.

### 5.4 Diff & Forensic Delta Inspection
- Side-by-side or unified inline diffs (`diffHelper.js`) for document versions and audit trail inspection.
- Additions: Soft accent tint (`bg-brand-accent/15 text-light-text-primary dark:text-dark-text-primary font-mono`).
- Removals: Soft neutral contrast (`bg-dark-surface-3/30 text-light-text-muted dark:text-dark-text-muted line-through font-mono`).
- Context lines: Default monospace text with line numbers.

---

## 6. Application Architecture & Implemented Screens

### 6.1 Shell & Navigation Layout
- **Sidebar (240px expanded / 64px collapsed):**
  - Brand header with project icon and title.
  - Role-aware navigation links:
    - **Dashboard** (`/` or `/dashboard`): Active for all roles.
    - **Documents** (`/documents`): Active for all roles.
    - **Audit Logs** (`/audit-logs`): Accessible only to `AUDITOR` and `ADMIN`.
    - **Incidents** (`/incidents`): Accessible only to `AUDITOR` and `ADMIN`.
    - **AI Agent** (`/agent`): Accessible to all roles with strict backend RBAC context filtering.
    - **User Management** (`/admin/users`): Accessible only to `ADMIN`.
- **Topbar (56px fixed):**
  - Breadcrumb navigation indicating active context.
  - Theme mode toggle button (Sun / Moon) without border.
  - Notification drawer trigger with active-state indicator dot.
  - User profile menu displaying initial avatar, display name, and role badge.

---

### 6.2 Screen Inventory & Roles

#### 1. Operations & Security Dashboard (`/` and `/dashboard`)
- **Auditor & Admin View:**
  - 4 Primary Platform Metrics: Total Audit Events Today, Active Security Incidents, Unreviewed Anomalies, Active AI Investigations.
  - Real-Time System Activity Feed: Chronological stream combining audit mutations and ML anomaly detections.
  - Prioritized Needs Attention Section: Top 5 critical items (unresolved incidents, failed AI investigations, critical anomalies).
  - Platform Health Card: Live ping latency and connectivity status for API, PostgreSQL Database, and ML Engine.
- **User View:**
  - Operational metrics: Total documents, published documents, personal drafts.
  - Continue Working Card: Quick-resume access to the user's most recent document drafts.
  - Recent Workspace Activity: Document updates and version releases authored by the user.

#### 2. Document Workspace (`/documents`)
- Filterable data table supporting status filters (`ALL`, `DRAFT`, `IN_REVIEW`, `PUBLISHED`, `ARCHIVED`).
- Document creation modal with title, markdown content, and lifecycle status.
- Version history drawer with side-by-side diff comparisons.
- Private document attachment management supporting Base64 uploads up to 50 MiB with expiring signed download URLs.

#### 3. Audit Log Explorer (`/audit-logs`)
- Restricted strictly to `AUDITOR` and `ADMIN`.
- Comprehensive multi-parameter filtering: action (`CREATE`, `UPDATE`, `DELETE`, `SOFT_DELETE`, `RESTORE`, etc.), actor, entity type, date range.
- Quick-view drawer for inspection of full audit records, request correlation IDs, IP addresses, and JSON state payloads.

#### 4. Security Incidents & Forensic Locker (`/incidents`)
- Restricted strictly to `AUDITOR` and `ADMIN`.
- Incident triage list with severity tags (`CRITICAL`, `HIGH`, `MEDIUM`, `LOW`) and status badges (`OPEN`, `IN_INVESTIGATION`, `RESOLVED`, `CLOSED`).
- Incident detail view with evidence locker containing associated audit logs and anomaly scores.
- Trigger button for automated LangGraph forensic investigation workflow.

#### 5. AI Forensic Agent Console (`/agent`)
- Interactive forensic reasoning assistant powered by Groq LLM inference.
- Model selection dropdown (`llama-3.3-70b-versatile`, `qwen/qwen3.8-27b`, etc.).
- Export conversation action producing standard Markdown transcripts.
- 9 Generative UI Response Widgets:
  1. Plain Text / Markdown explanation
  2. Investigation Summary with key metrics
  3. Document List card
  4. Security Incident Summary with evidence links
  5. Verified Audit Evidence table
  6. Comparison Matrix
  7. Event Timeline
  8. Metric Breakdown Chart
  9. Recommended Remediation Actions
- **RBAC Context Enforcement:** Non-admin/auditor users are strictly barred from querying or retrieving audit log history or incident records.

#### 6. User Management (`/admin/users`)
- Restricted strictly to `ADMIN`.
- User listing with account lifecycle indicators (`INVITED`, `ACTIVE`, `SUSPENDED`, `DEACTIVATED`).
- Role assignment and modification (`USER`, `AUDITOR`, `ADMIN`).
- User invitation dialog and account suspension/reactivation actions.

#### 7. Authentication & Lifecycle Routes
- `/login`: Secure email/password and Google OAuth authentication for existing operators.
- `/signin` (and `/signup`): New operator sign-in & registration flow provisioning default least-privilege `USER` role.
- `/accept-invite`: Password establishment and profile activation flow.
- `/suspended`: Account lock notification with administrative contact guidance.
- `/unauthorized`: 403 access denial screen with safe return to authorized workspace.

---

## 7. Motion & Interaction Rules

Motion is applied sparingly to clarify state changes rather than provide entertainment:

1. **No Continuous Pulsing:** Avoid static elements running looping `animate-pulse` or `animate-ping` animations.
2. **Subtle Transitions:** Color and opacity transitions must use `transition-colors duration-150 ease-in-out` or `transition-opacity duration-150`.
3. **No Scale Hover Effects:** Do not apply `hover:scale-105` or bouncy spring translations to cards, buttons, or list items.
4. **Stable Layout Loading:** Use structural skeleton placeholders with matching heights to eliminate cumulative layout shifts (CLS) during data fetching.
5. **Reduced Motion:** Honor `prefers-reduced-motion: reduce` by disabling non-essential transitions across all components.

---

## 8. Verification & Unslopping Checklist

Every frontend contribution must satisfy the following 9 audit criteria:

- [x] **1. Palette Purity:** Only Midnight Navy (`#0B1220`), Cool Neutral (`#F3F6FA`), and Electric Blue (`#4F7CFE`) used. Zero independent red, green, yellow, or purple brand colors.
- [x] **2. Hairline Separators:** Quiet borders at 6–10% opacity (`border-light-border dark:border-dark-border`). No hue-to-hue gradients.
- [x] **3. 4px Spacing Grid:** Strict spacing scale (`4, 8, 12, 16, 20, 24, 32, 40, 48px`). No odd or arbitrary pixel steps.
- [x] **4. Typography Alignment:** Primary UI uses `IBM Plex Sans`. Hashes, UUIDs, IPs, and timestamps use `IBM Plex Mono`. Sentence case throughout.
- [x] **5. Numerical Tabularity:** All figures, metrics, counters, and dates use `tabular-nums`.
- [x] **6. Iconography Discipline:** Lucide line icons only, 16px or 18px stroke. Zero decorative emojis in interface copy.
- [x] **7. Radii Consistency:** Buttons: 6px, Inputs: 6px, Cards: 10px, Dialogs: 12px, Badges: 4px.
- [x] **8. Copy Tone:** Calm, exact, authoritative. No exclamation points or conversational hype words.
- [x] **9. Motion Restraint:** No bouncy transforms or looping pulse animations. Simple cubic-bezier color/opacity transitions.
