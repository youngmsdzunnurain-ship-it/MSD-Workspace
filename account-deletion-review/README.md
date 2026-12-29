# SkyleLight — Account Deletion Review, Consent Management & CFO Settlement (Frontend)

This frontend workspace provides the privacy-review and CFO settlement screens requested for SkyleLight. It is built in the existing MSD-Workspace HTML/CSS/vanilla-JavaScript stack and reuses the shared admin shell. The request register, first-review page and CFO settlement page are included, along with responsive navigation, accessible states, page metadata and shared API-client methods.

## Pages

- `index.html`: backend-filtered eligible account deletion request queue.
- `request.html?request_id=...`: first-review snapshot, blank consent template, dispatch result, returned-document upload and immutable submission history.
- `settlement.html?request_id=...`: CFO document-extraction comparison, masked beneficiary details, payment attempts and backend-controlled Pay/Settle interaction.

## SkyleLight design

The pages import `../Dashboard-Fix/admin-dashboard.css` and use the shared logo asset `../images/skylelight-logo-transparent.png`. They retain the Poppins typography, shared sidebar/header/footer structure, SkyleLight wordmark, light page background, subdued central watermark, blue primary actions, approved secondary button treatment, status badges, compact tabular hierarchy and responsive mobile layouts. The page layer forces the established light presentation and uses one body watermark per page.

## Permission handling

The dashboard Account Deletion Requests navigation entry is hidden by default and is revealed only when the backend returns `permissions.can_review_deletion_requests === true`. The CFO settlement page is case-specific and requires a backend-provided request/case reference in its URL; CFO access is checked independently with `can_review_cfo_settlements`.

The pages independently request permissions before retrieving protected records:
- `can_review_deletion_requests`
- `can_dispatch_consent`
- `can_upload_consent_document`
- `can_review_cfo_settlements`
- `can_settle_payments`
- `can_view_sensitive`

These are frontend visibility controls only. The backend must enforce authentication, role checks and object-level authorisation on every request.

## Frontend API mapping — backend confirmation required

The shared `js/api.js` client uses authenticated POST requests with `credentials: include`, JSON, `X-Client: web`, and the existing `deviceId` convention. The proposed frontend route is:

`POST /api/admin/account-deletion-review`

| Purpose | Action |
| --- | --- |
| Read reviewer permissions | `fetch-review-permissions` |
| List eligible requests | `fetch-eligible-deletion-requests` |
| Read first-review snapshot | `fetch-deletion-first-review` |
| Retrieve reusable blank template | `fetch-deletion-consent-template` |
| Dispatch consent | `dispatch-deletion-consent` |
| Upload returned consent | `upload-deletion-consent-document` |
| Read consent document history | `fetch-deletion-consent-documents` |
| Read CFO validation and settlement case | `fetch-cfo-settlement-review` |
| Submit authorised settlement | `settle-deletion-request` |

**These action names and the route are frontend integration contracts, not proof that the backend currently implements them.** The backend team must confirm or map them to the actual existing routes and response fields before live use.

### Response fields expected by the UI

- Permissions are returned in `permissions` or `viewer_permissions`.
- Eligible queue records are returned in `eligible_requests`, `requests`, `records`, `results` or `items`. The frontend does not calculate waiting-period eligibility; it renders only records supplied by the backend's eligible queue.
- First review returns a `snapshot` or `record` object with identity, balances, reason, review timestamp, reviewer and status.
- Consent template returns a backend-managed `template_id`, `version`, `file_name` and optional `download_url`.
- Consent dispatch must return explicit boolean `dispatch_success` and `account_frozen` fields. The UI never infers account freezing from a successful HTTP response alone.
- Consent history returns a records array. Each upload is represented as a separate submission; rejected records are retained and visibly labelled.
- CFO review returns `validation_results`, `settlement`, `beneficiary` and `payment_attempts`.
- The settlement object must include explicit boolean `can_settle: true` before Pay/Settle can be enabled. Frontend code does not independently determine eligibility.
- Settlement responses must return a backend-confirmed `payment_state`: pending, processing, successful, failed or reconciliation_required.

## Security safeguards

- Sensitive beneficiary fields (BVN, NIN and bank account) are masked unless the backend permission response explicitly grants `can_view_sensitive`.
- The secret key is collected in a dedicated password modal, sent only in the authenticated POST body, cleared from the input immediately, and never placed in a URL or application logs. No reusable secret-key prompt was found in the inspected existing frontend files, so this focused modal is the frontend fallback; the backend owner must confirm that the request uses the established server-side secret-key authorisation contract.
- Payment submission is disabled while the request is processing.
- The settlement idempotency key is stable for the case/version across retries. The backend must honour it and reject conflicting payload reuse.
- Document upload uses multipart form data and reports actual browser upload progress. It accepts PDF, DOC and DOCX file types at the UI boundary; the backend must independently validate file type, size, content, malware and access.
- No customer, balance, beneficiary, consent or payment demo records are embedded in the interface.

## Local preview

From the MSD-Workspace root, run the project's existing PHP development server, then open:

- `/account-deletion-review/`
- `/account-deletion-review/request.html?request_id=BACKEND_REQUEST_REFERENCE`
- `/account-deletion-review/settlement.html?request_id=BACKEND_SETTLEMENT_REFERENCE`

The detail pages require real backend references and authorised test accounts. A static preview without the matching backend will display clear API errors rather than fabricated records or payment outcomes.

## Tests

Run the focused Node built-in test:

```bash
node --test tests/account-deletion-review.test.cjs
```

The tests cover sensitive-value masking, backend-only settlement eligibility, explicit account-freeze confirmation, payment-state labels, supported consent document types, watermark and responsive sidebar parity, reviewer-facing copy, private-page metadata, CSS validity, API-client coverage, and safe document-history/upload retry handling.

## Integration status

This change is frontend-only. It does not add or modify PHP endpoints, database tables, payment processing, OCR, document verification, email delivery, account freezing, or backend authorisation. Confirm the API action mapping and response schema with the backend owner before production use.
