async function submitUrls(indexing, urls, type = "URL_UPDATED") {
  const results = [];

  for (const url of urls) {
    try {
      const response = await indexing.urlNotifications.publish({
        requestBody: { url, type },
      });
      results.push({ url, success: true, response: response.data });
      console.log(`Submitted: ${url}`);
    } catch (error) {
      results.push({ url, success: false, error: error.message });
      console.error(`Failed: ${url} - ${error.message}`);
    }
  }

  return results;
}

module.exports = { submitUrls };
