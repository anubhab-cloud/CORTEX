# Razorpay payment sandbox

This is an administrator's integration test under **Settings → Payment sandbox**, not a student plan, a contribution request, or live billing. There is no subscription, fee collection, ledger, automatic charge, or feature entitlement. Students do not see the controls and cannot call the endpoints. No new database tables are required.

On a development or preview backend, set these **server-only** values to opt in:

| Variable | Purpose |
| --- | --- |
| RAZORPAY_TRIAL_ENABLED | Set to true; default false. |
| RAZORPAY_TEST_KEY_ID | Razorpay **Test Mode** key ID (rzp_test_…); live IDs are refused. |
| RAZORPAY_TEST_KEY_SECRET | Secret paired with that test key. Do not paste into source, chat, frontend or logs. |
| RAZORPAY_TEST_AMOUNT_PAISE | A chosen integer from 100–10000 paise, inclusive. No default price. This cap is a sandbox safeguard, not a commercial plan. |

Sign in as an existing admin. Select **Prepare test checkout**, open the Razorpay-hosted test page and use **test details only**. Return to Settings and press **Refresh status**. An approved test payment has no effect on users or courses. When disabled or unconfigured there is no provider request. Do not promote any account just to turn this on without owner approval.

The backend sends a server-owned INR amount, an opaque reference, and notification/reminder settings; it does not send student names, emails, phone numbers, course data, or card data. One reference per admin, UTC day and configured amount makes repeated preparation safe. A provider timeout or duplicate race is not confirmation: refresh to retrieve the original link. The screen tracks the current UTC day, not historical transactions.

We use the provider's authenticated server-to-server lookup by reference instead of trusting browser callbacks or receiving webhooks. Only a matching reference, currency, amount, fully paid amount and paid status can display confirmation. No browser redirect can grant access. A live product would additionally need approved pricing/terms, a durable ledger, independently verified webhooks and merchant configuration.

Official API reference: [Create Standard Payment Link](https://razorpay.com/docs/api/payments/payment-links/create-standard/) · [Fetch by reference](https://razorpay.com/docs/api/payments/payment-links/fetch-all-standard/).
