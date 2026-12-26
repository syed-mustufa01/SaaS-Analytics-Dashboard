# Testing

The backend tests run on a real MongoDB. Nothing in the database is mocked. Each test file has its own database, whose name starts with `tessaly_test_`.

| Suite | Command | Tests |
|---|---|---|
| Backend (Vitest, Supertest) | `npm --prefix backend test` | 84 |
| Frontend (Vitest, Testing Library) | `npm --prefix frontend test` | 33 |
| Browser, on the production build (Playwright) | `npm run test:e2e` | 27 |

All of them, together with linting, type checks and both production builds, passed on 26 December 2026 with Node.js 22 on Linux and Chromium.

## What is covered

- **Accounts**: registration, confirmation, login, wrong passwords, refresh token rotation and reuse, reset links that work once, suspended accounts, invitations.
- **Permissions and tenants**: each role against the endpoints, and records of one organization requested, changed and linked by another.
- **Plans**: features and limits of each plan, trials that end, changes to a smaller plan.
- **Metrics**: figures compared with small sets of records worked out by hand, time zones, periods without data, refunds, returning customers.
- **Orders**: totals, discounts, partial and full refunds, CSV import with mistakes in it.
- **Stripe**: signed webhooks, wrong signatures, repeated events and events in the wrong order.
- **In the browser**: registration to first order, password reset, invitations, checkout, downloads, filters, the admin panel, accessibility checks with axe, and page widths from phone to desktop.

## What is not covered

- Safari, Firefox and real phones. Phone sizes were tested in Chromium.
- A real Stripe test account, a real SMTP server, and a deployment.
- Load tests, and a check with a screen reader.
