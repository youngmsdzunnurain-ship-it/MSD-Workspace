# SkyleLight — Task 2: Feedback & Support

This is the Wave 2 Feedback & Support feature folder. It reuses the existing Web Two shared design assets (read-only); it does not modify the Task 1 Transaction Listing implementation.

## Included

- Feedback and support-ticket workspace shell using the existing Web Two shared dashboard stylesheet.
- Responsive summary, filters, mobile record cards, details dialog and Trustpilot placeholder state.
- Dedicated API client for the documented `POST /api/feedback` contract.
- Device ID is sent as required; user/admin IDs are never requested or displayed.
- Node built-in API and UI regression tests for request headers, action payloads, identifiers, authentication handoff, error handling and shared Web Two design.
- Authenticated-page metadata, including `noindex,nofollow`.

## Local preview

From the MSD-Workspace repository root (the folder containing `css/`, `images/` and `Task 2 - Feedback Support/`), run:

```bash
php -S 127.0.0.1:8081
```

Open the live-integration preview route:

```
http://127.0.0.1:8081/Task%202%20-%20Feedback%20Support/
```

### Demo preview (sample records; no backend required)

For a fully populated visual and interaction demo, open:

```
http://127.0.0.1:8081/Task%202%20-%20Feedback%20Support/?demo=1
```

Demo mode displays clearly labelled sample feedback and support tickets, supports searching/filtering, opens record details, and allows temporary status/response edits in memory. **It does not call the live API and does not save or change real customer records.** Refresh the page to reset demo changes. Remove `?demo=1` to return to the normal API-connected page.

The page reuses the existing `css/app.css` and `images/skylelight-logo-transparent.png` from the workspace root. Starting PHP inside the Task 2 folder blocks those parent-level shared assets.

## Test

From this folder:

```bash
node --test tests/*.test.js
```

## Remaining integration dependencies

1. The Admin Dashboard repository must add its Feedback card link to this page's clean route. That repository is separate from this feature branch and must be updated through its authorized source; it has not been changed here.
2. Trustpilot reviews remain a deliberate placeholder until the business profile and an approved integration/subscription are available. No ratings or review content are fabricated.
3. The live backend environment/session is required for end-to-end verification of the supplied endpoint contract. The local static PHP preview does not provide `/api/feedback`.

The API client uses the existing Admin Dashboard sign-in helper when available and otherwise redirects to the established `/admin-login` route for the documented authentication error codes.

## API contract safety

- All requests use `POST /api/feedback`, JSON, credentials included and `X-Client: web`.
- Every request includes `action` and `deviceId`.
- Only `feedbackId` and `ticketReference` are used as record identifiers.
- User-submitted text must be rendered as text, not HTML.
- Trustpilot credentials must remain server-side; never put private API keys in browser code.


## Trustpilot display decision

The Trustpilot section remains in the interface, but live scores, stars and review counts are not displayed until an approved integration is configured. The current italic placeholder reads: *Reviews for SkyleLight will show here when configured*.

## Demo ZIP packaging

From the MSD-Workspace repository root, create a portable demo ZIP that includes the Task 2 folder and the two shared design assets it depends on:

```bash
zip -r SkyleLight-Task-2-Feedback-Support-Demo.zip \
  "Task 2 - Feedback Support" \
  css/app.css \
  images/skylelight-logo-transparent.png
```

Keep the folder structure intact when extracting. Start PHP from the extracted package root with `php -S 127.0.0.1:8081`, then open the demo URL above. The ZIP contains sample demo data and source code only; it does not contain production customer records or API credentials.
