const { timingSafeEqual } = require("node:crypto");
const { google } = require("googleapis");
const { submitBingUrls } = require("../src/bing");
const { loadSupabaseUrls } = require("../src/supabase");
const { parseUrls } = require("../src/urls");

function isAuthorized(supplied, expected) {
  if (typeof supplied !== "string" || !expected) {
    return false;
  }
  const suppliedBuffer = Buffer.from(supplied);
  const expectedBuffer = Buffer.from(expected);
  return (
    suppliedBuffer.length === expectedBuffer.length &&
    timingSafeEqual(suppliedBuffer, expectedBuffer)
  );
}

function sendJson(res, status, body) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  return res.status(status).json(body);
}

async function submitGoogleUrls(urls, notificationType) {
  const credentialJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!credentialJson) {
    throw new Error("Google service-account credentials are not configured.");
  }

  let credentials;
  try {
    credentials = JSON.parse(credentialJson);
  } catch {
    throw new Error("Google service-account credentials are invalid.");
  }
  if (
    credentials.type !== "service_account" ||
    !credentials.client_email ||
    !credentials.private_key
  ) {
    throw new Error("Google service-account credentials are incomplete.");
  }

  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ["https://www.googleapis.com/auth/indexing"],
  });
  const indexing = google.indexing({ version: "v3", auth });
  const results = [];

  for (let offset = 0; offset < urls.length; offset += 5) {
    const batch = urls.slice(offset, offset + 5);
    const batchResults = await Promise.all(
      batch.map(async (url) => {
        try {
          await indexing.urlNotifications.publish({
            requestBody: { url, type: notificationType },
          });
          return { url, success: true };
        } catch {
          return { url, success: false, error: "Google submission failed." };
        }
      })
    );
    results.push(...batchResults);
  }
  return results;
}

async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return sendJson(res, 405, { error: "Use POST for submissions." });
  }

  const appPassword = process.env.APP_PASSWORD;
  const appUsername = process.env.APP_USERNAME;
  if (!appUsername) {
    return sendJson(res, 503, { error: "The dashboard username is not configured." });
  }
  if (!appPassword) {
    return sendJson(res, 503, { error: "The dashboard access password is not configured." });
  }
  if (
    !isAuthorized(req.headers["x-app-username"], appUsername) ||
    !isAuthorized(req.headers["x-app-password"], appPassword)
  ) {
    return sendJson(res, 401, { error: "Incorrect dashboard username or password." });
  }

  const body =
    typeof req.body === "string"
      ? (() => {
          try {
            return JSON.parse(req.body);
          } catch {
            return null;
          }
        })()
      : req.body;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return sendJson(res, 400, { error: "Request body must be a JSON object." });
  }

  const provider = body.provider || "google";
  const source = body.source || "manual";
  if (!["google", "bing"].includes(provider)) {
    return sendJson(res, 400, { error: "Provider must be google or bing." });
  }
  if (!["manual", "supabase"].includes(source)) {
    return sendJson(res, 400, { error: "Source must be manual or supabase." });
  }

  try {
    const rawUrls =
      source === "supabase"
        ? await loadSupabaseUrls({
            supabaseUrl: process.env.SUPABASE_URL,
            apiKey: process.env.SUPABASE_KEY,
            table: process.env.SUPABASE_TABLE || "urls",
            column: process.env.SUPABASE_URL_COLUMN || "url",
            schema: process.env.SUPABASE_SCHEMA || "public",
          })
        : typeof body.urls === "string"
          ? body.urls.split(/\r?\n/)
          : (() => {
              throw new Error("Enter URLs, one per line.");
            })();

    const urls = parseUrls(rawUrls.join("\n"));
    if (urls.length === 0) {
      return sendJson(res, 400, { error: "No URLs were provided." });
    }
    if (urls.length > 100) {
      return sendJson(res, 400, { error: "Submit no more than 100 URLs at a time." });
    }

    let results;
    if (provider === "bing") {
      if (!process.env.BING_WEBMASTER_API_KEY || !process.env.BING_SITE_URL) {
        return sendJson(res, 503, { error: "Bing credentials and site are not configured." });
      }
      results = await submitBingUrls(
        urls,
        process.env.BING_SITE_URL,
        process.env.BING_WEBMASTER_API_KEY
      );
    } else {
      const notificationType = body.notificationType || "URL_UPDATED";
      if (!["URL_UPDATED", "URL_DELETED"].includes(notificationType)) {
        return sendJson(res, 400, { error: "Google notification type is invalid." });
      }
      results = await submitGoogleUrls(urls, notificationType);
    }

    return sendJson(res, 200, {
      provider,
      source,
      submitted: results.filter((result) => result.success).length,
      total: results.length,
      results,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Submission failed.";
    return sendJson(res, 400, { error: message });
  }
}

module.exports = handler;
module.exports.isAuthorized = isAuthorized;
