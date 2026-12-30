# Google Indexing API CLI

A small command-line tool that submits URLs from a text file to the Google Indexing API.

## Requirements

- Node.js 20 or newer
- A Google service account authorized for the Indexing API
- The service account added as an owner of the verified Search Console property

The Indexing API is intended for eligible pages with `JobPosting` or livestream `BroadcastEvent` structured data. Submission does not guarantee indexing. Google applies quotas; check the quota for your project in Google Cloud.

## Setup

1. Enable the Google Indexing API for your Google Cloud project and create a service-account JSON credential.
2. Add the service-account email as an owner of the verified property in Search Console.
3. Install dependencies with `npm install`.
4. Copy `urls.txt.example` to `urls.txt` and replace its example URLs with one eligible URL per line. Blank lines and lines beginning with `#` are ignored.
5. Set the credential as an environment variable. Do not commit the credential JSON:

   ```sh
   export GOOGLE_SERVICE_ACCOUNT_JSON="$(cat /secure/path/service-account.json)"
   ```

For GitHub Actions, add the JSON as a repository Actions secret named `GOOGLE_SERVICE_ACCOUNT_JSON`, then expose that secret to the workflow step through its `env` block. Never put the JSON in source code or a committed workflow file.

## Run

```sh
npm start
```

By default, the tool reads `urls.txt` and submits `URL_UPDATED` notifications sequentially. An alternate input file can be passed as the first argument. To request removal notifications, set `URL_NOTIFICATION_TYPE=URL_DELETED`.

The process reports each result and exits with a non-zero status if any URL fails. Run tests with `npm test`.
