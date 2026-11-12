# Transaction Monitoring

This page is a read-only Admin Portal feature for monitoring transactions across all SkyleLight users.

## Files

- `transactions.html`: page entry point; keep this basename aligned with the backend `TRANSACTIONS_PAGE_KEY` (`transactions`).
- `transactions.css`: responsive page, watermark and receipt/print styling.
- `transactions.js`: history, pagination, access handling and report interactions.
- `transactions-core.js`: pure formatting and status helpers.
- `../tests/transactions-core.test.js` and `../tests/transactions-api.test.js`: focused Node.js tests.

## Backend contract

All requests use `POST /api/transactions`, JSON, credentials included and `X-Client: web`.

The shared API client supplies `deviceId` from `Device.getId()`.

- `fetch-transactions`: initial request omits `month`; month/page requests send `month`, `page`, and `perPage`.
- `fetch-transaction-details`: sends the selected `reference`.

Transaction calls require the response envelope's `status` to equal `success`. The UI uses `data.month`, `data.months`, `data.transactions`, and `data.pagination` as documented by the backend.

## Access and authentication

The backend is authoritative for Page Access. A `403 Page-Access-Denied` response clears the list and renders an access-denied state; no transaction data is rendered in that state.

A `401` response redirects to `LOGIN_URL` in `transactions.js`. The current default is `/login.html`; align this constant with the actual Admin Portal login route when deploying if the portal uses a different path.

## Security and scope

- This page only calls the two documented read-only actions.
- It contains no transaction initiation, edit, cancellation, execution or status-change controls.
- API-supplied strings are inserted through DOM `textContent`.
- Transaction direction and displayed sign use the backend's `direction` and `signed_amount`; the frontend does not calculate or infer the sign.
- Missing optional report values are omitted.
- Request sequence IDs prevent stale history/detail responses from replacing newer views.

## Print

The Print action calls the browser's native `window.print()`. The print stylesheet hides the portal and modal controls and prints only `#transaction-receipt` with A4 layout and preserved brand/status colours.

## Verification

From the repository root:

```bash
node --test tests/transactions-core.test.js tests/transactions-api.test.js
node --check transactions/transactions-core.js
node --check transactions/transactions.js
node --check js/api.js
```

These tests verify formatting and the documented API request/response contract. Live endpoint access, Page Access assignment and the deployed login route must be verified in the Admin Portal environment.
