# System Variables — Backend Handoff

## Overview

This package contains the System Variables frontend and the API
requirements needed to complete backend integration.

## Package Contents

- `frontend/system-variables.html` — System Variables page structure.
- `frontend/system-variables.css` — Page styling and responsive layout.
- `frontend/system-variables.js` — Table rendering and CRUD interactions.
- `BACKEND-API-SPEC.md` — Backend endpoint requirements and acceptance checklist.

## Current Status

The frontend is connected to the expected API methods, but complete
CRUD functionality has not yet been verified.

**Known blocker:** `POST /api/SystemVariables` currently returns
HTTP 501 with a non-JSON response. The backend must implement the
endpoint and return valid JSON responses.

## Required Backend Actions

1. `get-variables` — retrieve saved variables.
2. `new-variable` — validate and create a variable with a generated ID.
3. `edit-variable` — update an existing variable by ID.
4. `delete-variable` — delete an existing variable by ID.

See [`BACKEND-API-SPEC.md`](BACKEND-API-SPEC.md) for request fields,
response expectations, and testing requirements.

## Integration Notes

The shared `js/api.js` client is intentionally excluded because it
is used by other pages. The frontend expects its System Variables
API methods to remain available during integration.

This package contains only the System Variables frontend and handoff
documentation. Contributions and Marketing files are not included.

## Verification

The JavaScript syntax checks, HTML parsing check, CSS brace check,
and ZIP integrity check passed during packaging. These checks do not
confirm successful backend CRUD operations or a fully correct mobile
layout; those still require testing.
