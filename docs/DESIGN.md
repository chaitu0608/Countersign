# Design

Two surfaces, two languages.

**Marketing (`/`):** dark (#0A0908 paper, #ECE6D8 ink, #86B6F0 for circular money only). Inter Tight, sentence case,
JetBrains Mono for eyebrows and hashes. One bold element: the point cloud of a real (synthetic) ledger, with the circular
money in blue. Sections: hero, problem told with the demo file's numbers, how it works, verification, why now, honest
status, call to action. Every figure comes from `/api/v1/showcase` at load time.

**App (everything else):** light, dense, calm, built for a credit analyst at a desk. Inter 12.5 to 13.5px, tabular
numerals (`.num`), one ink colour for actions, red only for stress and errors. Tremor charts, TanStack tables.

**Motion:** the swarm-cursor rebuild effect is on the landing page only, behind a button, and is skipped under
`prefers-reduced-motion`. No custom cursors or decorative motion in forms, decisions or any workflow screen.

**Copy:** per `.agents/product-marketing.md`. Words to use: verify, file, partner bank, cash flow, rupee, sealed.
Avoid: revolutionary, AI-powered, guaranteed, 100% accurate.

**Checked:** no horizontal scroll at 390px and 1440px on the landing page (Playwright, 2026-11-29).
