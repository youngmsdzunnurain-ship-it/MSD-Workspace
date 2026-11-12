# SkyleLight — Task 2: Feedback & Support

This is a standalone Wave 2 feature folder. It does not modify or depend on the Task 1 Transaction Listing implementation.

## Included in this first build

- Feedback and support-ticket workspace shell using the existing Web Two shared dashboard stylesheet.
- Responsive summary, filters, records tables, details dialog and Trustpilot integration state.
- Dedicated API client for the documented `POST /api/feedback` contract.
- Device ID is sent as required; user/admin IDs are never requested or displayed.
- Node built-in tests for request headers, action payloads, identifiers and API error handling.
- Authenticated-page metadata, including `noindex,nofollow`.

## Local preview

From the Web Two repository root, run:

```bash
php -S 127.0.0.1:8080
```

Open:

```
http://127.0.0.1:8080/Task%202%20-%20Feedback%20Support/
```

The page requires the existing `scripts/device.js` and `images/skylelight-logo-transparent.png` assets from the workspace root.

## Test

From this folder:

```bash
node --test tests/feedback-support-api.test.js
```

## Pending external integration details

1. Admin Dashboard repository/source and its exact sign-in redirect convention.
2. Trustpilot business profile URL and an approved Trustpilot API/widget integration. No ratings or review content are fabricated.
3. Live backend environment/session to verify the supplied endpoint contract end to end.

The API client dispatches `skylelight:auth-required` if the host application has not yet supplied `SkyleLightAuth.redirectToSignIn()`. Connect that event to the existing Admin Dashboard sign-in route during final integration.

## API contract safety

- All requests use `POST /api/feedback`, JSON, credentials included and `X-Client: web`.
- Every request includes `action` and `deviceId`.
- Only `feedbackId` and `ticketReference` are used as record identifiers.
- User-submitted text must be rendered as text, not HTML.
- Trustpilot credentials must remain server-side; never put private API keys in browser code.
