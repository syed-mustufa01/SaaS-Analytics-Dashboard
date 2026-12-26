# Tessaly

A multi-tenant SaaS analytics dashboard. Organizations record orders, subscriptions and customers, and see revenue, MRR, churn, cohorts and reports. Tessaly itself is sold in three plans through Stripe, and a super admin runs the platform.

![Overview](docs/screenshots/overview.png)

| | |
|---|---|
| ![Revenue](docs/screenshots/revenue.png) | ![Dark mode](docs/screenshots/overview-dark.png) |
| ![Customers](docs/screenshots/customers.png) | ![Admin panel](docs/screenshots/admin.png) |

Tessaly and all people, companies and figures in it are made up.

## Try it

You need [Node.js](https://nodejs.org) 22.12 or newer. Nothing else.

```bash
npm run demo
```

The first start takes a few minutes. It installs the packages, builds the app, downloads its own MongoDB and adds a year of sample data. Then it prints the address, usually http://localhost:4000, and the password for these accounts:

| Role | Email |
|---|---|
| Organization admin | owner@halcyon.example |
| Analyst | analyst@halcyon.example |
| Viewer | viewer@halcyon.example |
| Super admin | superadmin@tessaly.example |
| Admin on the Starter plan | nora@papertrail.example |

Payments are simulated and no emails are sent. Links that would be in an email appear in the app instead.

`tessaly-demo.html`, which comes beside this project, is a version of the app in one file for looking around. It runs the same server code in the browser on an in-page database. To build it yourself: `npm run install:all && npm run build:demo`, then open `frontend/dist-demo/index.html`.

## Features

- **Accounts**: registration, email confirmation, password reset, "remember me", sessions that can be ended one by one, invitations.
- **Analytics**: overview with twelve figures, sales by day, product, category and country, revenue with MRR movement, churn, retention, cohorts, year comparison and a forecast. Any period is compared with the one before. [How each figure is calculated](docs/METRICS.md)
- **Records**: orders with several items, discounts and partial refunds, CSV import with a check before saving, customers, customer subscriptions, products, and a ledger of all payments.
- **Reports**: ten types, on screen and as PDF and CSV.
- **Team**: organization admin, analyst and viewer. Enterprise organizations can change what analysts and viewers may do.
- **Billing**: Starter $19, Professional $49 and Enterprise $99 a month, or yearly. Checkout, plan changes, cancellation, invoices as PDF, and Stripe's customer portal.
- **Admin panel**: organizations, users, plans and prices, subscriptions, payments, announcements, audit log, system health and platform settings.
- **Everywhere**: search with Ctrl K, notifications, light and dark, phone to wide screen, usable with the keyboard.

What a plan contains is checked by the API. The app only shows it.

| | Starter | Professional | Enterprise |
|---|---|---|---|
| Team members | 1 | 5 | Unlimited |
| Customers | 500 | 10,000 | Unlimited |
| Products | 25 | 250 | Unlimited |
| Overview, sales, standard reports, CSV | Yes | Yes | Yes |
| Revenue, MRR and cohorts, custom reports, PDF, more filters | | Yes | Yes |
| Custom permissions, activity log, data export | | | Yes |

Super admins can change prices, limits and features in the admin panel.

## Work on it

With Docker for the database:

```bash
npm run setup              # writes .env files with random secrets
npm run install:all
docker compose up -d db
npm run seed               # prints the demo accounts and their password
npm run dev
```

Open http://localhost:5173. The API runs on port 4000, with its documentation at http://localhost:4000/api/docs.

For your own MongoDB, change `MONGODB_URI` in `backend/.env`. It must be a replica set, because orders and their payments are saved in one transaction. MongoDB Atlas always is one.

To delete everything and add the sample data again, run `npm run seed -- --reset` inside `backend/`.

### The whole app in Docker

```bash
npm run setup
docker compose up --build -d
docker compose run --rm seed
```

Open http://localhost:8080.

### Commands

| Command | What it does |
|---|---|
| `npm run verify` | Linting, type checks, backend and frontend tests, production builds |
| `npm run test:e2e` | Browser tests on the production build. Once before: `npx playwright install chromium-headless-shell` in `frontend/` |
| `npm run build` | Production builds in `backend/dist` and `frontend/dist` |
| `npm --prefix backend run openapi` | Writes `docs/openapi.json` again |
| `ADMIN_EMAIL=... npm --prefix backend run admin:create` | Creates the first super admin on a new server |

The tests need a MongoDB replica set in `TEST_MONGODB_URI`. When it is empty, the backend tests download a temporary one. [More about the tests](docs/TESTING.md)

## How it is built

```
backend/     Express 5, Mongoose, Zod, Stripe
  src/routes       one list of all endpoints with their access rules
  src/services     the business rules and the aggregation pipelines
  src/models       collections and indexes
frontend/    React 19, Vite, Tailwind CSS, shadcn/ui components, TanStack Query, Recharts
  src/pages        one file per page, loaded when it is opened
  demo/            the version that runs in one HTML file
docs/        metrics, Stripe, deployment, tests, openapi.json
scripts/     demo, setup and dev
```

- **One list of endpoints** drives the routes, the access checks, the input validation and the API documentation, so they cannot drift apart. An endpoint that names no access rule does not compile.
- **Tenants** share the database. The organization always comes from the signed-in membership, never from the request, and is the first field of the indexes.
- **Money** is stored in whole cents. An order, its charge and its refunds are written in one transaction.
- **Sessions**: a 15-minute access token and a refresh token that changes with each use, both in HttpOnly cookies. A refresh token that is used twice ends the session.

Settings are explained in [`backend/.env.example`](backend/.env.example). The API is described in [`docs/openapi.json`](docs/openapi.json) and at `/api/docs`.

## Deploy it

[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) covers MongoDB Atlas, Render or Railway, and Vercel. [docs/STRIPE.md](docs/STRIPE.md) covers Stripe test mode. Live Stripe keys are refused.

## Known limits

- Stripe was checked against Stripe's mock server and with signed test events, not with a real test account.
- Sending email, the Docker images and the deployment steps have not been tried.
- Registration says when an email address already has an account. This is a common trade-off, limited by rate limits.
- Login limits are counted in the memory of one server.
- PDFs show Latin letters only. Other scripts appear as question marks there, but not in the app or in CSV files.
- Currencies are not converted, and tax is not calculated.
- The legal pages are templates.

## License

[MIT](LICENSE)
