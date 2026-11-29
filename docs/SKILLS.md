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

## Closure: every resource from the original list (2026-11-29)
| Resource | Status | Used for in this pass |
|---|---|---|
| graphify | installed, used | `graphify update .` before edits; targeted lookups (grep still used where faster) |
| ponytail | installed, used | kept changes minimal: no new runtime dependency for auth, sandboxes or the site |
| i-have-adhd | installed, light use | short status updates |
| walkthrough-buddy | installed, not used this pass | reserved for engineer onboarding |
| mattpocock/skills | `handoff` only; rest redundant with superpowers | PROGRESS.md resume section |
| claude-code-best-practice | read; guidance applied to CLAUDE.md | no skills installed (examples only) |
| gstack | **runtime not installed** (≈3 000-line setup script, Bun installer via curl, telemetry); methodology used | office-hours questions in STARTUP.md; ship/QA checklists informed QA.md |
| pm-skills | installed subset, used | beachhead, ICP, value proposition, positioning, pricing hypothesis, pre-mortem |
| product-engineering | `ui-design`, `ship-check` used | contrast and density review; release checklist |
| marketingskills | installed subset, used | landing copy, CTA order, site structure |
| superpowers | `systematic-debugging`, `verification-before-completion`, `writing-plans` used | e.g. the decision-lock deadlock and the four Docker defects were traced, fixed and re-verified |
| anthropics/skills | `frontend-design`, `webapp-testing` used | design direction; Playwright checks |
| playwright-mcp | configured in `.mcp.json` | checks ran with the Playwright library directly (same engine) |
| frontend-design | used | app restyle |
| Norrvik template | **adopted** under the founder's template licence | marketing site uses its compiled stylesheet and markup patterns; app uses its tokens |
| reveal-cursors / swarm | **removed** from the site and from git | does not fit the Norrvik system; engine is unlicensed (kept only locally, git-ignored) |
| Claude subagents | one web-fetch agent (template inspection) | no other subagents: the review needed shared context more than parallelism |
