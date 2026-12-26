# Deployment

The web app goes to Vercel, the API to Render or Railway, and the data to MongoDB Atlas. The browser only talks to the Vercel address, which forwards `/api` to the API. The session cookies are therefore first-party.

These steps have not been tried on the real services. Check the prices of each service before you choose a plan.

## 1. MongoDB Atlas

1. Create a cluster. Every Atlas cluster is a replica set, which Tessaly needs for transactions.
2. Under *Database Access*, add a user with a generated password and the role *readWrite* for the database `tessaly`.
3. Under *Network Access*, allow the outgoing addresses of your API host. Free hosts often have none of their own, and then only `0.0.0.0/0` works. The password is the protection in that case, so make it long.
4. Copy the connection string and add the database name: `mongodb+srv://USER:PASSWORD@CLUSTER.mongodb.net/tessaly?retryWrites=true&w=majority`

Indexes, roles, plans and settings are created when the API starts.

## 2. The API on Render

1. Push the project to a GitHub repository. In Render choose *New → Blueprint* and select it. `render.yaml` describes the service.
2. Fill in the values it asks for. `APP_URL` is the Vercel address from step 3. You can correct it later.
3. Open `https://YOUR-API-HOST/api/health`. It answers `{"status":"ok"}`.

**Railway instead:** create a service from the repository, set the root directory to `backend`, and add the same variables. Railway finds the Dockerfile there.

Without SMTP settings no emails are sent, and new people cannot confirm their address. Any SMTP provider works.

## 3. The web app on Vercel

1. In `frontend/vercel.json`, replace `YOUR-API-HOST` with the address of the API.
2. Import the repository in Vercel, and set the root directory to `frontend`.
3. Set `APP_URL` of the API to the Vercel address, and restart the API.

## 4. The first super admin

Run this once on your computer, with the connection string from Atlas:

```bash
cd backend
MONGODB_URI="mongodb+srv://..." JWT_ACCESS_SECRET="any-32-characters-are-enough-here" ADMIN_EMAIL=you@example.com npm run admin:create
```

It prints a password once. The demo data is not for a server, and the seed refuses to run with `NODE_ENV=production`.

## 5. Stripe

Follow [STRIPE.md](STRIPE.md) with a webhook endpoint for the address of your API. Only test mode is accepted.

## Before real customers

- `NODE_ENV=production` is set (the Dockerfile does it), and `JWT_ACCESS_SECRET` is random and only there.
- `TRUST_PROXY` matches the number of proxies: 2 with Vercel in front of Render, 1 without Vercel. A wrong number makes the login limits count the wrong addresses.
- Atlas backups are on, and you have tried to restore one.
- The privacy policy and the terms in the app are templates. Have them checked.
- Login limits are kept in the memory of one server. With several, add a shared store such as Redis for `express-rate-limit`.
- The hourly jobs (ending trials, renewal notices) run inside the API. They are safe to run on several servers.
