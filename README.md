# Trip Register

A private web app that replaces an Excel trip register: trips, vehicles, places, companies, LLR numbers and amounts, with accounts and roles, Excel import and export, reports, data checks and a change history.

The website is plain files on GitHub Pages. Logins and trips are in Supabase (PostgreSQL and Auth). Built with Next.js 16 (static export), TypeScript, Tailwind CSS 4, Recharts, ExcelJS and TanStack Table.

## Set it up

### 1. Supabase
1. Create a project at supabase.com. Choose the Mumbai region if you are in India.
2. **SQL Editor**: paste all of `supabase/setup.sql` and run it once. It ends with "Database is ready".
3. **Authentication → URL Configuration**: set *Site URL* to `https://YOUR-NAME.github.io/trip-register/` and add `https://YOUR-NAME.github.io/trip-register/**` to *Redirect URLs*.
4. **Authentication → Email provider**: keep *Confirm email* on and set the minimum password length to 10.
5. Copy the **Project URL** and the **anon / publishable key** from the project's API settings.

### 2. GitHub
1. Put the two values in `site.config.json`. Both are meant to be public: the security rules in the database protect the data. **Never** put the service-role / secret key there. The build stops if you do.
2. **Settings → General → Change visibility → Public**. GitHub Pages needs this on the free plan. The repository holds no business data.
3. **Settings → Pages → Source: GitHub Actions**.
4. **Actions → Publish site → Run workflow**. After that, every change to `main` is published automatically.

### 3. First super admin
1. Register on the site and open the link in the email.
2. In the Supabase SQL Editor run `select private.make_super_admin('you@example.com');`
3. Reload the site, set the business name in **Admin → System settings**, then import the workbook.

Only someone with access to the Supabase project can run that command. The website cannot.

### Before staff register
Supabase's built-in email sender only reaches members of your Supabase team. Connect your own under **Authentication → Emails → SMTP Settings**.

### Check before giving out the link
- [ ] Register with a second email: it must say "waiting for approval" and show no trips
- [ ] Approve it as a viewer: no Add, Edit, Import or Admin
- [ ] Add, edit, delete and restore a trip
- [ ] Import the workbook and compare the trip count and total amount with Excel
- [ ] Open the site in two browsers, change a trip in one, and see it change in the other
- [ ] Reset a password by email
- [ ] Backups: the free Supabase plan has no automatic backups, so download an Excel export regularly

## Work on it
```bash
npm install
npm run dev      # http://localhost:3000/trip-register
npm run build    # writes the finished site to out/
```
After changing a file in `supabase/migrations`, add a new numbered file and run only that one on a live database.

## Tests
```bash
npm test                                   # Excel reader and database rules
WORKBOOK=/path/to/register.xlsx npm test   # also imports a real workbook and compares totals
npx playwright install chromium && npm run test:e2e
```
The tests need a local PostgreSQL 15 or later (`TEST_PG_URL`, default `postgres://postgres:postgres@127.0.0.1:5432/postgres`). They run the real migrations and security rules. Login in the browser tests goes through a small stand-in for Supabase Auth (`tests/local/server.mjs`), so live updates and real emails are not covered; use the checklist above for those.

## Where the Excel columns went
| Sheet MAIN | Database `trips` | Notes |
|---|---|---|
| S.NO | `s_no` | Unique. New trips get the next number. |
| DATE | `trip_date` | Required. |
| DATE ENTRY | not stored | Only filled today's date by formula. The form starts on today's date instead. |
| VEHICLE NO | `vehicle_no` → `vehicles` | |
| FROM, TO | `from_location`, `to_location` → `locations` | |
| LLR NO | `llr_no` | Text, because some hold more than a number. Not unique: LLR books restart. |
| All VEHICLES. DIESEL | `vehicles_diesel` | Kept as text. |
| VECHICLE TYPE | `vehicle_type` → `vehicle_types` | |
| AMOUNT | `amount` if a number, otherwise `amount_note` | Text such as a diesel or toll entry is kept word for word and not counted in totals. |
| COMPANY | `company` → `companies` | |
| Month, Year | not stored | Worked out from the date, and included in exports. |
| Unlabelled columns | `extra_notes` | |
| Strike-through | `crossed_out` | Counted in totals. Use "Leave out" on any screen, report or export to exclude them. |

Sheet LIST became the four list tables, edited on the **Lists** page.

## How access is protected
- Every table has Row Level Security. Permissions are checked in the database, so calling the API directly gives no more access than the screens do.
- New accounts are viewers waiting for approval. Only a super admin can make admins.
- Nobody can delete a trip for good, or change the audit log, through the app or its API.
- Two people editing one trip: the second sees both versions and chooses. Nothing is overwritten silently.
- Sign-in attempts are limited by Supabase Auth (**Authentication → Rate Limits**).
- Each page allows only its own scripts and only connects to your Supabase project. GitHub Pages cannot send the header that stops other sites from framing the page.
- All sites under one `NAME.github.io` address share browser storage. Do not publish code you do not trust in your other repositories, or give this site its own domain.
- GitHub's rules say Pages is not for running an online business and should not be used for sending passwords. Sign-in here goes straight to Supabase, not to GitHub, but the `out/` folder also works unchanged on other static hosts if you prefer (set `BASE_PATH=""` when building for a site at the root of a domain).

| Folder | What is in it |
|---|---|
| `supabase/setup.sql` | Everything the database needs, in one file |
| `supabase/migrations` | The same, step by step |
| `src/app` | Pages; `actions.ts` holds every write |
| `src/components`, `src/lib` | Screens; Excel reader, validation, formats |
| `tests` | Unit, database and browser tests |

## Not included
File attachments, scheduled and emailed reports, email notifications, custom dashboard layouts, admin-defined form fields, favourites, a logo upload, and old `.xls` files (save as `.xlsx` first).
