undefined

Cloudflare D1's Time Travel recovery is provider-managed and applies to databases on the production storage backend. Verify the actual database `version` with `wrangler d1 info` and the current retention window before relying on it. Restoring a bookmark or timestamp overwrites the database; never run a production restore as an unapproved test. See the [official D1 Time Travel documentation](https://developers.cloudflare.com/d1/reference/time-travel/).
