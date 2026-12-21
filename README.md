# PadelPassTeam

[![CI](https://github.com/Bahyamin/PadelPass/actions/workflows/ci.yml/badge.svg)](https://github.com/Bahyamin/PadelPass/actions/workflows/ci.yml)

Padel court booking and equipment rental web app (PadelBook).

Team: Paul Calonne, Enki Millet, Benjamin Zilber, Yutong Cao.

## Structure

| Folder      | Content                                   |
| ----------- | ----------------------------------------- |
| `/frontend` | React + Vite single page app              |
| `/backend`  | Node.js + Express REST API, prefix `/api` |

The backend follows the layout of the SDD (section 6.1):

```
backend/src/
  app.js            Express app: middlewares and module routers
  server.js         starts the HTTP server
  config/           configuration read from environment variables
  middlewares/      errorHandler (and later authenticate, requireRole, validate)
  modules/<name>/   one folder per module: routes, controller, service, repository
  utils/            errors.js (AppError, ValidationError, ConflictError...)
backend/tests/      unit/ and integration/ tests
```

Each layer only calls the next one (MVC, SDD 6.1): **routes** map an endpoint to a controller function; the **controller** reads the request, calls a service and sends the answer; the **service** holds the business rules; the **repository** is the only layer that talks to the database through Prisma (`src/config/db.js`). `backend/tests/unit/layers.test.js` checks these rules on every source file: a service, controller or route that imports Prisma, or a controller or route that calls a repository, makes the tests fail.

Every error is returned as `{ "error": { "code", "message", "requestId" } }`.

Differences with the SDD: the code is written in JavaScript (ES modules) instead of TypeScript, and the tests use Vitest instead of Jest.

### Front end

```
frontend/src/
  main.jsx          mounts the app: router, then the session (AuthProvider)
  App.jsx           the shared Header, then one route per page (SDD 5.2)
  auth/             session (AuthContext), route guard (RequireAuth), roles
  components/       components shared by several pages
  components/ui/    building blocks of the interface (Button, Field, Table…)
  pages/            one component per page, with its test next to it
  styles/           tokens.css (colours, type, spacing) and base.css
  assets/fonts/     Archivo, self-hosted (variable weight and width)
```

Styling: CSS Modules (`Name.module.css` next to its component) on top of the design tokens of `src/styles/tokens.css`, with [clsx](https://github.com/lukeed/clsx) for conditional class names. No CSS framework.

The building blocks of `src/components/ui/` (import them from `components/ui/index.js`):

| Component | Use |
| --- | --- |
| `<Button>` | `variant="primary"` (default: the one main action of a screen), `"secondary"` (a second choice beside it) or `"quiet"` (leaving or undoing, kept apart). With `to` (and `state`) it is a link; otherwise a `<button type="button">` unless `type="submit"`. |
| `<Alert>` | `tone="error"` (default, `role="alert"`) or `"success"` (`role="status"`). `Feedback` uses it. |
| `<PageHeader title>` | The brick band under the header, holding the page's `<h1>`. One per page. It names the browser tab ("My bookings — PadelBook") and, after a move inside the app, takes the focus so a screen reader announces the new page. |
| `<Field label>` | A labelled input (or `as="select"`, with the options as children); `hint` and `error` are shown under it and tied to it with `aria-describedby` (`error` also sets `aria-invalid` and is read at once). Other props go to the `<input>`. |
| `<Checkbox label>` | A checkbox with its sentence beside it. Other props go to the `<input>`. |
| `<Page title width>` | A page: the `PageHeader` band, then the content with the page padding; `width` is `narrow`, `medium` or `full` (default). |
| `<Question label confirm cancel onConfirm onCancel busy>` | The question asked before a change that cannot be undone: the sentence, the brick answer that does it and the one that backs out. It takes the focus when it appears. |
| `<Section title>` | A part of a page under its `<h2>`; the `<section>` is a region named by the title. |
| `<Table caption>` | A table in the results style, scrolling sideways on a narrow screen. A cell with `data-align="end"` is right-aligned. With `stacked`, each row becomes a block under 700px wide, each cell with its `data-label` in front. |
| `<Segmented legend name options value onChange>` | A choice between a few options side by side (radios underneath); an option can be `disabled`, `hint` says why, `plain` gives the legend the look of a field label, `hideLegend` keeps it for screen readers only. |
| `<Stepper name value max onChange>` | A quantity from 0 to `max`, with minus and plus buttons; a typed number is kept within the bounds. |

- **`/book`** is the court availability board and the booking form in one page: the 15 days, the courts of the chosen day by 30-minute slots (times down, courts across), and a panel where a logged-in player sets the duration and the equipment, sees the price and confirms. The chosen day and slot live in the URL (`/book?date=&courtId=&start=`), so a visitor sent to the login page comes back to the same slot. The old address `/book/new?…` opens `/book` with the same slot.

- **The player pages** use the same pieces: `/my-bookings` opens on the next game, then the upcoming and past bookings as tables (the last 10 past ones, then **Show all past bookings**; a cancelled booking shows *Nothing to pay*); `/my-bookings/:id/equipment` lists the equipment with a stepper each and the price beside it; `/bookings/:id/change` asks for the new slot, with the cancellation apart; `/profile` has the profile form and, beside it, the export and the deletion of the account; `/equipment` shows the prices and stock of one slot.

- **The front desk pages** use them too: `/staff/planning` is a timeline (courts down, 30-minute columns across, the court names fixed while it scrolls), each booking a block linking to its details; `/staff/book` has the player or guest on one side and the slot on the other; `/staff/bookings/:id` shows the booking and its payment beside the equipment; the pick-up ticks items as tiles, the return asks OK, damaged or missing for each item. Every button that records something (book, mark as paid, pick-up, return) waits while its request is sent, so the desk cannot record it twice.

- **The administrator pages** follow: `/admin/dashboard` puts the totals of the period in a row of figures (the revenue first and largest) and the occupancy of each court as gauges (native `<meter>` elements with the rate and the hours beside them), one block per court on a phone; `/admin/equipment` shows each type with its form beside its items, and the code of an item opens its rental history; `/admin/settings` puts the opening hours beside the booking parameters, then the pricing rules; `/admin/courts` lists the courts with the closure form beside them; `/admin/staff` lists the accounts beside the form of a new one. Row buttons show a short word ("Edit", "Deactivate") and carry the full name for screen readers. What cannot be undone asks first (`Question`): closing a court, deactivating a court or an account, deleting a pricing rule; a new role or item status waits in its select until **Save**.

- **Nothing jumps while a page loads**: the Archivo font is preloaded from `index.html`, the header draws the links of the last role seen on the browser while the session is read (`headerUser` in `AuthContext`, a display hint in `localStorage` that grants nothing), and the admin pages show their tables and forms once their data is in, instead of pushing the forms down as rows arrive.

- **On every page**, "Skip to content" is the first stop of the keyboard, the tab is named after the page, and the fields and selects have a 3:1 border (`--control-border`).

- **The account pages** (`/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`) share one frame, `pages/auth/AuthPage.jsx`: the brick band with the title, the form in one column, and the other links under it.

- **`components/Header.jsx`** is shown above every page. Its navigation only lists the pages of the role of the logged-in user (`NAV_LINKS`: everybody, any logged-in user, staff, equipment manager or administrator), then **Log out**; a visitor gets **Log in** and **Create an account**. It only hides links: `RequireAuth` and the API still refuse a page or a request to a role that is not allowed.
- **`components/Feedback.jsx`** shows the answer of the API after an action: the error (`role="alert"`) or the success message (`role="status"`).

## Requirements

- Node.js 22 or later
- npm
- Docker (for the local PostgreSQL)

## Run the project

```bash
npm run install:all                    # installs root, backend and frontend dependencies
cp backend/.env.example backend/.env   # local settings (Windows: copy backend\.env.example backend\.env)
docker compose up -d                   # starts PostgreSQL on localhost:5433
cd backend
npx prisma migrate dev                 # creates the tables
npx prisma db seed                     # inserts the starting data
cd ..
npm run dev                            # starts the backend and the frontend together
```

- Frontend: http://localhost:5173
- Backend: http://localhost:3000

The backend checks the database before it accepts requests: its terminal shows `Connected to PostgreSQL: padelpass`, then `Backend listening on http://localhost:3000`. If PostgreSQL cannot be reached (Docker stopped, wrong `DATABASE_URL`), it stops at once with a message saying what to check.

Open the frontend: the page calls `GET /api/health` and displays `OK` when the backend is reachable. In development, Vite forwards every `/api` request to the backend, so the browser only talks to one origin.

The pages call the API through two helpers:

- **`src/api/client.js`**: `callApi(url, options)` returns `[data, null]`, or `[null, message]` with the message of the API (or "Could not reach the server" when it does not answer); `sendJson(url, body, method)` sends a JSON body (POST by default).
- **`src/hooks/useApi.js`**, a custom React hook: `const { data, loading, error, reload, setData } = useApi(url)` loads `url`, again when `url` changes or on `reload()`; `setData` replaces the data with the answer of an action (a POST, for example). An answer that arrives after the page changed its `url` or closed is ignored. The dashboard, rental history, pick-up and return pages use it.

### Environment variables

All variables live in `backend/.env`, created from `backend/.env.example`. Never commit a `.env` file.

| Variable | Description |
| --- | --- |
| `PORT` | Backend HTTP port (default `3000`) |
| `JWT_SECRET` | Secret used to sign the login tokens; any long random value (required, the backend refuses to start without it) |
| `APP_URL` | Address of the front end, used in the links sent by email (default `http://localhost:5173`) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Email server. In development: the SMTP credentials of your Mailtrap inbox. Leave `SMTP_HOST` empty to print the emails in the backend console instead |
| `MAIL_FROM` | Sender of the emails |
| `DATABASE_URL` | PostgreSQL connection string; the example value matches `docker-compose.yml` |
| `SEED_ADMIN_PASSWORD` | Password of the admin account created by the seed |
| `SEED_STAFF_PASSWORD` | Password of the staff account created by the seed |
| `TEST_DATABASE_URL` | Optional. Database of the backend tests (default: `padelpass_test` on the local PostgreSQL) |
| `SLOW_QUERY_MS` | Optional. A database query slower than this is logged as `[slow query]` (default `500`) |

## API

All routes are prefixed with `/api` and follow SDD section 5.1.

### POST /api/auth/register — create a player account (public)

Request body: `firstName`, `lastName`, `email`, `password`, `phone`, `acceptedTerms`.

- `201`: account created with role `PLAYER`, not verified, and consent date recorded.
- `400 VALIDATION_ERROR`: invalid input, weak password, or terms not accepted.
- `409 EMAIL_ALREADY_USED`: an account already exists with this email.

Passwords are hashed with bcrypt (cost 12) and are never returned in responses. The registration page is available at `/register`.
### POST /api/auth/verify-email — activate an account (public)

Body: `{ "token" }`, the token of the link received by email after registration. The link opens the page `/verify-email?token=...` of the front end, which calls this route and then shows the login page.

| Status | Meaning |
| --- | --- |
| `200` | Account verified, the player can log in |
| `400` | `INVALID_TOKEN`: unknown or already used link; `TOKEN_EXPIRED`: link older than 48 hours |

### POST /api/auth/resend-verification — get a new link (public)

Body: `{ "email" }`. Always answers `202` with the same message, whether the email has an account or not, so the answer never reveals which accounts exist.
### POST /api/auth/login — log in (public)

Body: `{ "email", "password" }`. On success the answer is the user, and a JWT valid 24 h is set in an httpOnly, SameSite=Strict cookie named `token`.

| Status | Meaning |
| --- | --- |
| `200` | Logged in |
| `401` | `INVALID_CREDENTIALS`: always the same message, whether the email exists or not |
| `403` | `EMAIL_NOT_VERIFIED`: right password, but the email address is not verified yet |
| `429` | `ACCOUNT_LOCKED`: 5 failed attempts in a row, login blocked for 15 minutes (also for unknown emails) |

### POST /api/auth/logout — log out

Clears the cookie. Answers `204`.
### Forgotten password — `POST /api/auth/forgot-password`, `POST /api/auth/reset-password` (public)

FR-04: a single-use reset link, valid 1 hour, sent by email.

- `forgot-password` with `{ "email" }` always answers `202` with the same message, whether the email has an account or not. For an active account, it emails a link `APP_URL/reset-password?token=...` (only a SHA-256 hash of the token is stored, in `password_reset_tokens`); a new link replaces the ones not used yet.
- `reset-password` with `{ "token", "password" }`: the password follows the rules of the registration (`400 VALIDATION_ERROR` with `field: "password"`). `400 INVALID_TOKEN` for an unknown or already used link, `400 TOKEN_EXPIRED` after 1 hour. On success (`200`): the link is used, a login lock of the email is lifted, and **every session opened before ends**: the login token holds the `session_version` of the user, which the reset increases, and `authenticate` refuses a token with an old version (`401`, "Your session has expired, please log in again").

In the front end, the login page links to "Forgot your password?" (`/forgot-password`); the link of the email opens `/reset-password`, then the login page.

### GET /api/users/me — the logged-in user (player)

Answers `200` with the user, or `401 UNAUTHORIZED` without a valid token.

Protected routes use two middlewares: `authenticate` (valid JWT cookie, else `401`) and `requireRole(...)` (role allowed, else `403`).

**Access by role** (FR-07, NFR-08, AC-03). The server decides, from the role stored in the login token:

| Access | Roles | Routes |
| --- | --- | --- |
| Public | everybody | `/api/health`, `/api/courts`, `/api/availability`, `/api/equipment/availability`, `/api/auth/*` |
| Player | any logged-in user | `/api/users/me`, `/api/pricing/quote`, `/api/bookings`, `/api/bookings/me`, `/api/bookings/:id` and its sub-routes (only the player of the booking, or staff: `404` for anyone else) |
| Staff | `STAFF`, `EQUIPMENT_MANAGER`, `ADMIN` | `/api/staff/*`: `403 FORBIDDEN` for `PLAYER` |
| Admin | `ADMIN` | `/api/admin/*`: `403 FORBIDDEN` for `PLAYER`, `STAFF` and `EQUIPMENT_MANAGER` |

`backend/tests/integration/roleAccess.test.js` checks this matrix for every route and every role: **add each new route to it**. In the front end, `<RequireAuth roles={ADMIN}>` (lists in `src/auth/roles.js`) sends a user without the role to `/`, which opens the page of the role (`homeOf` in `src/auth/roles.js`: the court board for a visitor or a player, `/staff/planning` for the desk, `/admin/equipment` for the equipment manager, `/admin/dashboard` for the administrator); logging in and the wordmark lead there too. The header only shows the links of the user's role.

### PATCH /api/users/me — change my profile (player)

`GET /api/users/me` also gives the `phone` of the user. `PATCH /api/users/me` changes any of `firstName`, `lastName` and `phone`, with the same rules as the registration (FR-05), and answers `200` with the updated profile. The email cannot be changed.

| Status | Meaning |
| --- | --- |
| `400` | `VALIDATION_ERROR`, with `error.field` naming the wrong field (`firstName`, `lastName`, `phone`, or `email`: "The email cannot be changed"); also for any other field (such as `role`) or an empty body |
| `401` | Not logged in, or account deactivated |

Every `400` answer of a checked body now names its field in `error.field`, so a form can show the message next to the field. The page `/profile` of the front end ("My profile" on the home page) shows and edits the profile.

### My data — `GET /api/users/me/export`, `DELETE /api/users/me` (player)

GDPR rights of the player (FR-05, NFR-10, AC-15).

- `GET /api/users/me/export` downloads `padelpass-my-data.json`: `{ exportedAt, profile, bookings }`, with the profile (name, email, phone, role, consent date, creation date) and every booking with its court, equipment and prices. Never the password hash.
- `DELETE /api/users/me` with `{ "password": "..." }` deletes the account by anonymisation, then answers `204` and clears the login cookie. The user row stays, so the bookings keep their `user_id` and still count in the statistics, but the name becomes "Deleted account", the email `deleted-<id>@anonymised.invalid`, the phone and the password hash are emptied, the account is deactivated and every open session ends. The email links and the failed logins of the old email are deleted; upcoming bookings are cancelled. Refusals: `400 WRONG_PASSWORD`, `403 STAFF_ACCOUNT` (staff accounts are managed by an administrator).

In the front end, the profile page has "Export my data" and "Delete my account" (with a confirmation and the password).

### Club configuration — `/api/admin` (administrator)

Every route needs an `ADMIN` login: `401` without login, `403 FORBIDDEN` for any other role. Each change is written to `audit_logs`. Existing bookings keep the price saved when they were booked.

| Route | Body and answer |
| --- | --- |
| `GET /api/admin/opening-hours` | The 7 days: `{ dayOfWeek, closed, openTime, closeTime }` (0 = Sunday) |
| `PUT /api/admin/opening-hours` | Replaces the week: 7 entries, `openTime` before `closeTime` on `:00` or `:30`, or `closed: true` |
| `GET /api/admin/pricing-rules` | The rules, by day and start time; prices as strings (`"40.00"`) |
| `POST /api/admin/pricing-rules` | `{ dayOfWeek, startTime, endTime, pricePerHour, label }`: `201`; `409 PRICING_RULE_OVERLAP` if it overlaps a rule of the same day |
| `PATCH /api/admin/pricing-rules/:id` | Any of these fields; `404` for an unknown rule |
| `DELETE /api/admin/pricing-rules/:id` | `204` |
| `GET /api/admin/settings` | `{ maxActiveBookings, bookingWindowDays, cancellationDeadlineHours, equipmentChangeDeadlineHours }` |
| `PUT /api/admin/settings` | Any of these, as whole numbers; `400` for an unknown parameter or a value out of range |

The page `/admin/settings` of the front end (link "Club settings" on the home page, for administrators) edits all three.

### Dashboard — `GET /api/admin/dashboard?from=&to=` (administrator)

The occupancy and activity indicators of a period, both days included (`YYYY-MM-DD`, at most 366 days, by default the last 30 days): FR-28, UC-17, AC-11.

Answer: `{ from, to, courts, bookings, cancellations, rentals, incidents, revenue }`. `400 VALIDATION_ERROR` for an invalid day, `400 INVALID_PERIOD` if `from` is after `to` or the period is too long.

- `courts[].occupancy`: `overall`, `peak` and `offPeak`, each `{ bookedMinutes, openMinutes, rate }`. Rate = booked minutes / open minutes, in %, with one decimal (`null` without open time). A closure of the court is not open time. Peak = the slots of a pricing rule labelled "Peak" (RULE-07); every other open slot is off-peak. An inactive court is shown if it has a booking in the period.
- `bookings`: the bookings that start in the period, without the cancelled ones; `cancellations`: the cancelled ones. The bookings of a deleted account still count.
- `rentals`: the items handed out in the period; `incidents`: the items returned damaged or missing in the period.
- `revenue`: `total` (courts, equipment and damage fees of the bookings, without the cancelled ones) and the part already `paid`.

In the front end, "Dashboard" (home page, administrator only) opens `/admin/dashboard`.

### Staff accounts — `/api/admin/staff` (administrator)

The administrator creates, edits and deactivates the staff accounts (FR-06, BR-02, UC-16).

| Route | Body | Answer |
| --- | --- | --- |
| `GET /staff` | | every account with the role `STAFF`, `EQUIPMENT_MANAGER` or `ADMIN`: `id`, `firstName`, `lastName`, `email`, `phone`, `role`, `isActive` |
| `POST /staff` | `{ firstName, lastName, email, phone, password, role }`, with the rules of a registration | `201`, the account, verified at once |
| `PATCH /staff/:id` | `{ "role": "EQUIPMENT_MANAGER" }` and/or `{ "isActive": false }` | the account |

A deactivated account cannot log in, and a change of role or status ends the open sessions of the account (its session version goes up): the new role applies at the next login. Refusals: `409 EMAIL_ALREADY_USED`, `404 STAFF_NOT_FOUND` (unknown id or a player), `409 OWN_ACCOUNT` (an administrator cannot change or deactivate their own account, so the club always keeps one). The employee can change the first password with "Forgot password". In the front end, "Staff accounts" (home page, administrator only) opens `/admin/staff`.

### Courts and closures — `/api/admin/courts` (administrator)

Every route needs an `ADMIN` login (`401` / `403` otherwise) and each change is written to `audit_logs` (FR-24, UC-14).

| Route | Body and answer |
| --- | --- |
| `GET /api/admin/courts` | Every court, active or not: `{ id, name, type, isActive, closures }`, with the closures not finished yet |
| `POST /api/admin/courts` | `{ name, type }` (`INDOOR` or `OUTDOOR`): `201`; `409 COURT_NAME_TAKEN` if the name exists (whatever the case) |
| `PATCH /api/admin/courts/:id` | Any of `name`, `type`, `isActive`. An inactive court leaves the grid and cannot be booked. `409 COURT_HAS_BOOKINGS` when deactivating a court that still has bookings to come: close it for the period first |
| `POST /api/admin/courts/:id/closures` | `{ start, end, reason }`, club time as `"2026-11-30T08:00"`: `201` with the closure and the `cancelledBookings`. `400 CLOSURE_IN_PAST` if the period is over |

A closure shows the court `CLOSED` in the grid during the period, and refuses new bookings (`409 COURT_CLOSED`). In the same transaction, the confirmed bookings of the court that overlap it are cancelled, and each player gets the closure notice: the reason of the closure and a link to book again, `APP_URL/book` (FR-32, AC-17; `COURT_CLOSURE` in `notifications`, after the commit). Guest bookings have no account, so no email. The page `/admin/courts` of the front end ("Courts and closures" on the home page, for administrators) does all of this.

### Equipment inventory — `/api/admin/equipment-types`, `/api/admin/equipment-items` (equipment manager)

The equipment manager (and the administrator) manages the equipment types and their items (FR-26, UC-13).

| Route | Body | Answer |
| --- | --- | --- |
| `GET /equipment-types` | | every type, active or not, with its items (`code`, `status`) |
| `POST /equipment-types` | `{ "name": "Racket", "category": "RACKET", "rentalPrice": 4, "damageFee": 60 }` | `201`, the type |
| `PATCH /equipment-types/:id` | any of these fields | the type |
| `POST /equipment-items` | `{ "typeId": 1, "code": "RKT-09" }` (code put in upper case) | `201`, the item, `AVAILABLE` |
| `PATCH /equipment-items/:id` | `{ "status": "MAINTENANCE" }`: `AVAILABLE`, `MAINTENANCE`, `DAMAGED` or `LOST` | the item |

Refusals: `409 EQUIPMENT_TYPE_NAME_TAKEN`, `409 ITEM_CODE_TAKEN`, `404 EQUIPMENT_TYPE_NOT_FOUND`, `404 ITEM_NOT_FOUND`, `409 ITEM_RENTED` (a rented item changes status at its return). An item counts in the stock of its type while it is `AVAILABLE` or `RENTED`: adding an item increases the available quantity of its type (AC-18), and `MAINTENANCE`, `DAMAGED` or `LOST` takes it out. The router is mounted before the admin router in `app.js`, which refuses every role but `ADMIN`. In the front end, "Equipment inventory" (home page) opens `/admin/equipment`.

### Rental history — `GET /api/admin/equipment-items/:id/history`, `GET /api/admin/players/:id/rentals` (equipment manager)

The rentals of an item and of a player, most recent first, so that the equipment manager can identify recurring problems (FR-23, BR-11).

- `equipment-items/:id/history`: `{ item, rentals }`; `players/:id/rentals`: `{ player, rentals }`. `404 ITEM_NOT_FOUND`, `404 PLAYER_NOT_FOUND`.
- Each rental: the item (`code`, `typeName`), the booking (`bookingId`, `date`, `start`, `courtName`), the `player` (or the guest, then `playerId` is `null`), `pickedUpAt`, `returnedAt`, `returnCondition`, `incident` (`true` when returned `DAMAGED` or `MISSING`, FR-22) and `feeCharged`.

The router is mounted before the admin router in `app.js`, like the inventory. In the front end, the code of an item in "Equipment inventory" opens its history; the name of a player in this history, or "Rental history of the player" in the booking details, opens the history of the player.

### GET /api/courts — list the active courts (public)

Returns `[{ "id", "name", "type" }]`.

### GET /api/equipment/availability — equipment for a slot (public)

Query: `date` (`YYYY-MM-DD`), `start` (`HH:00` or `HH:30`), `duration` (`60` or `90`). Returns, for each active equipment type, its `name`, `category`, `rentalPrice` and the `available` quantity: the items in service (not `DAMAGED`, `MAINTENANCE` or `LOST`) minus the quantities reserved by the confirmed bookings that overlap the slot, never below 0. An invalid slot gets `400 VALIDATION_ERROR`.

The page `/equipment` of the front end ("Equipment for rent" on the home page) shows this table.

### GET /api/availability?date=YYYY-MM-DD — availability grid of a day (public)

Returns the opening and closing time, the 30-minute `slots` of the day, and for each active court the status of every slot: `FREE`, `BOOKED` (confirmed booking), `CLOSED` (court closure) or `PAST`.

| Status | Meaning |
| --- | --- |
| `200` | The grid of the day |
| `400` | `VALIDATION_ERROR`: missing or invalid date; `OUTSIDE_BOOKING_WINDOW`: before today or more than 14 days ahead |

The page `/book` of the front end shows this grid.

### GET /api/pricing/quote — price of a slot (player)

Query: `courtId`, `date` (`YYYY-MM-DD`), `start` (`HH:00` or `HH:30`), `duration` (`60` or `90`). Returns the court, the end time and the `price` computed from the pricing rules, per 30-minute segment (e.g. Wednesday 18:00-19:30 at peak price = `"60.00"`).

### POST /api/bookings — book a court (player)

Body: `{ "courtId", "date", "start", "duration" }`, checked like the quote. Answers `201` with the booking: `status` `CONFIRMED`, `paymentStatus` `UNPAID`, and the `courtPrice` saved in the booking (a later price change does not alter it).

Once the booking is saved, the player gets a confirmation email in French (FR-30, AC-12): date, time, court, equipment and price. It is sent in the background, so the answer never waits for it. If the email provider fails, the booking stays valid: the email is retried 3 times (after 1, 2 and 4 seconds), and logged in `notifications` as `SENT` or `FAILED` (type `BOOKING_CONFIRMATION`). The same template is ready for changes (`BOOKING_UPDATE`) and cancellations (`BOOKING_CANCELLATION`): `bookingEmailsService.notify('UPDATED' | 'CANCELLED', bookingId)`.

**Equipment** (FR-18, FR-19): the body can also hold `"equipment": [{ "typeId", "quantity" }]` (each type once, 0 to 10). Each quantity is checked against the stock of the slot, with the equipment types locked during the check: two simultaneous bookings cannot both take the last rackets. The answer then gives the `equipment` (`typeId`, `name`, `quantity`, `unitPrice`), the `equipmentPrice` and the `totalPrice` (court + equipment). The rental price is copied into the booking.

| Status | Meaning |
| --- | --- |
| `400` | `VALIDATION_ERROR`, `SLOT_IN_PAST`, `OUTSIDE_BOOKING_WINDOW` (more than 14 days ahead), `OUTSIDE_OPENING_HOURS`, `NO_PRICING_RULE` |
| `401` | Not logged in |
| `404` | `COURT_NOT_FOUND`: unknown or inactive court |
| `409` | `COURT_CLOSED`: the court is closed during the slot |
| `409` | `SLOT_UNAVAILABLE`: "This court is already booked" (also for the quote). The `no_overlap` constraint of the database decides between two simultaneous requests: exactly one succeeds, the other gets this `409`, never a `500` |
| `404` | `EQUIPMENT_NOT_FOUND`: unknown or inactive equipment type |
| `409` | `EQUIPMENT_UNAVAILABLE`: more than the quantity available for the slot, e.g. "Only 1 × Racket available for this slot, you asked for 2" |
| `409` | `LIMIT_REACHED`: the player already has the maximum number of active bookings (setting `max_active_bookings`, default 3); the message lists them. Active = confirmed and not started yet: cancelled and past bookings do not count |



### GET /api/bookings/me — my bookings (player)

Returns `{ "upcoming": [...], "past": [...] }`, only with the bookings of the logged-in player (the id comes from the login cookie). `upcoming` holds the bookings not finished yet, soonest first; `past` the finished ones, most recent first. Each booking gives `date`, `start`, `end`, `duration`, `courtName`, `equipment` (`name`, `quantity`, `unitPrice`), `courtPrice`, `equipmentPrice`, `feesTotal`, `totalPrice`, `status` and `paymentStatus`. `401` without login.

The page `/my-bookings` of the front end ("My bookings" on the home page, once logged in) shows both lists.

### Change or cancel a booking — `PATCH /api/bookings/:id`, `POST /api/bookings/:id/cancel` (player, staff)

The player of the booking can change its slot or cancel it up to 24 hours before its start (FR-15, RULE-06, setting `cancellationDeadlineHours`); staff can at any time. Another player's booking answers `404 BOOKING_NOT_FOUND`.

- `PATCH /api/bookings/:id` with the new slot `{ "courtId", "date", "start", "duration" }`: the rules of a new booking apply (future slot, booking window, opening hours, court open and free, `no_overlap`), the court price is computed again, and the reserved equipment must be available in the new slot (it keeps its price). Answers `200` with the booking; the player gets the "booking changed" email.
- `POST /api/bookings/:id/cancel`: the booking gets the status `CANCELLED` (never deleted); its slot and its equipment are free again at once. Answers `200` with the booking; the player gets the cancellation email.

Each change or cancellation is written in `audit_logs`.

| Status | Meaning |
| --- | --- |
| `400` | `SAME_SLOT`, or a rule of the new slot (`SLOT_IN_PAST`, `OUTSIDE_BOOKING_WINDOW`, `OUTSIDE_OPENING_HOURS`...) |
| `409` | `CHANGE_DEADLINE_PASSED`: less than 24 hours before the start, with the phone of the club (`CLUB_PHONE`) in the message |
| `409` | `SLOT_UNAVAILABLE`, `COURT_CLOSED`, `EQUIPMENT_UNAVAILABLE` (new slot), or `BOOKING_NOT_ACTIVE` (already cancelled or finished) |

`GET /api/bookings/me` gives for each booking `canChange` and `changeDeadline`, plus `changeDeadlineHours` and `clubPhone`. In the front end, "My bookings" has "Change the slot" and "Cancel" (after a confirmation) for each upcoming booking; less than 24 hours before, they are disabled and the phone of the club is shown. Staff open the same page `/bookings/:id/change` from the booking details.

### Equipment of a booking — `/api/bookings/:id/equipment` (player)

The player of the booking, or staff, can change its rackets and balls later, until 2 hours before the start (setting `equipmentChangeDeadlineHours`). Another player's booking answers `404 BOOKING_NOT_FOUND`.

| Route | Body and answer |
| --- | --- |
| `GET /api/bookings/:id/equipment` | `{ booking, changeDeadline, canChange, equipment }`: each type with its `unitPrice`, the `quantity` of this booking and the quantity `available` for it |
| `PUT /api/bookings/:id/equipment` | `{ "equipment": [{ "typeId", "quantity" }] }`, the whole new list (`[]` removes everything): `200` with the booking and its new `totalPrice`. `409 EQUIPMENT_UNAVAILABLE` above the stock, `409 EQUIPMENT_CHANGE_CLOSED` after the deadline (staff: until the start), `409 BOOKING_NOT_ACTIVE` for a cancelled booking |

Equipment already reserved keeps its price; a new type gets the rental price of the day. In the front end, "Book a court" offers the equipment of the slot with the total price, and "My bookings" has a "Change equipment" link for each upcoming booking.

### Booking on behalf of a player — `GET /api/users?search=`, `POST /api/staff/bookings` (staff)

The front desk books a court for a registered player or a guest who calls or comes to the club (FR-16, BR-08, UC-08, AC-16).

| Route | Body or query | Answer |
| --- | --- | --- |
| `GET /api/users?search=ada love` | at least 2 characters | up to 10 active players whose first name, last name, email or phone match every word: `[{ id, firstName, lastName, email, phone }]` |
| `POST /api/staff/bookings` | the slot (`courtId`, `date`, `start`, `duration`) and either `"playerId": 3` or `"guest": { "name": "John Guest", "phone": "0699999999" }` | `201`, the booking with `player` or `guest` and `createdById` |

The rules of a booking of the player apply (`checkSlot` and `saveBooking` of `bookings.service.js`: slot in the future, within the booking window and the opening hours, court open and free, `409 SLOT_UNAVAILABLE`), except the limit of active bookings (RULE-04). `created_by` records the staff member who made the booking. A registered player gets the confirmation email; a guest has no account, so no email. Other refusals: `404 PLAYER_NOT_FOUND`, `400` when both or none of `playerId` and `guest` are given. In the front end, "Book for a player" (home page, staff only) opens `/staff/book`.

### GET /api/bookings/:id — details of a booking (player, staff)

The player of the booking, or staff (SDD 5.1), gets the booking with its prices and equipment, the `player` (`id`, `firstName`, `lastName`, `email`, `phone`) or the `guest` (`name`, `phone`) of a booking made by staff, and the `rentals`: the items handed out (`code`, `typeName`, `pickedUpAt`, `returnedAt`, `returnCondition`). Another player's booking answers `404 BOOKING_NOT_FOUND`, like an unknown one.

### POST /api/staff/bookings/:id/payment — mark a booking as paid (staff)

The front desk records the payment of a booking (FR-29). The amount due is the court price + the rental prices + the damage fees (`totalPrice` of the booking). The payment status becomes `PAID`, and a line in `audit_logs` (`action: "PAY"`, `entity: "bookings"`, `details: { amount }`) records who did it and when. The answer is the booking details (`GET /api/bookings/:id`), which now include `payment: { amount, paidAt, paidBy }` (`null` while unpaid).

Refusals: `409 ALREADY_PAID`, `409 BOOKING_NOT_ACTIVE` (cancelled booking), `404 BOOKING_NOT_FOUND`. The booking row is locked during the change (`SELECT ... FOR UPDATE`): two desks cannot both mark it. In the front end, the "Booking" section of the booking details shows the amount due and a "Mark as paid" button, then who recorded the payment and when.

### GET /api/staff/planning?date=YYYY-MM-DD — daily planning (staff)

For the front desk (FR-27, AC-16): any day, past or future (today without `date`). The answer gives the `slots` of the timeline (30 minutes, from the opening to the closing time, widened to a booking outside them) and each court with its `closures` of the day and its `bookings`: `start`, `end`, `player` (name of the player or of the guest, with `isGuest`), `phone`, `equipment`, `paymentStatus` and `totalPrice`. Cancelled bookings are not shown; an inactive court only appears if it still has a booking that day. `400` for a wrong date.

In the front end, "Daily planning" (home page, staff only) shows the day as a timeline: one row per court, one column per 30 minutes. Each booking links to its details page (`/staff/bookings/:id`): slot, player or guest, prices, payment status, reserved equipment and items handed out. The actions on a booking (pick-up, return, payment, change or cancel) are added to this page by their own stories.

### Equipment pick-up — `/api/staff/bookings/:id/pickup` (staff)

The front desk records the items handed out for a booking (FR-20, BR-10, UC-10).

| Route | Body and answer |
| --- | --- |
| `GET` | `{ booking, types, handedOut }`: for each reserved type, the quantity `reserved`, `handedOut` and `remaining`, with every item of the type (`code`, `status`) |
| `POST` | `{ "codes": ["RKT-01", "BAL-03"] }`: each item gets the status `RENTED` and a row in `rentals` with the pick-up time. `201` with the same view as `GET` |

Refusals, nothing saved: `404 ITEM_NOT_FOUND` (unknown code), `409 ITEM_NOT_AVAILABLE` (item not `AVAILABLE`: rented, damaged, in maintenance or lost), `409 ITEM_NOT_RESERVED` (type not reserved by the booking), `409 TOO_MANY_ITEMS` (more than the quantity reserved minus the items already handed out), `409 BOOKING_NOT_ACTIVE`. The booking row and the chosen items are locked during the check (`SELECT ... FOR UPDATE`), so two desks cannot hand out the same item. In the front end, the booking details page links to "Record the pick-up" (`/staff/bookings/:id/pick-up`): one checkbox per item code, only the available ones can be ticked.

### Equipment return — `POST /api/staff/bookings/:id/return` (staff)

The front desk records the return and the condition of each item handed out (FR-21, FR-22, UC-11, AC-10).

Body: `{ "items": [{ "rentalId": 3, "condition": "OK" }, { "rentalId": 4, "condition": "DAMAGED" }] }`, with `OK`, `DAMAGED` or `MISSING` (the `rentalId` are the `rentals[].id` of `GET /api/bookings/:id`). Each rental gets its return time, its condition and the fee charged. An `OK` item becomes `AVAILABLE`; a `DAMAGED` item becomes `DAMAGED` and a `MISSING` item `LOST`, and the damage fee of its type is added to the `fees_total` of the booking: the incident is recorded on the booking of the player, and the amount due goes up. The answer is the booking details.

Refusals, nothing saved: `404 RENTAL_NOT_FOUND` (not an item handed out for this booking), `409 ALREADY_RETURNED`, `404 BOOKING_NOT_FOUND`. The booking row is locked during the return (`SELECT ... FOR UPDATE`): an item cannot be returned twice. In the front end, the booking details page links to "Record the return" (`/staff/bookings/:id/return`): one choice OK / Damaged / Missing per item, then "Validate the return".

## Database

PostgreSQL 16 runs in Docker (`docker-compose.yml`), on port **5433** of your machine so it does not clash with a locally installed PostgreSQL. The schema is managed with Prisma (`backend/prisma/schema.prisma`) and follows the SDD, section 4.1: `users`, `courts`, `court_closures`, `opening_hours`, `pricing_rules`, `settings`, `bookings`, `booking_equipment`, `equipment_types`, `equipment_items`, `rentals`, `notifications`, `audit_logs`.

| Command (from `/backend`) | Description |
| --- | --- |
| `npx prisma migrate dev` | Apply the migrations (and create a new one after a schema change) |
| `npx prisma db seed` | Insert the starting data; safe to run several times |
| `npx prisma studio` | Browse the data in a web UI |

**Prisma middleware** (`src/config/prismaMiddleware.js`), the equivalent of Mongoose `pre` and `post` hooks, runs around every query of the shared client (`src/config/db.js`):

- **Emails in lowercase**: before any query on `User` or `LoginAttempt`, the email of `data`, `where`, `create` and `update` is trimmed and lowercased. Whatever code writes or looks up a user (the API, the seed, a future page), the database only holds lowercase emails, and the unique index refuses `ADA@example.com` when `ada@example.com` exists.
- **Slow queries**: the time of every query is measured, and a query slower than `SLOW_QUERY_MS` (500 ms by default) is logged, e.g. `[slow query] Booking.findMany took 640 ms`.

The seed creates 4 courts, opening hours 08:00-23:00 every day, peak (40 €/h) and off-peak (28 €/h) pricing rules, the booking parameters (3 active bookings, 14-day window, 24 h cancellation deadline), 3 equipment types with 24 items, and two accounts: `admin@padelbook.local` and `staff@padelbook.local`.

Integrity rules of the SDD (section 4.2) are enforced by PostgreSQL itself, in the first migration: the `no_overlap` exclusion constraint refuses two confirmed bookings that overlap on the same court, and CHECK constraints refuse a booking that ends before it starts or that has neither a player nor a guest.

**Query helpers** (`src/utils/queryHelpers.js`), the equivalent of Mongoose query helpers: each one returns a piece of `where` that the repositories combine, so a rule is written once. For example `prisma.booking.findFirst({ where: { courtId, ...confirmedOverlapping(from, to, { exceptId }) } })`.

| Helper | Rows |
| --- | --- |
| `active()` | `isActive: true` (courts, equipment types, users) |
| `confirmed()`, `notCancelled()` | Bookings that hold their slot; bookings shown in a planning |
| `overlapping(from, to)` | Periods crossing `[from, to)`; two periods that only touch do not overlap, like in `no_overlap` |
| `startingIn(from, to)` | Rows starting in `[from, to)` |
| `confirmedOverlapping(from, to, { exceptId })` | Confirmed bookings crossing `[from, to)`, except an optional booking |

The backend tests need the PostgreSQL container to be running. They use a separate `padelpass_test` database, created and migrated automatically, so they never touch the development data.

### Inspect the database with psql

`psql`, the PostgreSQL shell, is already inside the container: nothing to install. From the root:

```bash
docker compose exec db psql -U padelpass padelpass
```

| Command | Description |
| --- | --- |
| `\l` | List the databases (`padelpass`, and `padelpass_test` once the tests ran) |
| `\dt` | List the tables |
| `\d bookings` | Columns, indexes and constraints of a table (e.g. `no_overlap`) |
| `SELECT count(*) FROM courts;` | Count the rows of a table |
| `SELECT id, name, is_active FROM courts;` | Read rows (columns use `snake_case`) |
| `\q` | Quit |

### Why PostgreSQL and not MongoDB

Lab 7 of the course uses MongoDB Atlas and Mongoose. PadelPass keeps PostgreSQL, chosen in the SDD (sections 3.2 and 4.2), because two rules depend on it: the `no_overlap` exclusion constraint makes the database itself refuse two overlapping bookings, and the stock of equipment is checked inside transactions with row locks (`SELECT ... FOR UPDATE`). The concepts of the lab map to the project as follows:

| Lab 7 (MongoDB) | PadelPass (PostgreSQL) |
| --- | --- |
| Atlas cluster, `MONGO_URI` | PostgreSQL in Docker, `DATABASE_URL` |
| `connectToDb()`, `Connected to MongoDB: <db>` | `src/config/connection.js`, `Connected to PostgreSQL: <db>` |
| `mongosh` | `psql` (above) |
| Mongoose schema and model | Prisma schema (`prisma/schema.prisma`) |
| Model, controller, routes | `modules/<name>/`: routes, controller, service, repository |

Only the repositories talk to the database, so moving to MongoDB would mean rewriting the repositories and the test helpers, not the controllers, the services or the routes.

## Scheduled jobs

When the backend starts (`npm run dev` or `npm start`), `server.js` also starts a job with node-cron (`src/jobs/reminders.job.js`), every 15 minutes, Paris time:

- **Booking reminders** (FR-31, AC-13): an email to the player of each confirmed booking that starts in 24 hours (± 15 minutes). Each reminder is logged in `notifications` with the type `BOOKING_REMINDER`, so a booking is reminded only once; a `FAILED` email is tried again at the next run while the booking is still in the window. Cancelled bookings and guest bookings get no reminder.

The tests never start the job: they use `app.js`, and only `server.js` starts it.

## Typed props (PropTypes)

Components that receive data from a page declare their props with [prop-types](https://www.npmjs.com/package/prop-types), for example `src/components/StaffRow.jsx` (one staff account and its actions, used by the staff accounts page): the shape of `account` (id, names, email, role among `STAFF`, `EQUIPMENT_MANAGER`, `ADMIN`, status) and the two actions `onChangeRole` and `onToggleActive`.

React 19 no longer checks `propTypes` when it renders: a wrong prop shows no warning in the browser. So the declaration is checked by the tests instead: `StaffRow.test.jsx` calls `PropTypes.checkPropTypes` with valid props, a missing prop, a wrong type and an unknown role.

## Scripts (from the root)

| Command                 | Description                                     |
| ----------------------- | ----------------------------------------------- |
| `npm run dev`           | Start backend and frontend                      |
| `npm run lint`          | ESLint + Prettier check on both apps            |
| `npm test`              | Vitest on both apps (Supertest for the API)     |
| `npm run test:coverage` | The tests with their coverage; fails below 80 % |
| `npm run format`        | Format both apps with Prettier                  |

The same `dev`, `lint`, `test`, `test:coverage` and `format` scripts exist inside `/backend` and `/frontend`. `test:coverage` prints a table per file and writes a browsable report in `backend/coverage/index.html` and `frontend/coverage/index.html` (not committed).

## Continuous integration

GitHub Actions (`.github/workflows/ci.yml`) runs on every pull request, and on `main` after each merge. Two jobs run in parallel, one per app: `npm ci`, `npm run lint`, `npm run test:coverage`. A job fails when a test fails or when the coverage of lines, branches, functions or statements goes below 80 %. The backend job starts a PostgreSQL service container for the API tests. A pull request can only be merged when both checks are green.

## Deployment

The test environment is deployed online (SDD 3.3), so the product owner can review each increment:

| Part | Where | Configuration |
| --- | --- | --- |
| Front end | Vercel, root directory `frontend` | `frontend/vercel.json` |
| API | Render, Docker web service, root directory `backend` | `backend/Dockerfile` |
| Database | Render PostgreSQL 16 | `DATABASE_URL` of the API |

- **One address for the browser.** Vercel forwards `/api/*` to Render (`rewrites` of `vercel.json`), so there is no CORS and the `SameSite=Strict` login cookie belongs to the Vercel address. Answers of the API are never cached by Vercel. Every other path opens `index.html`, so a React route such as `/staff/planning` can be opened directly.
- **Automatic.** A merge on `main` deploys both parts once the CI is green: "After CI Checks Pass" on Render, Deployment Checks (`backend` and `frontend`) on Vercel. The branches `feature/*` are not deployed.
- **At each start of the API**: `prisma migrate deploy`, then `node prisma/seed.js --if-empty` (starting data in a new database only), then the server. If a step fails, Render keeps the previous version online.
- **Check**: `GET /api/health` answers `200` on the API, and through Vercel.

The secrets only exist in the settings of Render, never in the repository, and differ from the values of `.env.example`. Variables of the API on Render:

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Internal Database URL of the Render database |
| `JWT_SECRET` | Long random value, generated by Render |
| `SEED_ADMIN_PASSWORD`, `SEED_STAFF_PASSWORD` | Strong passwords of the two first accounts |
| `APP_URL` | Address of the front end on Vercel, without a final `/` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Mailtrap inbox, port `2525` (Render blocks 25, 465 and 587 on free services). Without `SMTP_HOST` the emails are printed in the logs of Render |
| `MAIL_FROM`, `CLUB_PHONE` | As in `.env.example` |

`PORT` is set by Render and `NODE_ENV=production` by the Dockerfile. Free offers: the API sleeps after 15 minutes without a request (about one minute to wake up, and the reminder job does not run meanwhile), and the free database expires after 30 days.

## Git workflow

- One branch per story: `feature/PAD-<n>-<short-desc>`, created from an up-to-date `main`.
- Commits: `feat(PAD-<n>): ...`, `test(PAD-<n>): ...`, `chore(PAD-<n>): ...`.
- One pull request per story, titled `PAD-<n> | <story title>`, reviewed and approved by another member before merging.
- Nobody pushes to `main` directly.
