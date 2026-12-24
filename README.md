# Trip Register

A private web app that replaces an Excel trip register: trips, vehicles, places, companies, LLR numbers and amounts, with accounts and roles, Excel import and export, reports, data checks and a change history.

Next.js 16, TypeScript, Tailwind CSS 4, Supabase (PostgreSQL and Auth), Recharts, ExcelJS, TanStack Table. Components follow the shadcn/ui pattern (plain files in `src/components` that you own) on Radix.

## Set it up

You need free accounts on GitHub, Supabase and Vercel, and Node.js 22 or later on your computer.

### 1. Supabase
1. Create a project at supabase.com. Choose the Mumbai region if you are in India.
2. Open **SQL Editor** and run `supabase/migrations/0001_schema.sql`, then `0002_functions.sql`, then `0003_leave_out.sql` from the same folder. Run each file once, in that order.
3. **Authentication → Sign In / Providers → Email**: keep *Confirm email* on. Set the minimum password length to 10.
4. **Authentication → Emails → SMTP Settings**: connect your own email sender. Supabase's built-in sender is only for testing and will not email your staff. Without this step nobody else can confirm an account or reset a password.
5. **Project Settings → API**: copy the project URL and the anon (publishable) key. Never use the service-role key; this app does not need it.

### 2. GitHub
```bash
git init
git add .
git status          # check that no Excel file and no .env.local is listed
git commit -m "Trip Register"
git branch -M main
git remote add origin https://github.com/YOUR-NAME/trip-register.git
git push -u origin main
```
Make the repository **private**.

### 3. Vercel
1. **Add New → Project**, choose the repository. Vercel detects Next.js; change nothing.
2. Add the two environment variables from `.env.example`, then deploy.
3. In Supabase, **Authentication → URL Configuration**: set *Site URL* to your Vercel address and add `https://YOUR-SITE.vercel.app/auth/confirm**` to *Redirect URLs*.

### 4. First super admin
1. Register on your site and open the link in the email.
2. In the Supabase SQL Editor run:
   ```sql
   select private.make_super_admin('you@example.com');
   ```
3. Reload the site. Set the business name and address in **Admin → System settings**, then import the workbook on the **Import** page.

Only someone with access to the Supabase project can run that command. The website cannot.

### Check before giving out the link
- [ ] Register with a second email: it must say "waiting for approval" and show no trips
- [ ] Approve it as a viewer: no Add, Edit, Import or Admin
- [ ] Add, edit, delete and restore a trip
- [ ] Import the workbook and compare the trip count and total amount with Excel
- [ ] Open the site in two browsers, change a trip in one, and see it change in the other
- [ ] Reset a password by email
- [ ] Database backups: check what your Supabase plan includes. Until then, download an Excel export regularly.

## Work on it
```bash
npm install
cp .env.example .env.local   # fill in the two values
npm run dev                  # http://localhost:3000
```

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
- Sign-in attempts are limited by Supabase Auth (**Authentication → Rate Limits**). Sign-ins go through the website's server, so Supabase counts them per server address and not per person. For more protection turn on its CAPTCHA option; the sign-in form would then need the matching widget.

| Folder | What is in it |
|---|---|
| `supabase/migrations` | Tables, security rules, database functions |
| `src/app` | Pages; `actions.ts` holds every write |
| `src/components`, `src/lib` | Screens; Excel reader, validation, formats |
| `tests` | Unit, database and browser tests |

## Not included
File attachments, scheduled and emailed reports, email notifications, custom dashboard layouts, admin-defined form fields, favourites, a logo upload, and old `.xls` files (save as `.xlsx` first).
