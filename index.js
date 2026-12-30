const fs = require("node:fs/promises");
const { google } = require("googleapis");
const { submitBingUrls } = require("./src/bing");
const { loadSupabaseUrls } = require("./src/supabase");
const { parseUrls } = require("./src/urls");
const { submitUrls } = require("./src/submit");

async function main() {
  const inputPath = process.argv[2] || "urls.txt";
  const source = process.env.URL_SOURCE || "file";
  const provider = process.env.INDEXING_PROVIDER || "google";
  if (!["file", "supabase"].includes(source)) {
    throw new Error("URL_SOURCE must be file or supabase.");
  }
  if (!["google", "bing"].includes(provider)) {
    throw new Error("INDEXING_PROVIDER must be google or bing.");
  }

  const rawUrls =
    source === "supabase"
      ? await loadSupabaseUrls({
          supabaseUrl: process.env.SUPABASE_URL,
          apiKey: process.env.SUPABASE_KEY,
          table: process.env.SUPABASE_TABLE || "urls",
          column: process.env.SUPABASE_URL_COLUMN || "url",
          schema: process.env.SUPABASE_SCHEMA || "public",
        })
      : parseUrls(await fs.readFile(inputPath, "utf8"));
  const urls = source === "supabase" ? parseUrls(rawUrls.join("\n")) : rawUrls;
  if (urls.length === 0) {
    throw new Error(source === "supabase" ? "No URLs found in the Supabase table." : `No URLs found in ${inputPath}.`);
  }

  if (provider === "bing") {
    const apiKey = process.env.BING_WEBMASTER_API_KEY;
    const siteUrl = process.env.BING_SITE_URL;
    if (!apiKey) {
      throw new Error("Set BING_WEBMASTER_API_KEY in your environment; do not commit it.");
    }
    if (!siteUrl) {
      throw new Error("Set BING_SITE_URL to the site registered in Bing Webmaster Tools.");
    }

    const results = await submitBingUrls(urls, siteUrl, apiKey);
    for (const result of results) {
      if (result.success) {
        console.log(`Submitted to Bing: ${result.url}`);
      } else {
        console.error(`Failed to submit to Bing: ${result.url} - ${result.error}`);
      }
    }
    const successful = results.filter((result) => result.success).length;
    console.log(`Bing finished: ${successful}/${results.length} URL(s) submitted successfully.`);
    if (successful !== results.length) {
      process.exitCode = 1;
    }
    return;
  }

  const notificationType = process.env.URL_NOTIFICATION_TYPE || "URL_UPDATED";
  if (!["URL_UPDATED", "URL_DELETED"].includes(notificationType)) {
    throw new Error("URL_NOTIFICATION_TYPE must be URL_UPDATED or URL_DELETED.");
  }

  const credentialJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!credentialJson) {
    throw new Error(
      "Set GOOGLE_SERVICE_ACCOUNT_JSON to your service-account JSON. Do not commit the credential."
    );
  }

  let credentials;
  try {
    credentials = JSON.parse(credentialJson);
  } catch {
    throw new Error("GOOGLE_SERVICE_ACCOUNT_JSON is not valid JSON.");
  }

  if (credentials.type !== "service_account" || !credentials.client_email || !credentials.private_key) {
    throw new Error("The credential must be a complete Google service-account JSON object.");
  }

  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ["https://www.googleapis.com/auth/indexing"],
  });
  const indexing = google.indexing({ version: "v3", auth });
  const results = await submitUrls(indexing, urls, notificationType);
  const successful = results.filter((result) => result.success).length;
  console.log(`Finished: ${successful}/${results.length} URL(s) submitted successfully.`);

  if (successful !== results.length) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
