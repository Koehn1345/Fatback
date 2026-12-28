# Fattrack

A personal calorie and macro tracker for one person, built to be used on a phone.

Next.js (App Router), TypeScript, Tailwind and Postgres with Prisma. Hosted on Railway.

## Run it on your computer

You need Node 22.18 or later and Postgres.

```sh
npm install
cp .env.example .env      # then fill it in, see below
npm run hash-passcode     # prints PASSCODE_HASH and SESSION_SECRET
npm run db:migrate
npm run dev               # http://localhost:3000
```

## Environment variables

| Name | What it is |
| --- | --- |
| `DATABASE_URL` | Postgres connection string |
| `PASSCODE_HASH` | Scrypt hash of your passcode, from `npm run hash-passcode` |
| `SESSION_SECRET` | At least 32 random characters. Signs the sign-in cookie. |
| `USDA_API_KEY` | Free [FoodData Central key](https://fdc.nal.usda.gov/api-key-signup) for food search. Without it, only your own foods are searchable. |
| `OFF_CONTACT_EMAIL` | Your email, sent to Open Food Facts with each barcode lookup so they can reach you about problems. Lookups work without it, but they ask for one. |

These are read on the server only. Never commit `.env`. When the server starts, its log says whether `PASSCODE_HASH`, `USDA_API_KEY` and Open Food Facts work.

**Change your passcode:** run `npm run hash-passcode`, replace `PASSCODE_HASH`, and redeploy. Every device is signed out.

**Locked out:** five wrong tries from one address, or 30 in total, block sign-in for 15 minutes. Devices that are already signed in keep working.

## Deploy to Railway

1. Create a project with a Postgres database and a service connected to this GitHub repository.
2. Set the service's variables: `DATABASE_URL` to `${{Postgres.DATABASE_URL}}`, plus `PASSCODE_HASH`, `SESSION_SECRET`, `USDA_API_KEY` and `OFF_CONTACT_EMAIL`.
3. In the service's settings, set the pre-deploy command to `npm run db:migrate` and the health check path to `/api/health`.
4. Generate a public domain. Phone cameras and installing the app both need its HTTPS address.

Pushes to `main` should deploy on their own once Railway's GitHub app can see the repository. If one doesn't, use Deploy Latest Commit on the service.

**Install it on your phone:** open the site, then use Share > Add to Home Screen in iPhone Safari, or menu > Add to Home screen in Android Chrome.

## Back up the database

Railway can back up the Postgres volume on a schedule, depending on your plan. Open the Postgres service and look under Backups.

To keep your own copy, use `pg_dump` with the database's public connection string from the Postgres service's Variables tab. Your `pg_dump` version must be the same as the server's or newer.

```sh
pg_dump "$DATABASE_PUBLIC_URL" --format=custom --file="fattrack-$(date +%F).dump"
```

To restore into an empty database:

```sh
pg_restore --no-owner --dbname="$TARGET_DATABASE_URL" fattrack-2026-12-27.dump
```

## Tests

```sh
npm test
npm run typecheck
```

The sign-in rate limit tests need a disposable, migrated database, and are skipped without one:

```sh
DATABASE_URL="$TEST_DATABASE_URL" npm run db:migrate
TEST_DATABASE_URL="postgresql://..." npm test
```

## How the numbers work

- **Nutrition is stored per 100 g or 100 ml**, and a portion is that value x total grams / 100. 1 oz is 28.35 g. Grams and ml are never converted into each other.
- **Every food can be logged by weight or by count.** Count units, such as "large egg" at 50 g, come from USDA's household portions, from the label's serving, or from you. 1 count is never assumed to be 100 g: a food without a count unit asks what 1 weighs and remembers the answer.
- **Foods whose label gives no weight** are stored per serving and can only be logged by count.
- **A food starts on the last portion you logged.** The first time, that's 1 of its first count unit, or a blank weight.
- **Each log entry keeps its own copy** of the food's values, so correcting a food never changes past days.
- **Unknown isn't zero.** A missing value is stored as null, and totals that include one are marked with a +.
- **Search looks at your own foods first**, then USDA FoodData Central. A USDA food is saved to your foods the first time you log it, and later imports never overwrite your corrections.
- **Scanning a barcode** checks your own foods, then Open Food Facts, then USDA's branded foods. If none has it, you add it from the label and the next scan finds it. Barcodes are stored with 14 digits, so the 8, 12 and 13-digit forms of one code match.
- **Values Open Food Facts estimated** from an ingredient list count as unknown.
- **Recent foods** are ranked by how often and how lately you logged them in the last 90 days.
- **Copies and saved meals use a food's current values**, so corrections carry over to them.
- **Sugar is part of carbs** and is never added to calories.
- **Targets have start dates.** Saving new ones takes effect today, and a past day uses the targets that were in force then.
- **A day is a calendar date** in the timezone from Settings, fixed when the food is logged.

## Food data

Scanned products come from [Open Food Facts](https://world.openfoodfacts.org), available under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/). Food search uses [USDA FoodData Central](https://fdc.nal.usda.gov).
