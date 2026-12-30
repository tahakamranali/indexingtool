function assertIdentifier(value, label) {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(value)) {
    throw new Error(`${label} must be a simple table or column name.`);
  }
}

async function loadSupabaseUrls({
  supabaseUrl,
  apiKey,
  table = "urls",
  column = "url",
  schema = "public",
  fetchImpl = fetch,
}) {
  if (!supabaseUrl) {
    throw new Error("Set SUPABASE_URL to your project's URL.");
  }
  if (!apiKey) {
    throw new Error("Set SUPABASE_KEY to a key with read access to the URL table.");
  }
  assertIdentifier(table, "SUPABASE_TABLE");
  assertIdentifier(column, "SUPABASE_URL_COLUMN");
  assertIdentifier(schema, "SUPABASE_SCHEMA");

  let baseUrl;
  try {
    baseUrl = new URL(supabaseUrl);
  } catch {
    throw new Error("SUPABASE_URL must be an absolute HTTPS URL.");
  }
  if (baseUrl.protocol !== "https:") {
    throw new Error("SUPABASE_URL must be an absolute HTTPS URL.");
  }

  const endpoint = new URL(`/rest/v1/${encodeURIComponent(table)}`, baseUrl);
  endpoint.searchParams.set("select", column);

  let response;
  try {
    response = await fetchImpl(endpoint, {
      headers: {
        apikey: apiKey,
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
        "Accept-Profile": schema,
      },
    });
  } catch {
    throw new Error("Supabase URL request failed.");
  }
  if (!response.ok) {
    throw new Error(`Supabase returned HTTP ${response.status} while loading URLs.`);
  }

  let rows;
  try {
    rows = await response.json();
  } catch {
    throw new Error("Supabase returned invalid JSON while loading URLs.");
  }
  if (
    !Array.isArray(rows) ||
    rows.some((row) => row === null || typeof row !== "object" || typeof row[column] !== "string")
  ) {
    throw new Error(`Supabase response must be an array of rows with a string "${column}" field.`);
  }

  return rows.map((row) => row[column]);
}

module.exports = { loadSupabaseUrls };
