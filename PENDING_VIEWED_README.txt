Z STAR TRADER - ADMIN MESSENGER PENDING / VIEWED UPDATE

- Admin Messenger now lists conversations with unread user messages first.
- The top banner shows the total number of pending user messages.
- Each user message stays PENDING until it is actually visible inside the Admin conversation panel.
- Messages that become visible are marked VIEWED; the thread shows ACTIVE / VIEWED when no user messages remain pending.
- A newly sent user message becomes PENDING again.
- Conversations remain private and account-scoped.
- Referral links continue to use https://v2zstartrader.com.

DEPLOYMENT SAFETY
- This update ZIP intentionally excludes .env, data.json, and data.json.bak.
- Keep your existing production .env and data.json on the VPS. Do not replace or delete them.
- Back up your current server.js, index.html, admin.html, and data.json before deployment.
- After uploading the code, restart the Node.js/PM2 service and test the user and Admin Messenger.
