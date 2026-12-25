Z STAR TRADER - REFERRAL DEPOSIT COMMISSION UPDATE

How it works:
1. A visitor opens a referral link using ?ref=REFERRAL_CODE (the current server also accepts the referrer's registered user ID or passkey UID).
2. Registration stores the matching referrer account.
3. When Admin approves that new user's deposit, one REFERRAL COMMISSIONS review item is created for the referral-link owner.
4. Open Admin > REFERRAL COMMISSIONS. The item shows the referrer and the user whose deposit was approved.
5. Enter the commission amount and click APPROVE + CREDIT REFERRER. The amount is added to the referrer's Referral Balance and recorded in Referral Reward History.
6. REJECT closes the request without crediting a commission.

Safety:
- A commission review item is created at most once per approved deposit.
- Commission credit can be applied only once because the review item must still be PENDING.
- If no valid referral owner was captured for the registration, no commission request is created.
- Existing data.json is migrated by adding the new referralCommissions array when the server starts. Do not delete data.json.

Deployment:
Back up data.json, upload/extract the updated package, keep the existing data.json, and restart the Node.js server. Then hard-refresh the Admin page (Ctrl+F5).
