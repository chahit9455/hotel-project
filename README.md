# Veloura Stay

Hotel reservation app with a React frontend, Express API, and PostgreSQL persistence.

## Run locally

1. Install Node.js and packages with `npm install`.
2. Create a PostgreSQL database with Neon and run `backend/schema.sql` in the Neon SQL Editor.
3. Copy `backend/.env.example` to `.env` in the project root and set `DATABASE_URL` to your Neon connection string.
4. Run `npm run dev` to start both the API and frontend. Open the Vite URL (normally `http://localhost:5173`).

The development server proxies `/api` requests to the Express API at `127.0.0.1:3001`. The API and its standalone Render configuration live in `backend/`. Without `DATABASE_URL` or a reachable PostgreSQL database, the API stays online and returns a JSON setup error explaining what is missing.

## Deploy on Render

Deploy the backend as a **Web Service** with the repository's **Root Directory** set to `backend`, **Build Command** `npm install`, and **Start Command** `npm start`. Add `DATABASE_URL` as a Render environment variable using the pooled PostgreSQL connection string from Neon. Set `CORS_ORIGIN` to the frontend's exact deployed origin (for example, `https://your-project.vercel.app`, without a trailing slash). The backend health check is `/api/health`.

Deploy the frontend on Vercel from the repository root using the Vite preset and `dist` as the output directory. In **Project Settings → Environment Variables**, add `VITE_API_BASE_URL` with the value `https://hotel-project-14rs.onrender.com` for Production (and Preview if needed). Redeploy after changing environment variables. Production builds default to the same API URL if this variable is omitted; local development continues using the Vite proxy.

The app has separate Welcome, Book, Rooms, and History pages. The former Location and Admin pages have been removed. The public History page finds reservations by mobile number; this is a convenience lookup, not identity verification, so anyone who knows a number may be able to view its booking history. History searches are rate-limited and responses are not cached.

Do not commit `.env` or use the example credentials in a public deployment.
