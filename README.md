# SkyleLight Web Two

SkyleLight Web Two is a browser-based frontend for the SkyleLight contributions and market interfaces. It uses HTML5, CSS3 and vanilla JavaScript, with a shared API client intended to communicate with a backend.

> **Integration status:** This repository contains frontend code. The API routes are configured in `js/api.js`, but the matching backend implementation and live payment processing have not been verified as part of this project.

## Contents

- [Features](#features)
- [Project structure](#project-structure)
- [Technology stack](#technology-stack)
- [How the frontend works](#how-the-frontend-works)
- [API integration](#api-integration)
- [Contribution workflow](#contribution-workflow)
- [Market interface](#market-interface)
- [Shared utilities](#shared-utilities)
- [Transaction monitoring](#transaction-monitoring)
- [Setup and testing](#setup-and-testing)
- [Troubleshooting](#troubleshooting)
- [Security and deployment](#security-and-deployment)

## Features

### Contributions

The contributions interface supports:

- Shareholder profile information, initials and profile-photo display.
- Contribution totals, pending amounts and latest-contribution summaries.
- Contribution history retrieval and refresh.
- Contribution status labels for successful, pending, failed and cancelled records.
- Date and Nigerian naira currency formatting.
- Contribution preparation followed by a confirmation/submission flow.
- Search and CSV export controls.
- Contribution trend and status chart rendering.

Profile, summary and history values can be supplied by the backend. Missing profile information uses neutral fallback display text; it must not be treated as verified account or financial data.

### Market

The market interface supports:

- Searching and filtering the available VTU service cards.
- An empty state when no service matches the search.
- Transaction-history rendering through a frontend hand-off function.
- Transaction status styling.
- The Market page currently displays an Under Development placeholder.


### Transaction listing

The production Transaction Listing page is available at `transactions/transactions.html`. It is a read-only Admin Portal feature that retrieves monthly transaction history and full transaction details through `POST /api/transactions`. It supports only the documented `fetch-transactions` and `fetch-transaction-details` actions; it does not create, edit, cancel, execute or change transactions.

The page uses the shared dashboard stylesheet and scripts, the transaction-specific stylesheet and core helpers, and the shared API client. It includes responsive layout, transaction status presentation, pagination, detail reports, and a compact A4 receipt print layout with the SkyleLight copyright footer.

The page includes description, keywords, author, theme color, mobile web-app, Apple touch icon, favicon, manifest, canonical, Open Graph and Twitter metadata. As an authenticated admin page, it also declares `noindex, nofollow`. Set canonical and social URL/image values to absolute production URLs once the hosting domain is confirmed.

The frontend does not create or display user IDs. The backend remains responsible for identifying the authenticated account and enforcing access. The transaction API still receives the documented `deviceId`, which identifies the client device and is not a user ID.

### Shared interface utilities

- Responsive sidebar toggling.
- Administrator identity and initials display.
- Reusable status/notice messages.
- Exporting an HTML table as a CSV file.

## Project structure

HTML pages are kept directly in the project root. JavaScript files are in `js/`, and the shared stylesheet is in `css/`.

```text
Web Two/
├── index.html
├── contributions.html
├── market.html
├── transactions/
│   ├── transactions.html
│   ├── transactions.css
│   ├── transactions.js
│   ├── transactions-core.js
│   └── README.md
├── css/
│   └── app.css
├── js/
│   ├── api.js
│   ├── common.js
│   ├── contributions.js
│   └── market.js
├── scripts/
│   ├── device.js
│   └── general-scripts.js
├── images/
│   └── skylelight-logo-transparent.png
├── manifest.json
├── tests/
│   ├── transactions-api.test.js
│   ├── transactions-core.test.js
│   └── transactions-page-contract.test.js
└── README.md
```

The `images/` directory may contain additional assets. Keep asset paths consistent with their references in the HTML.

## Technology stack

- **HTML5:** Page structure, navigation, forms, tables and interface elements.
- **CSS3:** Shared styling, layout, visual states and responsive presentation.
- **Vanilla JavaScript:** Search, rendering, form events, API calls and browser-side interaction.
- **Fetch API:** Sends HTTP requests to the configured backend routes.
- **Browser storage:** Stores a generated client device identifier and, where used by the interface, a test profile photo.
- **External assets:** Google Fonts and Font Awesome are referenced by the pages.

No frontend framework or package-manager build process is configured in the files inspected for this README.

## How the frontend works

### HTML

`index.html` is the entry page and provides navigation to the Contributions and Market pages.

`contributions.html` provides the shareholder contribution interface. It loads the shared stylesheet and the API, contribution and common JavaScript files.

`market.html` provides the market and transaction-history interface. It loads the shared stylesheet, API client, common utilities and market script.

Keep page files at the project root. Moving them into a subdirectory would require updating relative asset and navigation paths.

### CSS

`css/app.css` is the shared stylesheet referenced by the main interfaces. It controls their presentation, layout and responsive styles.

The HTML also loads Poppins from Google Fonts and Font Awesome icons from a CDN. These external resources require network access unless replaced with locally hosted assets.

### JavaScript

- `js/api.js` centralises API endpoints, request headers, JSON handling and contribution/dashboard API methods.
- `js/common.js` manages sidebar toggling, administrator identity, notices and CSV export.
- `js/contributions.js` manages the contribution page's profile, summaries, history, charts, form submission and confirmation events.
- `js/market.js` filters market service cards, renders transaction history and requests administrator details when the API client is available.

Scripts use browser APIs such as `fetch`, `localStorage`, `Intl.NumberFormat` and DOM event listeners.

## API integration

### Configured endpoints

The API client currently defines these routes:

| Purpose | Route | Method |
|---|---|---|
| Administrator dashboard details | `/api/admin/dashboard` | POST |
| Contribution data | `/api/contributions` | POST |
| Prepare a contribution | `/api/contributions` | POST |
| Submit a contribution | `/api/contributions` | POST |
| Transaction monitoring | `/api/transactions` | POST (`fetch-transactions`, `fetch-transaction-details`) |
| Market records | Not configured | Not available through the generic client |

These are frontend route settings, not proof that the backend routes are deployed or operational.

### Request format

The shared request helper sends JSON using `POST`, with headers including:

- `Content-Type: application/json`
- `Accept: application/json`
- `X-Client: web`

It also sets `credentials: 'include'`, allowing browser-managed credentials such as cookies to accompany eligible requests.

The request body includes an action name and a generated device identifier. The identifier is stored in browser `localStorage` under `skylelight_device_id`. Additional fields, such as a page number, contribution amount or idempotency key, are added by the relevant API method.

### Expected response handling

The client reads the response body as text and attempts to parse it as JSON. A non-JSON response produces an error identifying the HTTP status. For unsuccessful HTTP responses, the client normally raises an error using the server's message or error field.

The client has a special allowance for a response whose status is `pending`; the exact meaning of that state must be defined and enforced by the backend.

The frontend expects API responses to follow a consistent JSON contract. Backend developers should document the response fields, validation rules, error codes and authentication requirements for each action.

### Required backend work

Before production use, verify that the backend:

1. Implements the configured routes and supported action names.
2. Validates contribution amounts and account permissions on the server.
3. Authenticates users and authorises each requested operation.
4. Returns valid JSON with appropriate HTTP status codes.
5. Handles repeated contribution submissions safely using server-side idempotency.
6. Persists transaction state and distinguishes pending, successful and failed outcomes.
7. Protects payment credentials and secrets outside frontend code.
8. Configures HTTPS, cookie security and any required cross-origin access rules.

No `contribution.php` file or matching PHP endpoint was found in the Web Two project during the documented inspection. Do not assume that a similarly named file in another project implements these routes.

## Known implementation gaps

- `scripts/general-scripts.js` is currently a placeholder; frontend page-access restrictions are not implemented.
- The Market page is a placeholder and has no configured Market API endpoint.
- Transaction monitoring is implemented in `transactions/`; verify the deployed login route matches `LOGIN_URL` in `transactions/transactions.js`.
- Live API and payment flows have not been end-to-end tested in a browser.
- Confirm the backend profile-photo URL field before relying on it.
- `js/api.js` remains a shared API module; it has not been split into separate contribution and Market modules.
- The manifest uses the existing logo; a dedicated 192x192 icon has not been generated.

## Contribution workflow

The contribution page calls the API client to retrieve contribution data. The interface then renders the available profile, summary and transaction information.

When a user starts a contribution, the page calls the preparation action. The confirmation interface then provides the next step for submission. On confirmation, the page calls the submission action with the amount and an idempotency key.

The browser interface alone cannot verify that money was received. The backend or payment provider must establish the authoritative transaction result. A pending response should not be displayed as a confirmed payment.

## Market interface

The market page filters existing service cards using their searchable text and data attributes. If there are no matches, it displays an empty state.

The function `window.renderVTUTransactionHistory(records)` is exposed as an integration point so another script or backend-connected component can pass transaction records to the market history renderer.

The Market page is currently a minimal Under Development placeholder. Live Market services and transaction history are not integrated.

The current API configuration sets the market endpoint to `null`; therefore, the generic API client's market-record request is deliberately unavailable until a real endpoint is configured.

## Shared utilities

### Sidebar

`js/common.js` toggles the sidebar differently on narrow screens and wider layouts. The relevant HTML must include the expected sidebar and menu-toggle element IDs.

### Administrator identity

`window.setAdminIdentity(data)` updates the administrator name and initials when matching identity data is supplied. The contribution page has additional logic to keep the shareholder identity and avatar synchronised.

### Notices

`window.showNotice(id, message, kind)` creates a notice using DOM elements and `textContent`, helping prevent a supplied message from being interpreted as HTML.

### CSV export

`window.exportTableCSV(tableId, filename)` converts a table's header and cell text to CSV and triggers a browser download. CSV export is not a substitute for server-side reporting or access control.

## Setup and testing

### 1. Obtain the project

Download or clone the project into a local directory. Preserve the root-level HTML layout and the `css/`, `js/` and `images/` folders.

### 2. Use a local web server

Because the frontend calls absolute `/api/...` paths, test it through a web server and a matching backend or development proxy. Opening an HTML file directly may prevent API integration from working as intended.

For a static-only preview, a local HTTP server can display the pages, but API-dependent features will not work unless the routes are available.

### 3. Check JavaScript syntax

If Node.js is installed, run the following from the project root:

```bash
node --check js/api.js
node --check js/common.js
node --check js/contributions.js
node --check js/market.js
node --check transactions/transactions-core.js
node --check transactions/transactions.js
node --test tests/transactions-core.test.js tests/transactions-api.test.js tests/transactions-demo.test.js tests/transactions-page-contract.test.js
```

A successful syntax check does not prove that the backend works or that every interface interaction is correct.

### 4. Test the interfaces

- Open each page and check that its stylesheet, logo and scripts load.
- Test the sidebar on narrow and wide screens.
- Search for market services and test the no-results state.
- Confirm that the Market page clearly displays its Under Development status.
- Test contribution loading, form validation, preparation, cancellation and confirmation.
- Test successful, pending and failed API responses.
- Verify profile-photo fallback and initials.
- Confirm that CSV exports open correctly in a spreadsheet.
- Use browser developer tools to inspect failed network requests and JavaScript errors.

Use a test environment and test accounts for financial workflows.

## Troubleshooting

| Symptom | What to check |
|---|---|
| Page has no styling | Confirm `css/app.css` exists and the relative path is correct. |
| Logo is missing | Confirm `images/skylelight-logo-transparent.png` exists and matches the HTML path. |
| API reports non-JSON response | Inspect the server response. It may be an HTML error page, login redirect or server exception. |
| API returns 404 | Confirm the backend route and web-server/proxy configuration. |
| API request is unauthorised | Check login state, cookie settings, session handling and server permissions. |
| Contribution history is empty | Check the API response format and whether records are available for the current account. |
| Market features are unavailable | Expected while the Market page remains under development. |
| External fonts or icons are missing | Check internet access and CDN availability, or host the assets locally. |
| Profile photo is not shown | Check the image URL, browser console and image-load errors. |

## Security and deployment

- Use HTTPS in production.
- Never put private API keys, payment secrets or database credentials in frontend files.
- Validate and authorise every financial operation on the backend.
- Do not trust client-supplied amounts, device IDs, status values or account identifiers.
- Protect state-changing requests against CSRF where cookie-based authentication is used.
- Apply suitable rate limits and audit logging to financial endpoints.
- Escape untrusted content before inserting it into HTML.
- Treat client-side display values as non-authoritative; validate financial and account data on the backend.
- Configure production API routes explicitly; do not deploy with an unset market endpoint if live market data is required.
- Test authentication, failure handling and duplicate submissions before accepting real contributions.

## License and ownership

No explicit open-source licence was confirmed during this inspection. Unless a licence is added, do not assume that the project is released for unrestricted reuse or redistribution.
