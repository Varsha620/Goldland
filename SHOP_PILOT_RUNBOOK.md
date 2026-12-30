# Goldland one-month shop pilot

Use one Windows office host and two billing computers. The office PC runs Goldland and keeps the shared SQLite database on local storage. All three computers use the same HTTPS address. Complete the [remote acceptance checklist](SHOP_PILOT_ACCEPTANCE.md) with a separate rehearsal database before using client stock or taking payments.

## 1. Prepare the office host and HTTPS

1. Put the full release in a stable local folder and install a supported Node.js release with `node:sqlite` (the development rehearsal used Node 22). Run `npm.cmd run build` from the release folder. The office host runs `server.mjs` from that folder and needs the server, core modules and assets. Record the Git revision or release identifier.
2. Reserve an office LAN IPv4 address on the router and arrange private DNS for the shop's certificate hostname. Use a shop-owned hostname with a certificate issued by an already trusted CA, or the shop IT team's managed CA with trust deployed to all three computers. Keep the PEM certificate chain and private key on the office host. The certificate must match the exact hostname in the URL and remain valid throughout the trial. Verify the URL from all three computers without accepting a browser warning.
3. Create `C:\GoldlandData` and subfolders `tls`, `backup`, and `restore`. Grant access only to the host service account and designated administrators. Use local storage outside OneDrive and shared drives. Keep the machine powered, connected to the shop LAN, and awake during billing hours. Enable disk encryption and keep its recovery details with shop IT.
4. In PowerShell, from the release folder, set the following for the rehearsal. Replace the example hostname and supply the shop's certificate files.

   ```powershell
   Remove-Item Env:GOLDLAND_LOCAL_DEMO -ErrorAction SilentlyContinue
   $env:PORT = '4443'
   $env:GOLDLAND_PILOT_ORIGIN = 'https://goldland.shop.example:4443'
   $env:GOLDLAND_PILOT_DB = 'C:\GoldlandData\rehearsal.sqlite'
   $env:GOLDLAND_TLS_CERT = 'C:\GoldlandData\tls\fullchain.pem'
   $env:GOLDLAND_TLS_KEY = 'C:\GoldlandData\tls\privkey.pem'
   npm.cmd start
   ```

