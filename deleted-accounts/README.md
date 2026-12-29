# SkyleLight — Deleted Accounts & Deletion Audit Trail (Frontend)

This feature is implemented as a frontend-only workspace inside `deleted-accounts/` in MSD-Workspace.

## Files
- `index.html`: Deleted Customer Accounts and Deleted Admin Accounts register.
- `report.html`: Individual, read-only audit report page for either category.
- `deleted-accounts.css`: Responsive feature styling and print-only report rules.
- `deleted-accounts.js`: Historical API client, filtering, pagination, masking and report rendering.

## Shared SkyleLight design
The pages import `Dashboard-Fix/admin-dashboard.css` and use the existing logo at `images/skylelight-logo-transparent.png`. The shared Poppins typography, navy sidebar, blue primary, cyan wordmark, gold accent, watermark, header and footer are retained. Each page contains exactly one watermark element.

## Frontend API contract (backend mapping required)
The frontend makes authenticated, read-only GET requests with `credentials: 'include'` and `Accept: application/json`:

| Purpose | Expected endpoint |
| --- | --- |
| Customer deletion list | `GET /api/admin/deleted-accounts/customers` |
| Admin deletion list | `GET /api/admin/deleted-accounts/admins` |
| Customer audit snapshot | `GET /api/admin/deleted-accounts/customers/{id}` |
| Admin audit snapshot | `GET /api/admin/deleted-accounts/admins/{id}` |

These are frontend integration paths, not a claim that those routes already exist. The backend must map customer requests to the historical `user_account_deletion` source and administrator requests to `admin_account_deletion`. The UI does not query `users` or `admins` to reconstruct deleted accounts.

The client accepts common response envelopes: a raw array, `{records: []}`, `{data: {records: []}}`, or `{data: []}`. Report responses may use `{record: {...}}`, `{data: {record: {...}}}`, or a direct snapshot object. The exact field aliases supported are documented in `deleted-accounts.js`.

## Security and read-only behavior
- All calls are GET only; there are no write, restore, edit, reactivate or delete actions.
- Backend authentication and authorization remain authoritative. The frontend displays 401/403 as an authorization error.
- Email and phone values are masked unless the returned record explicitly grants `permissions.can_view_sensitive` (or an equivalent viewer permission flag). Sensitive fields should be permission-filtered by the backend too.
- The UI renders only data returned by the historical audit source. It does not include demo or fabricated deletion records.

## Local preview
Run the existing PHP development server from the MSD-Workspace root, then open:
`/deleted-accounts/`

For example:
`php -S 127.0.0.1:8080 -t .`

## Printing
Open an individual `report.html?type=customer&id=...` or `report.html?type=admin&id=...` page and select Print Report. `window.print()` is used. The `@media print` rules isolate the audit report and hide the app shell, navigation, watermark, actions and footer.

## Important integration note
This repository change is frontend-only. No PHP, database, schema, endpoint or backend authorization code has been changed. The four expected routes must be connected to the existing historical deletion sources before live production data can appear.