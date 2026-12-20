# NOVA Prospect AI — MVP

## Scope

- Search active French establishments through the public INSEE Sirene API v3.11.
- Only keep establishments with full public diffusion (`statutDiffusionEtablissement: O`). Partially disseminable records are excluded from this prospecting workflow.
- Detect likely official websites through Bing Web Search when configured.
- Display and export scan results in CSV.
- No email address enrichment, campaign creation, email sending, SMS or WhatsApp sending is implemented.

## Environment variables

- `INSEE_API_TOKEN`: OAuth access token (Bearer) for the open Sirene API subscription.
- `BING_SEARCH_API_KEY`: optional Bing Web Search key. Without it, website status is `not_checked`; the UI must not infer that an establishment has no website.

## Operational limits

- Maximum 25 establishments per scan.
- Website checks run with concurrency 4 and an 8-second timeout.
- The API route is restricted to OWNER, ADMIN and MANAGER roles.
- Every successful scan is persisted in PostgreSQL in `prospect_scans`, scoped to the active organization and attributed to the user who launched it.
- The dashboard restores the latest scan on reload and lets authorized users revisit the last 20 scans for their organization.
- Apply migration `0010_persist_prospect_scans.sql` before using the persisted scanner.

## Important interpretation

A missing result from a web search is not proof that a business has no website. The `not_found` state means no likely official website was identified in the configured search results and requires human verification before outreach.
