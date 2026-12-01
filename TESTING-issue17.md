# Testing: Coursera Courses and Certifications (Issue #17)

**Tested by:** Megha Ranjani Saravanan
**Date tested:** November 30, 2026
**Branch tested:** issue-17-coursera
**How to run:** `npm install`, `npm run db:migrate`, `npm run db:seed`, then `npm run dev:api` and `npm run dev`, then open http://localhost:8443/

## Acceptance Criteria

| # | Acceptance criterion | Steps | Expected | Result |
|---|---|---|---|---|
| 1 | View recommendations tied to skills | Open Roadmap, look at "Recommended learning" | Cards shown for skills marked Needs activity/Planned | Pass |
| 2 | Card shows title, provider, description, skills | Inspect a card | All four visible | Pass |
| 3 | Link opens Coursera | Click "View on Coursera" | New tab opens the Coursera page | Pass |
| 4 | Add to roadmap | Click "Add to roadmap" | Toast appears, Course activity shows on roadmap, button reads "On roadmap" | Pass |
| 5 | Persists | Refresh page; restart `dev:api` and reload | Activity still on roadmap | Pass |
| 6 | Duplicate feedback | POST an already-added resource ID to `/api/roadmap/resources` | 409 "already on your roadmap" | Pass |
| 7 | Failure feedback | POST `{"resourceId":"not-a-uuid"}` | 400 with error message | Pass |
| 8 | Unknown resource | POST a valid UUID that does not exist | 404 | Pass |

## Evidence

### 1-2. Recommendations display title, provider, description, and skills
![Recommended learning panel](docs/issue-17/recommendations.png)

### 4. Add to roadmap
Clicked "Add to roadmap" on the Meta Front-End Developer Certificate. It appeared on the roadmap and the button changed to "On roadmap".

![Certificate added to roadmap](docs/issue-17/added-to-roadmap.png)

### 5. Persistence
Stopped and restarted `dev:api`, reloaded the page, and the added activity was still on the roadmap.

![Activity still present after restart](docs/issue-17/persistence.png)

### 6-8. Error handling
An invalid ID returns 400, a duplicate returns 409, and an unknown resource returns 404:

![400 response](docs/issue-17/curl-400.png)

![409 response](docs/issue-17/curl-409.png)

![404 response](docs/issue-17/curl-404.png)

## Other Behavior Observed

- Adding a resource shows a toast confirming it was added.
- Resources already on the roadmap show a disabled "On roadmap" button, so the duplicate is prevented in the UI as well as on the server.
- The add endpoint accepts only a resource ID. The user comes from the server-side context, never from the request body.

## Known Limitations

- Resources come from a hard-coded seed list, not a live Coursera data source (listed as a future enhancement in the issue).
- The endpoint uses the demo-user context until authenticated, user-scoped authorization is merged.