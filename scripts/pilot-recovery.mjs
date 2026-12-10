import { backUpPilot, createRecoveryKey, restorePilot } from "../core/pilot-recovery.mjs";

const [command, ...args] = process.argv.slice(2);
try {
  if (command === "key" && args.length === 1) {
    await createRecoveryKey(args[0]);
    console.log("Goldland recovery key created.");
  } else if ((command === "backup" || command === "restore") && args.length === 3) {
    const [source, destination, keyFile] = args;
    const operation = command === "backup" ? backUpPilot : restorePilot;
    await operation({ source, destination, keyFile });
    console.log(command === "backup" ? "Encrypted Goldland backup created." : "Goldland database restored and verified.");
  } else {
    console.error("Usage: npm run pilot:recovery -- key <key-file>");
    console.error("       npm run pilot:recovery -- backup <pilot-db> <backup-file> <key-file>");
    console.error("       npm run pilot:recovery -- restore <backup-file> <new-pilot-db> <key-file>");
    process.exitCode = 1;
  }
} catch (error) {
  console.error(error.code === "EEXIST" ? "The destination already exists. Choose a new path." : error.message);
  process.exitCode = 1;
}
