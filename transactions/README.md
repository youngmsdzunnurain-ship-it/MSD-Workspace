# Transaction Listing

The Transaction Listing page (`transactions.html`) is a read-only Admin Portal feature for reviewing transactions across SkyleLight accounts.

## Production files

- `transactions.html`: page entry point. Keep the basename aligned with the backend page-access key `transactions`.
- `transactions.css`: responsive page layout, shared watermark treatment, and compact receipt print styling.
- `transactions.js`: history loading, pagination, access-denied handling, detail reports, and printing.
- `transactions-core.js`: pure formatting, validation, and transaction-status helpers.
- `../js/api.js`: shared API client.
- `../scripts/device.js` and `../scripts/general-scripts.js`: shared dashboard scripts.
- `../css/app.css`, `../images/skylelight-logo-transparent.png`, and `../manifest.json`: shared dashboard assets.
- `../tests/transactions-api.test.js`, `../tests/transactions-core.test.js`, and `../tests/transactions-page-contract.test.js`: focused tests.

## Backend API contract

All transaction requests use `POST /api/transactions` with JSON, browser credentials, and the `X-Client: web` header.

The shared API client includes `deviceId` from `Device.getId()`. This is a client-device identifier required by the existing API contract; it is not a user ID. The frontend does not generate, submit, display, or manage user IDs. User identification, authentication, and authorization remain backend responsibilities.

Supported actions:

- `fetch-transactions`: the initial request omits the month. Month and pagination requests send `month`, `page`, and `perPage`.
- `fetch-transaction-details`: sends the selected transaction `reference`.

The frontend requires a successful JSON response envelope with `status: "success"`. The listing reads `data.month`, `data.months`, `data.transactions`, and `data.pagination`; the detail report renders optional fields returned by the backend. Transaction sign and direction use the backend's `signed_amount` and `direction` values.

## Access and authentication

The backend is authoritative for page access. A `403 Page-Access-Denied` response clears the transaction list and displays an access-denied state.

A `401` response redirects to `LOGIN_URL` in `transactions.js`. Its current default is `/login.html`; confirm that this matches the deployed Admin Portal login route.

## Security and scope

- This page calls only the two documented read-only actions.
- It contains no transaction initiation, editing, cancellation, execution, or status-change controls.
- API-supplied text is inserted through DOM `textContent`.
- Missing optional report values are omitted.
- Request sequence guards prevent stale history or detail responses from replacing newer views.
- The backend must enforce authentication, authorization, and data access; frontend visibility is not a security boundary.

## Receipt printing

The Print action uses the browser's native `window.print()`. The print stylesheet targets A4 portrait paper but keeps the receipt compact, matching the requested approximately half-page presentation. The receipt footer includes:

`SkyleLight Technology Limited © 2024 All Rights Reserved.`

The rendered height can vary with the amount of transaction detail and browser print settings. Check the target browser's print preview before deployment.

## Page metadata

The page includes a title, description, keywords, author, theme color, mobile-web-app and Apple mobile-web-app tags, robots directive, favicon, Apple touch icon, web manifest, canonical link, Open Graph tags, and Twitter card metadata.

The admin page is marked `noindex, nofollow`. Once the production domain is confirmed, set the canonical URL, `og:url`, and social image URL to absolute URLs on that domain. Do not expose authenticated transaction pages to search indexing.

## Verification

Run from the repository root:

```bash
node --check js/api.js
node --check scripts/device.js
node --check scripts/general-scripts.js
node --check transactions/transactions-core.js
node --check transactions/transactions.js
node --test tests/transactions-core.test.js tests/transactions-api.test.js tests/transactions-page-contract.test.js
git diff --check
```

These checks validate frontend syntax, helper behavior, API request contracts, and page structure. They do not prove that the deployed API, login route, page-access assignment, or live browser print output works. Verify those in the Admin Portal environment before production release.
