# Release readiness checklist

Use this checklist before deploying CORTEX.

- [ ] Verify authentication and authorization for protected endpoints.
- [ ] Keep API keys server-side and out of version control.
- [ ] Validate chat inputs and enforce request size limits.
- [ ] Test streaming responses, disconnects, and retry behavior.
- [ ] Verify multilingual input and output rendering.
- [ ] Configure rate limits and provider timeouts.
- [ ] Check mobile accessibility and keyboard navigation.
- [ ] Verify production environment variables and health checks.
- [ ] Review logs for accidental exposure of conversation data.
- [ ] Document rollback steps and run a post-deployment smoke test.

These are verification tasks, not claims of completed implementation.
