# Goldland January demo

This release is for the client's shop-PC trial with sample records. The regular Goldland screens open after staff sign-in. Use the trial to collect feedback before the February office installation.

Start with the [actual shop topology and remote handoff](SHOP_DEMO_HANDOFF.md). The earlier two-billing-session rehearsal is a concurrency test. The main shop has one billing PC, one accountant and owner PC, and one upstairs computer whose existing role needs confirmation.

## December 31 submission

**If the client needs a link**, use a private, authenticated HTTPS deployment with its own sample database. Share the stable HTTPS address and send reviewer credentials separately. The production server needs a hostname-matched certificate, a protected persistent volume for SQLite, and backups. Use the environment variables in the [office host runbook](SHOP_PILOT_RUNBOOK.md) for the server process. A hosting administrator handles the HTTPS ingress to the loopback listener. Verify the URL and sign-in from outside the host before sharing.

To initialize the hosted sample database, set `GOLDLAND_JANUARY_DATA` to its persistent data folder and run `npm run demo:january -- --prepare-only` in a private console. Preserve the generated sign-ins securely and set `GOLDLAND_PILOT_DB` to that folder's `sample.sqlite` when starting the HTTPS server with `npm start`.

**If the client accepts a download**, send the versioned ZIP. On the shop PC, extract the full archive, install Node.js 22 or a supported version with SQLite, and run `npm.cmd run demo:january` in the extracted folder. Open [Goldland on that PC](http://localhost:4183). The first launch creates the sample database, loads a ring and a pair of earrings, and displays three generated staff passwords once in the console. Sign in with separate browser profiles for the office and both billing users. The laptop's localhost URL only works on the laptop. Each PC running its own copy has its own sample database.

For reviewing from three shop computers with shared data, use the same hosted HTTPS URL on all three or have the shop administrator set up the private office host. [Three-computer checklist](SHOP_PILOT_ACCEPTANCE.md)

## January updates

### Update the portable demo on the accountant PC

The v0.1.5 to v0.1.6 upgrade was tested with a saved invoice, payment, stock deduction and all three original demo logins. They carried over when both extracted releases used the same data folder.

1. Use the same accountant PC and Windows account. Close the old Goldland command window.
2. Paste `%LOCALAPPDATA%\Goldland` into File Explorer. Copy the `JanuaryDemo` folder to a safe place for backup. Leave the original folder in place.
3. Right-click the new ZIP and choose **Extract All**. Extract it to a new folder alongside the previous release.
4. Open the new folder and double-click **Start Goldland Demo**.
5. Use the existing username and password. Reopen a previously saved bill and check its barcode in **Stock Register**.

If the login or bill is missing, stop before entering any new transactions and contact support.

The updated launcher lists the demo usernames on each start. Existing passwords carry over. If they are forgotten, close the local demo and double-click **Reset Demo Passwords**. This replaces the three demo passwords, signs out their active sessions and preserves bills and stock. Save the newly displayed passwords privately.

### Render deployment settings

Create a Render Node Web Service connected to a private Goldland repository and select a paid instance with a persistent disk mounted at `/var/data`. Turn off automatic deploys during the trial. Use Node 22, build command `npm run build`, and start command `npm run demo:january -- --prepare-only && npm start`. Render terminates HTTPS.

Set `GOLDLAND_RENDER_HTTPS=1`, `GOLDLAND_JANUARY_DATA=/var/data`, `GOLDLAND_PILOT_DB=/var/data/sample.sqlite`, and `GOLDLAND_PILOT_ORIGIN` to the exact HTTPS service origin with no trailing slash. Enter three distinct initial passwords in Render secrets under `GOLDLAND_DEMO_PASSWORD_OFFICE`, `GOLDLAND_DEMO_PASSWORD_BILLING_1`, and `GOLDLAND_DEMO_PASSWORD_BILLING_2`. Initialization uses these only to create a new sample database. Later deployments reuse the existing staff accounts and records.

### Release procedure

1. Keep the client on one stable HTTPS URL or one stable data folder. The downloadable demo defaults to `%LOCALAPPDATA%\Goldland\JanuaryDemo\sample.sqlite`. The hosted demo uses its configured persistent SQLite path.
2. Record feedback with the screen, sample document, and expected result. Assign each tested update a new release number.
3. Before switching builds, take an encrypted SQLite backup and rehearse the upgrade on a restored copy. Verify sample sign-in, invoice reopen, stock balances, and any screens changed in the update.
4. Extract or deploy the new release separately, then restart using the existing data path. Retain the prior release and its matching backup. If a data migration prevents rollback in place, restore its matching backup into a separate location before switching.

From the development project, create the next download with `npm.cmd run demo:package -- 0.1.3`. The ZIP contains the server and browser source required to run it. The packager excludes laptop databases, credentials and private keys.

## February installation

Use customer-approved opening balances and stock with a fresh production database on the office host. Keep the January sample environment available for reference. Confirm trusted HTTPS, permissions, physical printing, backups and recovery across the office PC and both counters before taking live transactions.

[Office host and recovery runbook](SHOP_PILOT_RUNBOOK.md) · [Pilot gaps and decisions](PILOT_GAPS_AND_QUESTIONS.md)
