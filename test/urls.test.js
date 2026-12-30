const test = require("node:test");
const assert = require("node:assert/strict");
const { submitBingUrls } = require("../src/bing");
const { loadSupabaseUrls } = require("../src/supabase");
const { parseUrls } = require("../src/urls");
const { submitUrls } = require("../src/submit");
const webHandler = require("../api/submit");
const loginHandler = require("../api/login");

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

test("sends Bing batch submissions with the supplied site and API key", async () => {
  let requestUrl;
  let request;
  const results = await submitBingUrls(
    ["https://example.com/a", "https://example.com/b"],
    "https://example.com/",
    "test-bing-key",
    async (url, options) => {
      requestUrl = new URL(url);
      request = options;
      return { ok: true, status: 200 };
    }
  );

  assert.equal(requestUrl.pathname, "/webmaster/api.svc/json/SubmitUrlBatch");
  assert.equal(requestUrl.searchParams.get("apikey"), "test-bing-key");
  assert.deepEqual(JSON.parse(request.body), {
    siteUrl: "https://example.com/",
    urlList: ["https://example.com/a", "https://example.com/b"],
  });
  assert.deepEqual(
    results.map(({ success }) => success),
    [true, true]
  );
});

test("does not include the Bing API key in failed request results", async () => {
  const results = await submitBingUrls(
    ["https://example.com/a"],
    "https://example.com/",
    "test-bing-key",
    async () => {
      throw new Error("request failed");
    }
  );

  assert.equal(results[0].success, false);
  assert.doesNotMatch(results[0].error, /test-bing-key/);
});

test("loads the configured URL column from Supabase with a read-only key", async () => {
  let requestUrl;
  let request;
  const urls = await loadSupabaseUrls({
    supabaseUrl: "https://project.supabase.co",
    apiKey: "test-supabase-key",
    table: "submitted_pages",
    column: "page_url",
    schema: "content",
    fetchImpl: async (url, options) => {
      requestUrl = new URL(url);
      request = options;
      return {
        ok: true,
        json: async () => [{ page_url: "https://example.com/a" }],
      };
    },
  });

  assert.equal(requestUrl.pathname, "/rest/v1/submitted_pages");
  assert.equal(requestUrl.searchParams.get("select"), "page_url");
  assert.equal(request.headers.apikey, "test-supabase-key");
  assert.equal(request.headers["Accept-Profile"], "content");
  assert.deepEqual(urls, ["https://example.com/a"]);
});

test("rejects unsafe Supabase table identifiers and hides key on network errors", async () => {
  await assert.rejects(
    () =>
      loadSupabaseUrls({
        supabaseUrl: "https://project.supabase.co",
        apiKey: "test-supabase-key",
        table: "urls?select=*",
      }),
    /simple table or column name/
  );
  await assert.rejects(
    () =>
      loadSupabaseUrls({
        supabaseUrl: "https://project.supabase.co",
        apiKey: "test-supabase-key",
        fetchImpl: async () => {
          throw new Error("failed for test-supabase-key");
        },
      }),
    (error) => {
      assert.equal(error.message, "Supabase URL request failed.");
      assert.doesNotMatch(error.message, /test-supabase-key/);
      return true;
    }
  );
});

test("protects the hosted submission endpoint with dashboard credentials", async () => {
  const originalUsername = process.env.APP_USERNAME;
  const originalPassword = process.env.APP_PASSWORD;
  process.env.APP_USERNAME = "dashboard-user";
  process.env.APP_PASSWORD = "strong-dashboard-password";
  const response = {
    headers: {},
    setHeader(name, value) {
      this.headers[name] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };

  try {
    await webHandler(
      {
        method: "POST",
        headers: { "x-app-username": "wrong", "x-app-password": "wrong" },
        body: {},
      },
      response
    );
    assert.equal(response.statusCode, 401);
    assert.deepEqual(response.body, { error: "Incorrect dashboard username or password." });
    assert.equal(response.headers["Cache-Control"], "no-store");
  } finally {
    if (originalUsername === undefined) {
      delete process.env.APP_USERNAME;
    } else {
      process.env.APP_USERNAME = originalUsername;
    }
    if (originalPassword === undefined) {
      delete process.env.APP_PASSWORD;
    } else {
      process.env.APP_PASSWORD = originalPassword;
    }
  }
});

test("validates dashboard username and password through the login endpoint", async () => {
  const originalUsername = process.env.APP_USERNAME;
  const originalPassword = process.env.APP_PASSWORD;
  process.env.APP_USERNAME = "dashboard-user";
  process.env.APP_PASSWORD = "strong-dashboard-password";
  const response = {
    headers: {},
    setHeader(name, value) {
      this.headers[name] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };

  try {
    await loginHandler(
      {
        method: "POST",
        headers: {
          "x-app-username": "dashboard-user",
          "x-app-password": "strong-dashboard-password",
        },
      },
      response
    );
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.body, { authenticated: true });
  } finally {
    if (originalUsername === undefined) {
      delete process.env.APP_USERNAME;
    } else {
      process.env.APP_USERNAME = originalUsername;
    }
    if (originalPassword === undefined) {
      delete process.env.APP_PASSWORD;
    } else {
      process.env.APP_PASSWORD = originalPassword;
    }
  }
});
