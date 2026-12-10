export class JournalConflict extends Error {}

export function installJournal(db, transaction) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS pilot_journal (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      reference TEXT NOT NULL,
      posted_by TEXT NOT NULL,
      posted_at TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS pilot_journal_lines (
      journal_id TEXT NOT NULL REFERENCES pilot_journal(id),
      line_no INTEGER NOT NULL,
      account TEXT NOT NULL,
      debit_paise INTEGER NOT NULL CHECK (debit_paise >= 0),
      credit_paise INTEGER NOT NULL CHECK (credit_paise >= 0),
      PRIMARY KEY (journal_id, line_no)
    ) STRICT;
  `);
  const select = db.prepare("SELECT id, date, reference, posted_by AS postedBy, posted_at AS postedAt FROM pilot_journal WHERE id = ?");
  const selectLines = db.prepare("SELECT account, debit_paise AS debitPaise, credit_paise AS creditPaise FROM pilot_journal_lines WHERE journal_id = ? ORDER BY line_no");
  const insert = db.prepare("INSERT INTO pilot_journal VALUES (?, ?, ?, ?, ?)");
  const insertLine = db.prepare("INSERT INTO pilot_journal_lines VALUES (?, ?, ?, ?, ?)");
  const balances = db.prepare(`
    SELECT account, SUM(debit_paise) AS debitPaise, SUM(credit_paise) AS creditPaise,
           SUM(debit_paise - credit_paise) AS balancePaise
    FROM pilot_journal_lines GROUP BY account ORDER BY account
  `);
  function getJournal(id) {
    const entry = select.get(id);
    return entry ? { ...entry, lines: selectLines.all(id).map((row) => ({ ...row })) } : null;
  }
  return {
    getJournal,
    postJournal({ id, date, reference, postedBy, lines }) {
      const isoDate = /^\d{4}-\d{2}-\d{2}$/.test(date) && new Date(date + "T00:00:00Z");
      if (!isoDate || !Number.isFinite(isoDate.getTime()) || isoDate.toISOString().slice(0, 10) !== date) {
        throw new TypeError("Enter a valid journal date.");
      }
      const entries = lines.map(({ account, debitPaise = 0, creditPaise = 0 }) => {
        if (typeof account !== "string" || !account.trim() || account.length > 120 ||
            [debitPaise, creditPaise].some((amount) => !Number.isSafeInteger(amount) || amount < 0)) {
          throw new TypeError("Enter a valid account and non-negative paise amounts.");
        }
        return { account: account.trim(), debitPaise, creditPaise };
      });
      const debit = entries.reduce((sum, line) => sum + line.debitPaise, 0);
      const credit = entries.reduce((sum, line) => sum + line.creditPaise, 0);
      if (!debit || !Number.isSafeInteger(debit) || credit !== debit) throw new TypeError("Debit and credit totals must match.");
      return transaction(() => {
        const existing = getJournal(id);
        if (existing) {
          if (existing.date !== date || existing.reference !== reference || existing.postedBy !== postedBy ||
              JSON.stringify(existing.lines) !== JSON.stringify(entries)) {
            throw new JournalConflict("Journal ID already belongs to a different posting.");
          }
          return existing;
        }
        insert.run(id, date, reference, postedBy, new Date().toISOString());
        for (const [index, line] of entries.entries()) insertLine.run(id, index, line.account, line.debitPaise, line.creditPaise);
        return getJournal(id);
      });
    },
    getJournalBalances() {
      return balances.all().map((row) => ({ ...row }));
    }
  };
}
