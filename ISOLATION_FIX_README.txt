Z STAR TRADER - STRICT PER-ACCOUNT DATA ISOLATION (browser side)

PROBLEM
The dashboard kept deposit / withdrawal / passkey / VIP / balance data in shared browser
localStorage keys (finorix_*). In the same browser, account B could see account A's data.
The server was already correct (the Admin panel showed the right data per user).

FIX (index.html only - server.js unchanged)
1. Every dashboard finorix_* key is now stored under the logged-in user's server ID
   (acct:<USER-ID>:finorix_...). Another account cannot read it at all.
2. Login/Register now reloads the page, so the dashboard starts with a clean memory.
3. Logout destroys the dashboard frame, so nothing stays in memory.
4. If another tab logs in/out or changes account, this tab reloads automatically.
5. Old shared finorix_* keys are deleted once on first load (they were the mixed data).
   Balances / withdrawals / VIP are re-synced from the server after login.

HOW TO UPDATE
Replace only index.html in your existing folder (keep data.json), restart node server.js,
then press Ctrl+F5 in the browser once.
