# Google and Bing URL Submission CLI

A command-line tool that submits URLs from a text file to Google Indexing API or Bing Webmaster Tools.

## Requirements

- Node.js 20 or newer

Submission does not guarantee indexing. Google Indexing API is intended for eligible pages with `JobPosting` or livestream `BroadcastEvent` structured data. Check the current quotas for each provider in its console.

## Google setup

1. Enable the Google Indexing API for your Google Cloud project and create a service-account JSON credential.
2. Add the service-account email as an owner of the verified property in Search Console.
3. Install dependencies with `npm install`.
4. Copy `urls.txt.example` to `urls.txt` and replace its example URLs with one eligible URL per line. Blank lines and lines beginning with `#` are ignored.
5. Set the credential as an environment variable. Do not commit the credential JSON:

   ```sh
   export GOOGLE_SERVICE_ACCOUNT_JSON="$(cat /secure/path/service-account.json)"
   ```

## Bing setup

1. In Bing Webmaster Tools, open **Settings → API Access** and create your own API key. Never reuse a key from another repository or user.
2. Make sure your site is registered in Bing Webmaster Tools.
3. Set the key and registered site URL as environment variables:

   ```sh
   export BING_WEBMASTER_API_KEY="your-own-key"
   export BING_SITE_URL="https://example.com/"
   ```

The Bing key is sent to Bing's HTTPS API and is never printed by this tool. For GitHub Actions, store it as a repository secret named `BING_WEBMASTER_API_KEY`; do not place it in source code or a committed workflow file.

## URL input

Copy `urls.txt.example` to `urls.txt` and replace its example URLs, one per line. Blank lines and lines beginning with `#` are ignored.

To load URLs from Supabase instead, create a table with a text URL column (defaults: table `urls`, column `url`), then configure:

```sh
export URL_SOURCE=supabase
export SUPABASE_URL="https://your-project.supabase.co"
export SUPABASE_KEY="your-read-only-key"
```

Optional settings are `SUPABASE_TABLE`, `SUPABASE_URL_COLUMN`, and `SUPABASE_SCHEMA` (defaults to `public`). Use a key that has only the required read access through Row Level Security; do not use or expose a `service_role` key. For GitHub Actions, keep `SUPABASE_KEY` in repository Actions secrets.

## Run

```sh
npm start
```

Google is the default provider. To submit to Bing, set `INDEXING_PROVIDER=bing`. For example, with URLs loaded from Supabase:

```sh
URL_SOURCE=supabase INDEXING_PROVIDER=bing npm start
```

An alternate input file can be passed as the first argument. Google submits `URL_UPDATED` notifications by default; set `URL_NOTIFICATION_TYPE=URL_DELETED` for removal notifications.

The process reports each result and exits with a non-zero status if submission fails. Run tests with `npm test`.

## Hosted web dashboard (Vercel)

This repository includes a password-protected web dashboard. Import the repository into Vercel and add these environment variables in **Project Settings → Environment Variables**:

- `APP_USERNAME`: the username for dashboard sign-in
- `APP_PASSWORD`: a strong, unique password for the dashboard
- `GOOGLE_SERVICE_ACCOUNT_JSON`: required for Google submissions
- `BING_WEBMASTER_API_KEY` and `BING_SITE_URL`: required for Bing submissions
- `SUPABASE_URL` and `SUPABASE_KEY`: required only when using Supabase as the URL source
- `SUPABASE_TABLE`, `SUPABASE_URL_COLUMN`, and `SUPABASE_SCHEMA`: optional; default to `urls`, `url`, and `public`

Deploy after saving the variables. Open the Vercel URL and enter `APP_USERNAME` and `APP_PASSWORD` on the sign-in page. Credentials are checked by the server and are not saved in browser storage. The service credentials stay in Vercel environment variables. Do not use a Supabase `service_role` key; grant only the needed read access through Row Level Security.

The dashboard submits up to 100 URLs per request; Google requests run in small concurrent groups, while Bing uses its batch endpoint.
