# Veloura Stay

Hotel reservation app with a React frontend, Express API, and MySQL persistence.

## Run locally

1. Install Node.js and packages with `npm install`.
2. Install and start MySQL, then create the database and tables with `mysql -u root -p < backend/schema.sql`.
3. Copy `backend/.env.example` to `.env` in the project root and set your MySQL credentials.
4. Run `npm run dev` to start both the API and frontend. Open the Vite URL (normally `http://localhost:5173`).

The development server proxies `/api` requests to the Express API at `127.0.0.1:3001`. The API and its standalone Render configuration live in `backend/`. Without `.env` or MySQL, the API stays online and returns a JSON setup error explaining what is missing.

## Deploy on Render

Deploy the backend as a **Web Service** with the repository's **Root Directory** set to `backend`, **Build Command** `npm install`, and **Start Command** `npm start`. Add `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME` as Render environment variables for a reachable MySQL database. Set `CORS_ORIGIN` to the frontend's full Render URL (for example, `https://your-site.onrender.com`). The backend health check is `/api/health`.

Deploy the frontend as a **Static Site** from the repository root with **Build Command** `npm install && npm run build` and **Publish Directory** `dist`. Set the frontend build environment variable `VITE_API_BASE_URL` to the backend's full Render URL (without a trailing slash). Add a rewrite rule `/*` to `/` so app routes work on refresh, and keep `CORS_ORIGIN` in sync with the frontend's deployed origin.

The app has separate Welcome, Book, Rooms, and History pages. The former Location and Admin pages have been removed. The public History page finds reservations by mobile number; this is a convenience lookup, not identity verification, so anyone who knows a number may be able to view its booking history. History searches are rate-limited and responses are not cached.

Do not commit `.env` or use the example credentials in a public deployment.
