# Kokonut UI

This project installs components from Kokonut UI, a shadcn/ui registry.
The registry is set in components.json as "@kokonutui".

- Before building an animated or interactive component from scratch, check
  Kokonut UI: https://kokonutui.com/llms.txt lists every component with a
  one-line description.
- Install with the shadcn CLI, never by pasting code:
  npx shadcn@latest add @kokonutui/<name>
  It writes components/kokonutui/<name>.tsx and installs its dependencies.
- Installed components are project code. Edit them in place rather than
  wrapping them.
- Any docs page is available as Markdown, with the full source, by adding
  .md to its URL, e.g. https://kokonutui.com/docs/buttons/particle-button.md

---

# Design & Unslopping Rules (unslop + DESIGN-auditlogger.md)

All frontend modifications must follow the 9-pass Unslopping framework (`heydamir/unslop`)
anchored strictly to `DESIGN-auditlogger.md`:

1. **Color Palette:** Exactly 2 base colors + 1 accent.
   - Midnight Navy (`#0B1220`), Cool Neutral (`#F3F6FA`), Electric Blue (`#4F7CFE`).
   - No independent green, red, yellow, orange, cyan, or purple brand colors. Statuses use neutral surface steps and palette accent shades with explicit text.
   - Quiet hairlines at 6–10% opacity (`border-light-border dark:border-dark-border`). No glow effects or hue-to-hue gradients.
2. **Spacing:** Strict 4px grid (`4, 8, 12, 16, 20, 24, 32, 40, 48px`). No odd or arbitrary pixel steps (`mt-[13px]`, `py-0.2`).
3. **Typography:**
   - Primary UI: `IBM Plex Sans`.
   - Technical values, hashes, UUIDs, timestamps: `IBM Plex Mono`.
   - Use sentence case everywhere. No all-caps tracked labels (`NAVIGATION` -> `Navigation`).
   - Use `tabular-nums` for all figures, dates, and metric counters.
4. **Icons & Badges:**
   - Lucide line icons only, uniform 16px (`w-4 h-4`) or 18px size and uniform stroke.
   - No emojis as interface decoration (no 🔍, 🛡️, 📋, ⚠️, ✨, 👋).
5. **Component Radii:** Hybrid scale:
   - Buttons: `6px` (`rounded-btn`).
   - Cards: `10px` (`rounded-card`).
   - Dialogs & Drawers: `12px` (`rounded-dialog`).
   - Badges: `4px` (`rounded-badge`).
6. **Copy & Tone:**
   - Calm, exact, authoritative. No exclamation points (`!`).
   - Contextual headers instead of conversational greetings (`October 2026` or `Workspace overview`, not `Welcome back! 👋`).
   - No hype or AI buzzwords (`supercharge`, `magic`, `game-changing`).
7. **Motion:**
   - No looping `animate-pulse` or `animate-ping` on static items.
   - No `hover:scale-105` or bouncy card movements.
   - Restrained `transition-colors` or `transition-opacity` with cubic-bezier easing.

