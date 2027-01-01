# Google sign-in and verified email

This implementation augments the existing FastAPI + PostgreSQL opaque session design. No existing user, progress, or recovery-code data is replaced. Actual Google and email service credentials are not included in the repository. Provider-mocked tests are not a live provider acceptance test.

## Migration and activation

1. Confirm the target database is the dedicated CORTEX database, review a backup and current revision, then run `alembic upgrade 0015` using a trusted operator terminal with its dedicated TLS DATABASE_URL. A fresh deployment may run `alembic upgrade head`. Do not initialize/seed an existing database again.
2. Deploy the application. With both optional providers disabled, the previous revision 0014 preview remains operational; the account UI accurately labels Google unconfigured. Do not turn on a provider before migration 0015 is confirmed.
3. Set `AUTH_PUBLIC_ORIGIN` to the exact HTTPS CORTEX web origin (also in `CORS_ALLOWED_ORIGINS`). Do not use a temporary preview URL or an untrusted Host header for OAuth redirects or email links. For the same-origin hosted app the Google callback is `https://<CORTEX-domain>/api/v1/auth/google/callback`.
4. Use the following operator-only setup. Keep all secrets in server-side hosting environment variables; never use `NEXT_PUBLIC_` or commit secrets. Redeploy after changing environment variables.
5. Verify with explicitly authorized disposable test accounts and emails. Check actual Google redirection, a verified account's access, mail receipt, link confirmation, wrong-account rejection, expiry/resend, session cookies, and logout before announcing availability.

## Google

- In the [Google Auth platform](https://console.cloud.google.com/auth/clients), configure application identity/consent, audience/test users and OAuth **Web application** client.
- Authorized redirect URI: exact `AUTH_PUBLIC_ORIGIN/api/v1/auth/google/callback`. No wildcard. For split-port local development separately register `http://127.0.0.1:8000/api/v1/auth/google/callback`, set `AUTH_PUBLIC_ORIGIN=http://127.0.0.1:3000`, and set `AUTH_GOOGLE_REDIRECT_URI` to that callback. Use the same hostname for cookies.
- Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `AUTH_PUBLIC_ORIGIN`; the preview endpoint reports whether Google sign-in is configured.
- The user initiates authorization through a CSRF-protected POST. The browser receives a short-lived HttpOnly SameSite=Lax flow cookie (Secure in production). Database state is consumed exactly once; PKCE S256 verifier and nonce bind the Google response to the initiating browser. The server validates Google's signed ID token, audience, issuer, expiry, nonce, subject and email-verified claim using the pinned Google Auth library. CORTEX issues only its own existing opaque session; Google access/refresh tokens are not stored.
- Google subject is the stable identity. Existing email/password accounts are never silently merged by matching email; the user is asked to use the existing password. An authenticated account-linking flow is not included. Google-only accounts cannot use the local recovery-code form; their recovery is through Google. Gmail and managed Google Workspace verified emails are treated as authoritative. Other Google email domains still require CORTEX verification when email verification is enabled.

## Email ownership

- Create a [Resend](https://resend.com/docs/dashboard/domains/introduction) account, verify a domain controlled by the project, and create a domain-restricted sending key. Set `RESEND_API_KEY`, `VERIFICATION_FROM_EMAIL` (an address on that domain), `AUTH_PUBLIC_ORIGIN`, then `EMAIL_VERIFICATION_ENABLED=true`. Review quota, privacy and billing before enabling.
- Every password account, including pre-existing unverified accounts, must verify email before private endpoints work when enabled. Registration/login still issue a restricted session so the user can verify, resend or sign out without losing their work. Newly registered password users keep their usual one-time recovery code. Login and recovery do not imply ownership verification.
- The link carries a 256-bit random token in a URL fragment. Only a SHA-256 digest is stored; a token expires in 30 minutes, can be used once, and resending replaces it. The link page never automatically confirms on GET. To prevent mail-scanner and account-pre-hijacking attacks, the user must confirm by POST while signed in as the intended account. A different browser must sign into that account first or copy the link to its workspace verification form.
- Durable per-account delivery limits (one/minute and five/hour) plus an adjustable global hourly cap (`VERIFICATION_HOURLY_LIMIT`, default 50) span instances. Provider response bodies/secrets are never included in HTTP responses. Failed sends remain unverified and the UI offers retry. Delivery acceptance is not proof of inbox receipt.
- No email ownership is manufactured in a provider-disabled local preview. Enabling verification intentionally gates existing unverified or synthetic accounts; preserve an explicit test environment with providers disabled for demonstrations.

## Rollback

If the provider is unavailable, leave existing identity data and migration in place. Disable Google by removing both Google credentials; previously Google-only accounts cannot start a new session until credentials are restored. Do not disable the email ownership requirement merely to resolve a delivery outage in a deployment which already requires verified accounts; restore proper delivery config instead. Rolling back code to revision 0014-compatible application restores the old preview policy and is appropriate only for a protected synthetic preview or a controlled maintenance rollback. Revision 0015 downgrade is intentionally refused once a Google identity or verified email exists. No downgrade should discard user identity records.

References: [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect), [Google OIDC API reference](https://developers.google.com/identity/openid-connect/reference), [Resend email API](https://resend.com/docs/api-reference/emails/send-email).

## Optional email password recovery

Deploy additive migration 0017 before enabling; confirm the database revision and keep a backup. Set `AUTH_PUBLIC_ORIGIN` to the exact trusted HTTPS app origin, `EMAIL_RESET_ENABLED=true`, and either `BREVO_API_KEY` + `BREVO_FROM_EMAIL` or the existing Resend API key and verified sender. Keep provider keys server-side only. [Brevo sender setup](https://help.brevo.com/hc/en-us/articles/208836149-Create-a-new-sender-From-name-and-From-email) and [transactional email API](https://developers.brevo.com/reference/send-transac-email). Brevo may replace unauthenticated/free-domain From addresses with a compliant address; successful API acceptance is not proof of inbox delivery. Verify delivery with a disposable account and check quota before activating.

Email recovery requires prior ownership verification from a signed-in session. It does not force the email-verification gate: if the account can still sign in, Settings → Privacy & recovery → Verify email for recovery enrolls it. Unverified or Google-only accounts continue using existing recovery or Google sign-in. This prevents a typo or claimed email from exposing an existing account's private notes. The unauthenticated request returns a generic acknowledgment; hashed 256-bit reset tokens expire after twenty minutes and are consumed only after explicit password confirmation. Rate limits are persisted in PostgreSQL; old credentials, recovery code and sessions are invalidated after a successful reset. Changing an account password invalidates any previous reset link regardless of whether email recovery is enabled.

Use a test account to verify signup, optional email enrollment, reset request, inbox receipt, password confirmation, previous-session revocation and rejection of the old password/link before announcing availability. Disable `EMAIL_RESET_ENABLED` to stop new requests/confirmations without altering private notes or ordinary sign-in.
