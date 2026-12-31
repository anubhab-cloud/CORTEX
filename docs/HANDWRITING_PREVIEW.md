# Experimental handwriting image preview

CORTEX's printed revision sheets are deterministic, selectable text. The
optional Eruku preview generates a **single short English line** of handwriting
using the author's hosted [Gradio Space](https://huggingface.co/spaces/carminezacc/eruku).
It is not a corrected transcript, not a complete notebook page and not used to
replace or change source-grounded answer text. Verify the image against its
original text; use the printable sheet when the model is unavailable or inaccurate.

## Activation

- Create a restricted Hugging Face user access token at
  <https://huggingface.co/settings/tokens>. Place it as `HF_TOKEN` in Vercel
  production secrets or the ignored API .env; never expose to browsers.
- Keep `ERUKU_ENABLED=false` until the account's free ZeroGPU quota, the public
  Space terms, data handling and a synthetic request are verified. Do not
  activate paid credits automatically.
- When approved, set `ERUKU_ENABLED=true`. Only authenticated users with explicit
  consent may submit one editable ASCII line up to 80 characters. Do not submit
  private notes, names, records, signatures or personal handwriting samples.
  A fixed synthetic non-user style PNG, generated from the Caveat OFL
  handwriting font, is sent with the chosen text. No full document or conversation
  is uploaded to Eruku.
- Limits: per instance, four attempts/hour total, two/user/hour, one in flight,
  bounded image and queue response, no retry; the provider's free account quota
  is the cross-instance cap. The code never switches to a paid endpoint.

## Integration evidence

On 31 December 2026, read the hosted Gradio 4.44.1 `/config` and `/info` endpoint:
`generate_handwriting(style_image, style_text, gen_text)` returns an image and
status. A non-authenticated synthetic style upload and generation request were
accepted; the SSE result was an upstream generic error. No real generated image
or availability is claimed. A valid free-tier token and successful credentialed
synthetic test are required before enabling.

The fixture tests cover the three Gradio API steps (upload, queue, download),
exact submitted text, malformed/foreign image rejection, consent, disabled
status, sanitized failures and request cap. The backend never stores the image
or text outside the returned preview. A later self-hosted Eruku service may be
integrated behind the same CORTEX endpoint after validating its API.
