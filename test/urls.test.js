const test = require("node:test");
const assert = require("node:assert/strict");
const { parseUrls } = require("../src/urls");
const { submitUrls } = require("../src/submit");

test("parses URLs while ignoring blank lines, comments, and duplicates", () => {
  assert.deepEqual(
    parseUrls(
      "# eligible pages\nhttps://example.com/a\n\nhttps://example.com/a\nhttp://example.com/b\n"
    ),
    ["https://example.com/a", "http://example.com/b"]
  );
});

test("rejects malformed or non-HTTP URLs with a line number", () => {
  assert.throws(() => parseUrls("https://example.com\nftp://example.com/file"), /line 2/);
  assert.throws(() => parseUrls("not-a-url"), /line 1/);
});

test("submits all URLs and records individual API failures", async () => {
  const calls = [];
  const indexing = {
    urlNotifications: {
      publish: async ({ requestBody }) => {
        calls.push(requestBody);
        if (requestBody.url.endsWith("/bad")) {
          throw new Error("quota exceeded");
        }
        return { data: { url: requestBody.url } };
      },
    },
  };
  const results = await submitUrls(
    indexing,
    ["https://example.com/good", "https://example.com/bad"]
  );

  assert.equal(calls.length, 2);
  assert.equal(calls[0].type, "URL_UPDATED");
  assert.deepEqual(
    results.map(({ success }) => success),
    [true, false]
  );
});
