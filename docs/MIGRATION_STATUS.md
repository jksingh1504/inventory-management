# Web-to-native migration status

| Web feature area | Native status |
|---|---|
| Shop onboarding / sector survey | Migrated (local/offline; Google account flow not configured) |
| Dashboard / inventory / search | Migrated as native screens |
| Product details and metadata | Core fields migrated; not all web metadata fields |
| Stock ledger / history | Core transaction types migrated |
| Measurement units | Common conversion families and custom unit factors migrated; full packaging-rule engine pending |
| Product images | Native library picker; full resize/deduplication/thumbnail storage pending |
| Low-stock status | Basic percentage threshold |
| Notifications | Daily stock-review reminder; shift schedules and advanced snooze logic pending |
| PIN security | Local 4–6 digit PIN, SecureStore, background lock; inactivity timer/settings pending |
| Backup / restore | Password-protected database backup and restore; image binaries are not bundled |
| Suppliers / categories | Product-level text fields; separate administration workflows pending |
| Dark theme / advanced stock rules | Pending |
| Google sign-in / cloud sync | Not configured; no OAuth credentials/backend were included |

This table is deliberately explicit: features marked pending should not be represented as completed until implemented and tested on a physical Android device.
