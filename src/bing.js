const BING_API_BASE_URL = "https://ssl.bing.com/webmaster/api.svc/json";

async function submitBingUrls(urls, siteUrl, apiKey, fetchImpl = fetch) {
  let parsedSiteUrl;
  try {
    parsedSiteUrl = new URL(siteUrl);
  } catch {
    throw new Error("BING_SITE_URL must be an absolute HTTP(S) URL.");
  }
  if (!["http:", "https:"].includes(parsedSiteUrl.protocol)) {
    throw new Error("BING_SITE_URL must be an absolute HTTP(S) URL.");
  }

  const endpoint = new URL(`${BING_API_BASE_URL}/SubmitUrlBatch`);
  endpoint.searchParams.set("apikey", apiKey);

  let response;
  try {
    response = await fetchImpl(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ siteUrl: parsedSiteUrl.toString(), urlList: urls }),
    });
  } catch {
    return urls.map((url) => ({
      url,
      success: false,
      error: "Bing Webmaster API request failed.",
    }));
  }

  if (!response.ok) {
    return urls.map((url) => ({
      url,
      success: false,
      error: `Bing Webmaster API returned HTTP ${response.status}.`,
    }));
  }

  return urls.map((url) => ({ url, success: true }));
}

module.exports = { submitBingUrls };
