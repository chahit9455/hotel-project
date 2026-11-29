# Veloura Stay

Hotel reservation app with a React frontend, Express API, and MySQL persistence.

## Run locally

1. Install Node.js and packages with `npm install`.
2. Install and start MySQL, then create the database and tables with `mysql -u root -p < schema.sql`.
3. Copy `.env.example` to `.env` and set your MySQL credentials.
4. Run `npm run dev` to start both the API and frontend. Open the Vite URL (normally `http://localhost:5173`).

The development server proxies `/api` requests to the Express API at `127.0.0.1:3001`. Without `.env` or MySQL, the API stays online and returns a JSON setup error explaining what is missing. Production deployments should serve the frontend and API from the same origin over HTTPS, and set `NODE_ENV=production`.

The app has separate Welcome, Book, Rooms, and History pages. The former Location and Admin pages have been removed. The public History page finds reservations by mobile number; this is a convenience lookup, not identity verification, so anyone who knows a number may be able to view its booking history. History searches are rate-limited and responses are not cached.

Do not commit `.env` or use the example credentials in a public deployment.
