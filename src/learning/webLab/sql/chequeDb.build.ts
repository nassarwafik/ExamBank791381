// WL — the training database, built once by RUNNING its script in the teaching engine; every editor works on its own copy.
import { CHEQUE_DB_SCRIPT } from "./chequeDb";
import { cloneDatabase, createDatabase, runScript, type Database } from "./engine";

let built: Database | null = null;
/** A fresh copy of «ChequeDB». Throws if the committed script no longer runs (a test pins that it does). */
export function freshChequeDb(): Database {
  if (!built) {
    const db = createDatabase();
    const r = runScript(db, CHEQUE_DB_SCRIPT);
    if (r.error) throw new Error("ChequeDB script failed: " + r.error.message);
    built = db;
  }
  return cloneDatabase(built);
}
