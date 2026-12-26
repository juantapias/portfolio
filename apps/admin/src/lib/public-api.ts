/** Orígenes que pueden llamar a los endpoints públicos (/api/public/*) */
export const ALLOWED_ORIGINS = (process.env.LEADS_ALLOWED_ORIGINS ?? "https://juantapias.dev,http://localhost:4321")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

export function cors(origin: string | null) {
  const headers: Record<string, string> = { Vary: "Origin" };
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type";
  }
  return headers;
}
