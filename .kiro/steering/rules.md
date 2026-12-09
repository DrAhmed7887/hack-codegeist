# RecallRouter rules — binding for every agent
- No invented metrics; every number comes from a committed eval/results/*.json.
- Data: openFDA device recalls (public domain, US gov; disclaimer: do not rely on for medical decisions) + a seeded synthetic hospital asset inventory derived from real recalled product names. No PHI, no real hospital data.
- Public claims only from CLAIMS.md.
- rules/match_rules.json holds the matching/priority rules (signed 2026-12-09 by the clinical lead: priority follows the FDA recall classification, not device class). Never edit it.
- The app never closes, retires or quarantines a device by itself: it drafts Jira work orders; a named biomed engineer approves. Human hold always on screen.
- Forge: Node 22 runtime, @forge/api, scheduledTrigger (max 5/app, ≥5 min), Jira issues, rovo:agent explains matches. No Forge LLM calls (no credits).
