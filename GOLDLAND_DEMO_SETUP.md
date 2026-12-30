# Goldland demo setup

## Use the prepared laptop demo

Open [Goldland on the demo laptop](http://localhost:4183). Sign in as `demo-office`, `demo-billing-1`, and `demo-billing-2` in three separate browser profiles so each session keeps its own sign-in. Use the demo password supplied separately. Open the [walkthrough](GOLDLAND_WALKTHROUGH.md) for the saved document numbers and expected figures.

The laptop address is reachable from that computer. For an online submission, attach the walkthrough and this guide. If the portal requires an interactive URL, configure an HTTPS host with a sample database and share the reviewer’s credentials separately.

## Start a separate sample installation

Use an extracted copy of the full Goldland project on Windows with Node.js 22 or a supported newer release that includes `node:sqlite`. Start in the project folder. The commands below create staff accounts in the sample database used by the local demo. Run them in a separate copy when rehearsing with fresh data.

```powershell
New-Item -ItemType Directory -Force dist/.local-demo | Out-Null
$goldlandDemoDb = Join-Path (Get-Location) 'dist/.local-demo/laptop-demo.sqlite'
foreach ($goldlandAccount in @(
  @{ User = 'demo-office'; Role = 'admin' },
  @{ User = 'demo-billing-1'; Role = 'billing' },
  @{ User = 'demo-billing-2'; Role = 'billing' }
)) {
  $goldlandSecret = Read-Host "Password for $($goldlandAccount.User)" -AsSecureString
  $goldlandPlain = [System.Net.NetworkCredential]::new('', $goldlandSecret).Password
  $goldlandPlain | node scripts/pilot-create-staff.mjs $goldlandDemoDb $goldlandAccount.User $goldlandAccount.Role
  $goldlandExit = $LASTEXITCODE
  Remove-Variable goldlandPlain, goldlandSecret
  if ($goldlandExit -ne 0) { throw 'Could not create the demo account.' }
}
$env:GOLDLAND_LOCAL_DEMO = '1'
$env:PORT = '4183'
npm.cmd start
```

On a fresh installation, use the office account to create a training supplier and set the shared metal rate in **Pilot Tools**. Save a sample Purchase Invoice, then use **Edit** to revise it before selling its stock. The walkthrough explains how to prepare the same item at both counters. A fresh database starts with its own records and figures. Use the prepared laptop demo to review the exact figures in the walkthrough.

For the January shop check, follow the [office-host runbook](SHOP_PILOT_RUNBOOK.md) and [three-computer acceptance checklist](SHOP_PILOT_ACCEPTANCE.md).
