Z STAR TRADER - INTEGRATED LOCAL PACKAGE
========================================

1. Extract the ZIP to a normal folder (do not run inside the ZIP).
2. Install Node.js 26 or newer if it is not already installed.
3. Double-click start.bat. It checks server.js, starts the server if needed, and opens Website, Admin, and Health in browser tabs.
4. For VPS deployment, follow VPS_DEPLOYMENT_GUIDE.txt and use start-vps.sh on Linux.
4. Website: http://localhost:3100/
5. Admin panel: http://localhost:3100/admin

ADMIN PASSWORD
Default for first run: ZOH@IB112233SARWAR1
Change it before sharing the server publicly by setting ADMIN_PASSWORD in the Windows environment before starting Node:
  set ADMIN_PASSWORD=Your-Long-Unique-Password
  node server.js

DATA
The server creates data.json automatically. Keep a backup of this file.
Passwords are stored as salted scrypt hashes; the admin panel intentionally does not reveal raw passwords.
The database is a local JSON file for this portable package. For public production hosting, use HTTPS, a unique ADMIN_PASSWORD of at least 16 characters, persistent storage, and regular backups. See VPS_DEPLOYMENT_GUIDE.txt.

NETWORK / MOBILE
For another device on the same Wi-Fi/LAN, open http://YOUR-LAPTOP-IP:3100/
Allow Node.js through Windows Firewall on private networks. Do not expose port 3100 directly to the public internet.

CURRENT FLOWS
- Register/login are verified by the server, not browser localStorage.
- Admin can search users, assign passkeys, update simulated balances, and delete users.
- Dashboard passkey unlock checks the server.
- Deposit submission is sent to the server and remains PENDING until Admin explicitly approves or rejects it.
- Withdrawal and referral-withdrawal submissions remain PENDING until Admin explicitly approves or rejects them; withdrawal approval creates a VIP review item.
- VIP Active/Pending decisions are saved on the server.

IMPORTANT
This is a demo/administrative workflow, not a payment processor. Deposit proof and Binance UID are user-submitted information and must be independently verified. Simulated balances are not real funds.


LATEST DASHBOARD / DEPOSIT RULES
- Admin deposit approval creates the passkey + UID and activates the dashboard automatically on the user's next server sync/login.
- New passkey simulated balance starts at 0.
- Admin chooses the dashboard tier: $100, $300, $500, or $1000. This is a demo tier label, not a deposit balance.
- Only one deposit can be approved per account. Further deposit submissions are rejected by the server and the Deposit menu is hidden after activation.
- This is a simulated demo workflow, not a real trading or payment service.

FIFTH SERVICE - PASSKEY BACKUP
- Open Admin Panel and select PASSKEY BACKUP (5).
- Enter a backup Passkey, UID, allowed dashboard count, and tier, then SAVE.
- A user must first register/login with their own Gmail/password and enter the backup Passkey on the dashboard.
- The server checks the backup inventory and binds that passkey to the currently authenticated account ID. It does not bind by browser email text.
- Each successful activation is recorded against that account ID and email. The configured dashboard count is enforced server-side; once reached, further activation is rejected.
- Each account receives its own account-bound passkey record and starts with simulated balance 0.
- Existing deposit-issued passkeys continue to work as before. The backup inventory is a separate admin-managed source.


DIRECT SERVER REQUEST UPDATE:
Deposit and withdrawal requests continue to POST directly to the server API using the logged-in user's bearer token. Successful submissions no longer show the browser alert/toast saying the request was sent to localhost:3100. Error alerts remain so failed requests are visible.


UI QUALITY UPDATE
- Browser alert popups are routed into branded website notifications.
- Right-click and common source/developer-tool shortcuts are discouraged in the front end, but this cannot hide browser-delivered page source. Keep secrets and sensitive logic on the server.
- Dashboard and admin controls have improved focus states, spacing, and small-screen layout.
- The existing data.json database remains the persistent store; do not delete it when updating.

LATEST CHAT / REQUEST UPDATE
- User and Admin Messenger support compressed photo attachments (PNG/JPEG/WebP) with optional captions.
- Deposit, withdrawal, referral withdrawal and referral commission requests do not expire automatically; they remain pending until an explicit Admin decision.
- See CHAT_PHOTOS_PENDING_REVIEW_SOURCE_LIMITS.txt for details, testing and the browser source-view limitation.


WEB PUSH MOBILE NOTIFICATIONS
-----------------------------
- In the user's private Live Chat, tap "Enable Alerts" and allow browser notifications.
- When Admin sends a new private-chat reply, the server sends a generic push alert to that user's subscribed devices only. Private message text is not shown in the notification preview.
- Notifications require HTTPS and a supported browser. On iPhone/iPad, add the site to the Home Screen, open it from the Home Screen icon, then enable alerts (iOS/iPadOS 16.4+).
- Each phone/browser must enable notifications separately. Browser and phone notification settings must also allow them.
- The server automatically creates DATA_DIR/push-vapid.json on first start. It contains the private signing key: never publish or delete it. Keep the same file together with data.json when backing up or moving the installation. Existing subscriptions are stored in data.json.
- The notification tap opens the user's private Live Chat. Notifications are sent only for Admin replies made after the user has enabled alerts.
- The feature is standard browser Web Push, not a WhatsApp message or SMS.
