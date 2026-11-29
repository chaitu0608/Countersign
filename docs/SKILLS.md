# Skills and tooling

Every skill below was read before installing, comes with its upstream license (`LICENSE.upstream` or `LICENSE.txt`
in its folder), and is here for a specific job. Scripts inside skills were checked for network calls and destructive
commands; none run automatically.

## Installed

| Job | Skill | Source (license) |
|---|---|---|
| Visual direction for new UI | `frontend-design` | anthropics/skills (Apache-2.0) |
| UI review checklist, colour contrast | `ui-design` | phuryn/product-engineering (MIT) |
| Browser testing | `webapp-testing` | anthropics/skills (Apache-2.0) |
| Positioning inputs | `ideal-customer-profile`, `beachhead-segment`, `value-proposition`, `positioning-ideas`, `pricing-strategy` | phuryn/pm-skills (MIT) |
| Risk of the plan | `pre-mortem` | phuryn/pm-skills (MIT) |
| Site messaging and pages | `product-marketing`, `copywriting`, `cro`, `site-architecture`, `pricing` | coreyhaines31/marketingskills (MIT) |
| Smallest sufficient change, repo audit | `ponytail`, `ponytail-audit` | DietrichGebert/ponytail (MIT) |
| Debugging and finishing discipline | `systematic-debugging`, `verification-before-completion`, `writing-plans` | obra/superpowers (MIT) |
| Short, scannable answers | `i-have-adhd` | ayghri/i-have-adhd (MIT) |
| Onboarding page for new engineers | `walkthrough-buddy` | Arya-A-Nair/walkthrough-buddy (MIT) |
| Code graph instead of grep | `graphify` + `graphifyy` CLI | Graphify-Labs/graphify (Apache-2.0) |
| Pre-release review | `ship-check` | phuryn/product-engineering (MIT) |
| Session handover | `handoff` | mattpocock/skills (MIT) |
| CLAUDE.md upkeep | `claude-md-improver` | anthropics/claude-plugins-official (Apache-2.0) |
| Security threat model | `threat-model` | anthropics/claude-plugins-official (Apache-2.0) |
| Landing-page visual language | `survey-instrument-ui` | written for this project (studied from the Norrvik template) |
| Page-rebuild effect (private builds) | `swarm-cursors` | harshit403-pixel/reveal-cursors (credits Joel Califa; unlicensed engine) |

Tools: Playwright MCP (`.mcp.json`, `@playwright/mcp` pinned), graphify (`graphify update .`, output in `graphify-out/`, git-ignored).

## How they were used in this pass
| Skill | Used for |
|---|---|
| `ideal-customer-profile`, `beachhead-segment`, `positioning-ideas`, `pre-mortem` | STRATEGY.md and the first-user choice |
| `product-marketing`, `copywriting`, `cro` | `.agents/product-marketing.md`, landing copy and CTA order |
| `frontend-design`, `ui-design` | landing visual direction; contrast and density checks |
| `threat-model` | SECURITY.md gaps list |
| `ponytail` | keeping changes minimal (no new dependencies for auth) |
| `verification-before-completion`, `systematic-debugging` | gate runs; the disabled-checker-button E2E failure traced to the POST response |
| `webapp-testing` + Playwright | E2E and screenshot checks at 390px and 1440px |
| `graphify` | code navigation before edits |

Conflicts: `survey-instrument-ui` and `frontend-design` both style pages; the first applies to `/` only. The swarm effect
never runs in app workflows.

## Read but not installed

| Source | Reason |
|---|---|
| garrytan/gstack (design-review, qa, ship…) | Depends on gstack's own `browse` daemon and Bun toolchain; Playwright already covers browser QA here. Its review checklists informed the QA pass. |
| anthropics/claude-plugins-official `frontend-design` | Same skill as the anthropics/skills copy installed. |
| shanraisshan/claude-code-best-practice | Its skills are examples (weather, time). Its guidance was applied to CLAUDE.md instead. |
| mattpocock/skills (tdd, code-review, …) | Overlap with superpowers and ponytail; only `handoff` added. |
| Remaining pm-skills, marketingskills, product-engineering skills | Outside this project's current scope (ads, SEO programs, OKRs, Supabase/Clerk setup, etc.). |