5. The server listens on `127.0.0.1:4443`. Ask the shop's Windows administrator to forward TCP on the reserved LAN address to loopback. In elevated PowerShell, substitute the actual addresses in this example. TLS is handled by Goldland end to end. Keep the listener private to the shop LAN, with no internet router forwarding.

   ```powershell
   $goldlandOfficeIp = '192.168.10.20'
   $goldlandBillingIps = @('192.168.10.21', '192.168.10.22')
   New-NetFirewallRule -Name 'GoldlandShopPilot' -DisplayName 'Goldland shop pilot' `
     -Direction Inbound -Action Allow -Profile Private -Protocol TCP `
     -LocalAddress $goldlandOfficeIp -LocalPort 4443 -RemoteAddress $goldlandBillingIps
   netsh interface portproxy add v4tov4 listenaddress=$goldlandOfficeIp listenport=4443 connectaddress=127.0.0.1 connectport=4443
   netsh interface portproxy show v4tov4
   ```

   Assign reservations to both billing computers if using these address-scoped rules. Verify the office browser can reach its own LAN address and that broader firewall rules do not expose the listener. Use the single hostname on all three computers. Configure Windows Task Scheduler to run the same startup commands under a dedicated Windows account at startup, with the release directory as its working directory, restart on failure, and one running instance. Confirm recovery by rebooting during the rehearsal. [Windows TCP forwarding](https://learn.microsoft.com/en-us/windows-server/networking/technologies/netsh/netsh-interface-portproxy) · [Windows firewall rules](https://learn.microsoft.com/en-us/powershell/module/netsecurity/new-netfirewallrule)

## 2. Provision staff accounts

Use one named `admin` for the office and one named `billing` for each counter operator. Repeat this PowerShell block for each account and for the live database at cutover. Use a unique password of at least 15 bytes. The password is prompted and passed through standard input. Enter a strong ASCII passphrase when using Windows PowerShell's default pipe encoding.

```powershell
$goldlandUser = Read-Host 'Staff username'
$goldlandRole = Read-Host 'Role (admin or billing)'
$goldlandSecret = Read-Host 'Staff password' -AsSecureString
try {
  ([pscredential]::new($goldlandUser, $goldlandSecret)).GetNetworkCredential().Password |
    node --preserve-symlinks-main scripts/pilot-create-staff.mjs $env:GOLDLAND_PILOT_DB $goldlandUser $goldlandRole
  if ($LASTEXITCODE -ne 0) { throw 'Staff account creation failed.' }
} finally {
  $goldlandSecret.Dispose()
}
```

Have staff sign in at the HTTPS address and use the regular workspace. Use `/pilot/tools` for office setup and reconciliation. Assign a named operator to hold the backup key and a person to act on discrepancies during the month.

## 3. Load and reconcile opening stock

Use [the sample JSON](pilot/opening-stock-sample.json) in rehearsal only. For live stock, get a signed count from the shop at a single cutoff. Preserve leading zeros by keeping barcodes as strings. Use `qty` for pieces under the barcode, `grossUnits` and `stoneUnits` as whole multiples of 0.0001 g, and `sharedRate: true` or an explicit `ratePaise` per gram. For example, 2.2500 g is `22500`. Enter the approved shared metal rate in Pilot Tools before validating rows that use it. Arrange a separate verified import mapping for stock outside this tagged intake format.

1. In Pilot Tools → Tagged Stock Intake, enter a unique batch reference, select the JSON, and click **Validate opening stock**. Reconcile source row count, piece count, gross, stone and net totals. Resolve missing or duplicate barcodes before posting. Retain the approved input and batch reference.
2. Click **Post validated opening stock** once. If the connection drops, use the existing retry action and confirm the original batch in the register before starting another import. In rehearsal, validate the same barcodes again and confirm that they are rejected.
3. Open Stock Register and verify weights and pieces against the signed count. Check barcode history for the opening movement. Have each billing counter type a sample barcode into Sales Invoice and verify the autofilled item and weights. Reconcile totals and back up the opening balances before the first live sale.

## 4. Backup, restore and daily close

To enable **Utilities → Backup & Restore**, set `GOLDLAND_RECOVERY_DIR` to the restricted archive folder and `GOLDLAND_RECOVERY_KEY` to the path of the key file generated with the recovery command below. Restart the office host with those settings. **Create Backup** stores an encrypted archive on the office PC. **Restore Copy** accepts its filename and validates a separate SQLite copy in the same folder. Use the recovery procedure below when switching the office host to a verified restored database.

**Utilities → Day Lock** uses the signed-in office administrator. Select the inclusive accounting date range and press **Lock**. Record the period in the close checklist. An administrator can reopen the period with **Unlock**.

### Transfer older browser-local Sales Orders

Open the [local order export page](http://localhost:4184/export-legacy-orders) in the same browser profile and origin that saved the older orders. If the records were saved at a different hostname or port, serve `scripts/export-legacy-orders.html` from that original address before exporting. Keep the download restricted to the office. It contains order and customer details. The export leaves browser storage intact.

Run a preview against the intended existing pilot database. Match customer IDs to the shared customer master before importing. For a verified code change, add a `customerMap` object next to `state` in the export, with old IDs as keys and shared IDs as values. Compare the reported legacy balance and available amount for each order against the original records.

```powershell
node scripts/import-legacy-orders.mjs $env:GOLDLAND_PILOT_DB 'C:\GoldlandData\goldland-browser-orders.json'
node scripts/import-legacy-orders.mjs $env:GOLDLAND_PILOT_DB 'C:\GoldlandData\goldland-browser-orders.json' --apply
```

Take an encrypted backup before applying the import. Re-importing the same source skips its orders, advances, and refunds. A changed record under an already imported ID or an unresolved order link stops the batch. The import carries the older advance balances into F5 and avoids posting new copies of historical receipts or refunds. Reconcile the corresponding opening Customer Advances balance separately before using the imported orders in live billing.

### Recovery procedure

Create a recovery key once. Keep that key in separate controlled custody from the archive, with a securely retained second copy. Back up after opening stock and at close each day. Write backup and restore outputs to local NTFS storage for the recovery tool's hard-link publication step, then copy the encrypted archive to a second approved storage location. Set the scheduled backup task under an account with the minimum required access and check its exit status and archive date daily. Use new destination filenames for each backup and restore.

```powershell
$goldlandKey = Read-Host 'Full recovery key path on the restricted key store'
# Run key creation once, then use the existing key for scheduled backups.
npm.cmd run pilot:recovery -- key $goldlandKey
$goldlandDay = Get-Date -Format 'yyyyMMdd-HHmmss'
$goldlandArchive = "C:\GoldlandData\backup\pilot-$goldlandDay.glbk"
npm.cmd run pilot:recovery -- backup $env:GOLDLAND_PILOT_DB $goldlandArchive $goldlandKey
npm.cmd run pilot:recovery -- restore $goldlandArchive "C:\GoldlandData\restore\check-$goldlandDay.sqlite" $goldlandKey
```

After a restore, start Goldland against the restored copy in an isolated rehearsal window. Sign in again with all three accounts and compare invoice IDs, saved print figures, payments by mode, ledger balances and stock. For a real recovery, pause billing, retain the original database and logs, validate the restored copy, and only then point the startup task at the verified copy. Reconcile any paper transactions recorded after the backup before resuming billing.

Each evening, the office records invoice count and total, returns, payments by mode, outstanding balances, stock movements and unresolved exceptions. Compare with cash/card settlement and spot-check barcode histories. Record the archive filename and backup outcome. At the end of the trial, reconcile the final ledger and stock, retain a final verified backup, and record the client's decision on continuing the pilot.
