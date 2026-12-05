# CareerPath

CareerPath is a university-focused job board and career-planning app for undergraduate students. Students can explore partner opportunities, compare roles against their skills, save jobs, and plan activities toward their career goals.

## Install

Install [Node.js](https://nodejs.org/) and npm, then install the project dependencies from the repository root:

```bash
npm install
```

## Run locally

Configure the API and start both services in separate terminals. Copy `.env.example` to `.env.local`, then set the pooled `DATABASE_URL` and direct `DATABASE_URL_UNPOOLED` values from Neon, the API's `AUTH0_ISSUER_BASE_URL` and `AUTH0_AUDIENCE`, and the SPA's `VITE_AUTH0_DOMAIN` and `VITE_AUTH0_CLIENT_ID` from Auth0. Allow the application origin in Auth0's callback, logout, and web-origin settings. Keep `.env.local` private and untracked.

```bash
npm run dev:api
```

In another terminal:

```bash
npm run dev
```

Open the local URL printed by Vite (the configured default is `http://localhost:8443`; set `PORT` to use a different port). Vite proxies `/api` requests to the Node API on `127.0.0.1:3001`.

The API reads `.env.local` itself. Prisma commands also load that file and use `DATABASE_URL_UNPOOLED` for migrations:

```bash
npm run db:generate
npm run db:migrate
npm run db:seed
```

These database commands modify the selected database. Use them only when you intend to generate the client, apply migrations, or load the synthetic demo data.

## Local PostgreSQL database

The Prisma schema and initial migration define the PostgreSQL data model. To create a local development/demo database, install PostgreSQL (including `psql` and `createdb`), create a database, and apply the migration and synthetic seed data from the repository root in PowerShell:

```powershell
createdb careerpath_dev
$env:DATABASE_URL = "postgresql://postgres:<password>@localhost:5432/careerpath_dev"
psql $env:DATABASE_URL -v ON_ERROR_STOP=1 -f prisma\migrations\20261110154000_initial_schema\migration.sql
psql $env:DATABASE_URL -v ON_ERROR_STOP=1 -f prisma\seed.sql
```

Replace `<password>` with the password configured for your local PostgreSQL role. The migration is intended to run once on a new database; the seed can be run repeatedly. The seed contains fictional students, careers, courses, employers, and job listings. It covers job matching, saved jobs, roadmap progress, completed courses, class-name review (recognized and unrecognized rows), and a failed import. Seed accounts use `@example.test` addresses and have no local passwords; they are not linked to Auth0 accounts.

The seeded Cybersecurity Analyst Intern listing has five required skills. Maya starts with Python in her profile and Networking as a not-started roadmap activity, so her match is 20%. Completing that activity gives her Networking and raises the match to 40%. These database records are for development and demonstration only.

## Neon connection

The app is linked to the Neon project [`green-flower-30510503`](https://console.neon.tech/app/projects/green-flower-30510503/). Its `production` branch has the initial Prisma migration applied and the synthetic demo seed loaded. `DATABASE_URL` is the pooled connection for API queries, and `DATABASE_URL_UNPOOLED` is the direct connection for Prisma migrations. Keep both values private; never commit them or expose them through a `VITE_` variable.

CareerPath opens directly to the dashboard in guest/demo mode. The profile area lets visitors switch between the existing Maya Thompson and Jordan Lee demo profiles; their seeded records are read through the allowlisted, read-only `/api/demo/:demoStudentId` endpoint. Guest interactions are kept in client-side demo state and never write to personal-data endpoints.

The React Auth0 SDK provides Sign In and Logout in the profile area. Sign In uses Universal Login; personal-data requests use an access token for `https://api.careerpath.local` with the `openid profile email` scopes. The API requires a bearer token on every personal-data endpoint and validates its signature against Auth0 JWKS, issuer, audience, expiration, and RS256 signing algorithm. `GET /api/health` remains public. Personal records are resolved only by the verified Auth0 subject; new accounts require a verified email returned by Auth0 UserInfo and begin without seeded demo data. Email is never used to link an existing account: conflicts with existing or seeded users fail closed. Logging out clears authenticated application state and returns to the guest dashboard. The additive `20261129225200_add_auth0_subject` migration must be applied through the normal approved deployment process before new accounts can be provisioned; it does not backfill or alter existing records. Protected endpoints remain unavailable in development when Auth0 is not configured, and the API refuses to start in production without Auth0 configuration.

The API persists job saves, profile skills, roadmap activity changes, and completed course names with their catalog-linked skills. Course extraction accepts UTF-8 CSV files and PDF transcripts up to 10 MB and 30 pages. PDFs are processed locally; scanned pages use English OCR. The uploaded file is discarded after parsing. Grades are evaluated transiently to decide whether a row is completed coursework; transcript grades, course codes/sections, institution, credits, term, raw text, and filename are not returned or stored with a student's course record. Only explicitly confirmed class names and catalog skill relationships are persisted. Canonical course codes remain in the shared course catalog for matching. A confirmed course creates a generic completed **Transfer credit** roadmap activity when the student has a roadmap. Classes without a catalog match are saved by name and have no inferred skills.

The course import API uses `POST /api/profile/course-imports` with a multipart `file` field, then `POST /api/profile/course-imports/:importId/confirm` with the reviewed course IDs and class-name corrections. Both endpoints require Auth0 authentication, which is checked before upload parsing. The response and `GET /api/bootstrap` expose only class names, skills, and workflow status. PDF parsing recognizes transcript rows containing a course name and grade, with optional course code, credits, and term; these values stay in request memory, and the grade is used only to filter for completed courses. DOC and DOCX uploads are not supported. Apply the `20261121150000_course_data_minimization` migration before running the updated API; it removes previously stored transcript details, linked course-upload document metadata, and course-related roadmap text. The API listens on loopback by default and refuses to start in production when Auth0 configuration is missing.

## Implemented feature: interactive career roadmap

The roadmap lets students add and remove activities, track them from **Not started** through **In progress** to **Completed**, and view progress toward their goal. Skill coverage distinguishes skills already in a profile, completed through the roadmap, planned in an activity, or still needing an activity. Job match percentages update when profile skills or completed roadmap skills change. Missing skills on a job can also be added to the roadmap.

## Test the feature

Run the focused automated tests with:

```bash
npm test
```

To check the roadmap integration manually:

1. Start the API and frontend as described above, then open **Explore jobs**.
2. Open a job and note its match percentage and missing skills.
3. Use **Add** beside a missing skill, then open **My roadmap**. Expand upcoming activities if needed and open the new skill activity.
4. Mark it **In progress** and check that the skill is shown as planned in the roadmap’s skill coverage. Open it again and mark it **Completed**; the coverage should update and the job match should increase.
5. Remove the completed activity and confirm the roadmap and skill coverage update. The job match should decrease if the skill is not also in your profile.
6. Refresh the page and verify the saved jobs, profile skills, and roadmap changes are still present.
7. In **My profile**, upload a UTF-8 CSV with a `Course Name` or `Course` column and a `Grade` column, or upload a PDF transcript. Review the extracted class names and catalog skills, correct or remove entries, and confirm the remaining courses. Confirm that class names and matched skills appear in the profile and as generic transfer-credit roadmap activities, without grades or section details. Upload the same course again to verify that it is skipped as a duplicate.
8. Run the production build as a separate check:

   ```bash
   npm run build
   ```
