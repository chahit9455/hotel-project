const API_BASE_URL = import.meta.env.MODE === "development"
  ? ""
  : (import.meta.env.VITE_API_BASE_URL || "https://hotel-project-14rs.onrender.com").replace(/\/+$/, "");

export async function apiRequest(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      credentials: "same-origin",
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...options.headers,
      },
    });
  } catch {
    throw new Error("Could not reach the backend. Start it with `npm run dev:api` and check the API and PostgreSQL configuration.");
  }

  if (response.status === 204) return null;

  const contentType = response.headers.get("content-type") || "";
  const isJson = /(?:application\/json|[\w.-]+\+json)/i.test(contentType);
  if (!isJson) {
    throw new Error(
      `The API returned HTML instead of JSON (HTTP ${response.status}). The frontend is running without its API. Configure \`DATABASE_URL\`, then run \`npm run dev:api\` in a second terminal or \`npm run dev:full\`.`,
    );
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error("The API returned invalid JSON. Check the API server logs.");
  }
  if (!response.ok) {
    const error = new Error(data.error || "The request failed.");
    error.status = response.status;
    throw error;
  }
  return data;
}
