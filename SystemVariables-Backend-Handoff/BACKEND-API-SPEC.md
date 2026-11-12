# System Variables — Backend Handoff

## Current blocker
POST /api/SystemVariables currently returns HTTP 501 with a non-JSON
response. Implement the endpoint and return JSON for success and errors.

## Required actions

### get-variables
Request fields: action, deviceId.
Return a JSON array of saved variables. Each variable must include
id, type, value, and uses. The id is internal and must not be shown
as a table column.

### new-variable
Request fields: action, deviceId, type, value, uses.
Validate and persist the variable. Generate its unique id on the backend.

### edit-variable
Request fields: action, deviceId, id, type, value, uses.
Update the existing variable identified by id.

### delete-variable
Request fields: action, deviceId, id.
Delete the existing variable identified by id.

## Response contract
Return JSON consistently, for example:
{"status":"success","message":"Saved","data":{"id":"generated-id","type":"example","value":"example","uses":"example"}}

For list responses, document the array field used for returned rows.
For failures, return JSON such as:
{"status":"error","message":"Clear explanation"}

Use appropriate HTTP status codes. Do not return HTTP 501 or HTML
error pages for supported actions.

## Frontend integration
The page expects the shared ../js/api.js client to expose:
getSystemVariables(), createSystemVariable(type, value, uses),
editSystemVariable(id, type, value, uses), and deleteSystemVariable(id).

The shared API client is intentionally not bundled here because it
also serves other pages. Integration must preserve existing
Contributions and Marketing functionality.

## Acceptance checklist
- [ ] Endpoint accepts POST JSON and deviceId.
- [ ] Load returns all saved variables.
- [ ] Create generates an id and persists the record.
- [ ] Edit updates the correct record.
- [ ] Delete removes the correct record.
- [ ] Success and error responses are valid JSON.
- [ ] Authorization and input validation are enforced.
- [ ] All four actions are tested against the actual database.
- [ ] The frontend is tested against the deployed endpoint.

## Exact frontend action definitions

See `SYSTEM-VARIABLES-API-CLIENT.js` for the JavaScript request
implementation and exact action strings.

The frontend sends these action values:

- `get-variables`
- `new-variable`
- `edit-variable`
- `delete-variable`

All requests use POST JSON to `/api/SystemVariables`.
The shared request helper adds `deviceId` automatically.
The `id` field is required for edit and delete.
The backend generates IDs during creation.
