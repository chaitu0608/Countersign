---
name: regulatory-and-schema-research
description: Use before designing data models, parsers or underwriting rules that depend on RBI, Account Aggregator (ReBIT) or GSTN formats; records sourced findings in RESEARCH_BRIEF.md.
---
1. Search primary sources first: rbi.org.in / website.rbi.org.in, specifications.rebit.org.in / api.rebit.org.in, tutorial.gst.gov.in.
2. For each fact record: claim, exact source URL, date, and status (VERIFIED primary / SECONDARY / UNVERIFIED).
3. Never fill a gap from memory without marking it UNVERIFIED in the brief and in code comments.
4. Schemas: list field names and types exactly as the source writes them.
5. UI pattern research (Midday, Tremor, shadcn/ui): record layout patterns, not copied code or branding.
