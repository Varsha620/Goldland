# Goldland remote demo handoff

## Shop setup

| Device | Role |
| --- | --- |
| Upstairs computer | Candidate to run the Goldland server and shared SQLite database. Confirm its current role and permission to install alongside existing software first. |
| Billing computer | Opens Goldland in a browser with a billing login. |
| Accountant and owner computer | Opens the same Goldland address with named office logins. |
| Separate branch | Scope to confirm. Decide whether it must share the main shop's live stock and bills during the demo. |

The always-on upstairs computer may be hosting the current application or an essential service. Its role is unconfirmed. Keep the existing shop system running. Install Goldland in a separate folder, with its own data directory and port, if the shop approves the machine.

## Send the complete demo online

Send the versioned ZIP and this guide through the submission portal or a private file-sharing link. The ZIP contains the runnable application. It seeds sample data on first launch.

- **One-PC review** — Extract the ZIP on the accountant's PC with Node.js 22 installed. From the extracted folder, run `npm.cmd run demo:january` and open [localhost:4183](http://localhost:4183) on that same PC. The console displays the sample logins once. This is the quickest remote handoff.
- **Shared main-shop trial** — Arrange a remote setup call and have the shop authorize the host install. Run one instance on the upstairs PC or another approved always-on host. Give billing and office staff the same trusted HTTPS address on the shop network. Use a separate sample database and give each user an appropriate account. Follow the host configuration in [the runbook](SHOP_PILOT_RUNBOOK.md), substituting the upstairs host and the actual billing and office PCs.
- **Separate branch on the same database** — If required during the trial, use a hosted HTTPS deployment with persistent SQLite storage, or have shop IT set up private connectivity between the sites. Confirm whether both branches may sell from the same stock or need separate locations, permissions and reports. A link to localhost or the main shop LAN will not work at the branch.

## Acceptance on the setup call

1. Billing and office open the same address and sign in separately. Verify the billing account cannot open owner-only functions.
2. Office creates a sample item and posts its barcode. Billing types part of it, selects the match, and checks the weights.
3. Billing posts a split-payment invoice. Office reopens it and checks figures and stock. Test a duplicate barcode sale and print the customer copy on the billing printer.
4. Restart the upstairs host and verify both PCs can reconnect. Create an encrypted backup and validate a separate restored copy before using client records.

## Updates from another district

Agree on a remote support session with the client for installs and updates. Back up the sample SQLite database, keep the old release folder, and start the new release using the same data directory. Confirm sign-in, the prior invoice and stock after the update. Browser users keep the same shop URL. If a branch is outside the trial, leave it on the current setup.

## Original plan for final installation and remote access

- With the owner's approval, give the developer a separate, named **read-only Goldland account** to review sales, stock and approved reports from another district. The owner decides which branches and customer details are visible. Enforce permissions on the server for every endpoint. Block posting, editing, reversing, staff administration, backup and restore, and restrict exports unless the owner approves them. Record access and provide a way for the owner to revoke it.
- Use an owner-approved private connection and trusted HTTPS for that account. Keep maintenance access separate and use it only during agreed remote support sessions. The read-only role and private connection are pending.
- Confirm whether the distant branch needs shared access and how locations, stock and permissions should be handled before connecting it.

### Confirm about the upstairs PC before setup

1. Ask the owner or current vendor what the PC runs today. Identify the existing software, any database or sync service, which shop or branch devices depend on it, and who maintains it.
2. Confirm the Windows version, admin contact, available local disk, normal uptime, power backup, and whether it can restart after a power cut. Confirm permission to install Goldland alongside the existing system and agree on a maintenance window.
3. Have shop IT confirm the LAN hostname or reserved address, existing ports and firewall rules, internet access, and approved private connection method. Verify that the billing and accountant PCs can reach the intended Goldland address, and test a separate remote connection from outside the shop.
4. Agree on separate Goldland release, data and backup folders, a non-conflicting port, and a dedicated service account. Leave the existing application's database and configuration alone. Verify backup and restore with sample data before entering live records.
5. Confirm named owners for remote-access approval, support, access review and revocation. Verify that the developer account can view its approved reports and that attempts to change data are denied.
