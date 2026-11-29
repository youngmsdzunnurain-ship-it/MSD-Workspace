# MARKAZ Security Audit Bundle

This folder is reserved for the MARKAZ security-audit handoff archive and its supporting manifest.

## Handling requirements

- Keep this repository private.
- Do not commit environment files, credentials, API keys, SMTP secrets, session files, logs, private student photos, personal records, or database backups containing records.
- The archive must contain schema-only database output, with no table data.
- Redact database account identifiers and password hashes in grant reports.
- Exclude historical backup directories and SQL data dumps from the source archive.
- Preserve the original security review documents in `../..` under `docs/security-reviews/`.

The uploaded archive is being checked against these requirements before it is added here.
