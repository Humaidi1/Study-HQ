# Ibnat backend (Supabase)

Project: **IBNAT STUDY HQ** (`chwywoybxtmpinfmmrgy`, ap-south-1).

| Piece | Where |
| --- | --- |
| Accounts / login | Supabase Auth (email + password, Google) |
| `public.profiles` | name, birthday, gender, college, HSC batch, group (one row per user) |
| `public.user_kv` | synced app data, one row per key (chapters, tasks, notes, ...) |
| Security | Row Level Security on both tables: a user can only read and write their own rows |
| Client | `src/Ibnat-Study-OS.html` (sections "ACCOUNTS + CLOUD SYNC" and "SIGN-IN / SIGN-UP SCREENS"); plain `fetch`, no SDK |

`supabase/migrations/` holds the SQL applied to the project, in order. The anon key in the app is public by design; RLS protects the data. Never put the service-role key in the app.

## Sync rules
- Each key is stamped with its last edit time; the newest edit wins.
- Not synced (stays on the device): timer state, reel blocker, widget data.
- Signing out clears this device's synced data (it stays in the account).
- First sign-in on a device that already has data asks: keep the account's data, or upload this device's.

## One-time dashboard settings
- **Google sign-in:** Authentication, Providers, Google: add a Google OAuth client ID and secret.
- **Redirect URLs:** Authentication, URL Configuration: set Site URL to the Vercel site and add it to Redirect URLs (needed for Google and password-reset links).
- **Email confirmation:** Authentication, Providers, Email: turn "Confirm email" off for instant sign-up, or keep it on (the app handles both).
