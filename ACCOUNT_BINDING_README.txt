ACCOUNT-BOUND REQUEST APPROVAL

Every registered account has a unique server-side user ID. Deposit and withdrawal requests are created using the authenticated session, not a Gmail/name supplied by the browser. Admin approval looks up the original request and applies the passkey/status/balance change only to that exact user ID.

A saved backup passkey is permanently assigned to the first account that activates it. The server enforces a one-account limit even if an older data.json contains a higher dashboard limit. A different account attempting to use the same passkey is rejected. Withdrawal and VIP passkey lookups are also scoped to the request owner user ID.

Keep data.json backed up before replacing server files. This is a local prototype; before public hosting, configure a strong ADMIN_PASSWORD, HTTPS, secure deployment and a production database.
