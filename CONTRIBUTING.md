# Contributing

1. Read `CLAUDE.md` for the invariants (no client-side ML, no mocked responses, no skipped tests, no TypeScript `any`).
2. Change code, then run `./scripts/verify_all.sh` (set `KS_SKIP_RETRAIN=1` to reuse trained models). It must exit 0.
3. Regulatory or schema changes go through `RESEARCH_BRIEF.md` with a source and a status.
4. Keep synthetic results labelled as synthetic.
