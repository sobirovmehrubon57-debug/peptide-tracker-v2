name = "peptide-tracker-api"
main = "worker/index.js"
compatibility_date = "2026-11-29"
workers_dev = true

[vars]
APP_ORIGIN = "https://sobirovmehrubon57-debug.github.io"
CLOUDFLARE_ACCOUNT_ID = "SET_IN_WORKER_SETTINGS"
CLOUDFLARE_D1_DATABASE_ID = "d7321b58-7f66-4fe6-9f5c-81c64766f56a"
CLOUDFLARE_WORKER_NAME = "peptide-tracker-api"

[[d1_databases]]
binding = "DB"
database_name = "peptide-tracker-db"
database_id = "d7321b58-7f66-4fe6-9f5c-81c64766f56a"
migrations_dir = "migrations"
