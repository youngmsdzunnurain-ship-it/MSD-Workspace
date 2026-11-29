# MARKAZ Result Management System: Helper Scripts Review (Part 3)

**Scope:** `student-portal-access.php`, `student-photos.php`, `website-image-storage.php`, `online-class.php`, `online-class-archives.php`, `result-progress.php`, `ss-curriculum.php`, `subject-categories.php`
**Focus:** student portal access, file uploads, session separation, backup encryption, and data-changing helpers
**Companion to:** Part 1 (core config/auth/session files) and Part 2 (finance, lockout, AI helpers)
**Not reviewed:** the code that *creates* the student-portal grant (the result lookup endpoint), the online-class login, the photo upload endpoint, the backup/restore endpoints, and the web server config.

---

## Summary

Several of these files are well built. The backup encryption uses authenticated AES-256-GCM with a fresh salt and nonce per file, photo filenames are random and never taken from the user, the manifest writer is atomic, and the student-portal grant is tied to one student, one class, and an expiry time. The two things I'd fix first are `ss-curriculum.php`, which rewrites academic data as a side effect, and the possibility that the project runs from Android shared storage, where the file permissions recommended in Part 1 do nothing.

| # | Severity | File | Issue |
|---|----------|------|-------|
| 1 | **High** | `ss-curriculum.php` | "Ensure" function deletes and rebuilds subject mappings for every SS class, and overwrites shared subjects (name, category, active flag), with no lock or confirmation |
| 2 | **High** (if confirmed) | `website-image-storage.php` (comment) | The project appears to run from Android shared storage, where file permissions are not enforced |
| 3 | Medium | `student-portal-access.php` | The whole student portal depends on a grant created elsewhere; the grant is not re-validated here, and the session lock is held for the whole request |
| 4 | Medium | `student-photos.php` | Student photos are saved inside the public web root with no access control |
| 5 | Medium | `student-photos.php` | Image is checked by header only: no re-encoding, EXIF/GPS kept, no dimension limit |
| 6 | Medium | `online-class.php` | Online-class students are logged in through the **staff** session |
| 7 | Medium | `online-class-archives.php` | Backup password only has to be non-empty; PBKDF2 iteration count is below current guidance |
| 8 | Medium | `online-class-archives.php` | `gzdecode()` has no output size limit (decompression bomb) |
| 9 | Medium | `online-class.php` | JSON endpoints have no origin/Content-Type check |
| 10 | Low | `result-progress.php` | Behaviour completion is overwritten by the last row for a student |
| 11 | Low | `website-image-storage.php` | Replacement values are not validated; concurrent edits can be lost |
| 12 | Low | `subject-categories.php` | Possible mix-up between "level" and "group", plus a few classification and code-generation edge cases |
| 13 | Low | several | Duplicated alias lists and completion logic that can drift apart |

---

## 1. `student-portal-access.php`

This is the file I asked for earlier because the student AI helper depends on it.

### What's good
- **Isolated student session.** It only starts the student session when the request is explicitly marked `student_portal=1` **and** the student cookie exists. A leftover student cookie can never shadow a signed-in staff session (the comment says so, and the code does it).
- The grant has an **expiry** (`expires_at`), and an expired grant is removed.
- With `$requireQueryMatch = true`, the student ID, class ID, and class type in the URL must **exactly match** the grant. Changing `student_id` in the URL to look at someone else's results returns `null`.
- Only `conventional` class type is accepted on that path.
- The function never trusts the URL alone: access always comes from server-side session data.
- The session is closed on every failure path.

### Issues

**1.1 (Medium) The security of the portal sits in code I haven't seen**

This function only *reads* a grant. The grant is created by the lookup endpoint after "verifying the student, class, period, and result-release status". How a student proves who they are (admission number only? a PIN?), whether lookups are rate limited, and whether the lookup reveals if an admission number exists are the questions that decide how safe the portal is. Please send that file.

**1.2 (Medium) The grant is trusted for its whole lifetime**

Nothing here re-checks, on later requests, that the student is still active, that the results are still released, or that the academic period hasn't changed. The AI helper re-checks these (good), but every other portal endpoint has to do the same. A short expiry (for example 15-30 minutes) limits the gap.

**1.3 (Low) The session stays open on success (lines 38-57)**

`session_write_close()` is called on failure paths but not on success. The PHP session file stays locked until the request ends, so a slow request (such as the 20-second AI call) blocks every other request from that student's browser. Copy the grant into a variable and release the session right away. `session_id()` still works after closing.

**1.4 (Low) Cookie format is not checked (line 20)**

Any non-empty cookie value starts a session. With `use_strict_mode` an unknown ID is replaced, but each request can still create a session file. Validate the format first (and make sure session garbage collection is configured, as recommended in Part 1).

**1.5 (Low) Arabic-class students are excluded here but handled elsewhere**

This function rejects any `class_type` other than `conventional`, but `markaz-ai.php` has a full code path for Arabic-class students that can never be reached. Either support Arabic classes in the portal or remove the dead branch.

### Recommendation

```php
$cookie = (string) ($_COOKIE['MARKAZ_STUDENT_SESSION'] ?? '');
if (!preg_match('/^[A-Za-z0-9,-]{22,128}$/', $cookie)) {
    return null;
}

startStudentPortalSession();
$scope = $_SESSION['student_portal_result_access'] ?? null;

if (!is_array($scope) || (int) ($scope['expires_at'] ?? 0) < time()) {
    unset($_SESSION['student_portal_result_access']);
    session_write_close();
    return null;
}

session_write_close();   // release the session lock; $scope is already copied
// ... query-match checks as before ...
return $scope;
```

If any caller writes to the student session after this call, reopen it only at that point.

---

## 2. `student-photos.php`

### What's good
- Size cap of 3 MB, `is_uploaded_file()`, and an allow-list of three image types.
- **The extension comes from the detected image type**, never from the uploaded filename, and the filename is 128 bits of random hex. No user-controlled text ends up in the path.
- The academic-session folder name is sanitised with a strict character filter and trimmed, so it can't contain path separators or become `..`.
- Directory and file permissions are set explicitly (0755 / 0644).
- Clear error messages that don't expose server paths.

### Issues

**2.1 (Medium) Photos of children are saved inside the public web root (lines 50-52)**

Files go to `public/images/<session>/<random>.jpg`, so anyone with the URL can open them, forever, with no login. The random name makes guessing impractical, but links leak (shared screenshots, referrer headers, browser history, server logs, caches, a page that is later made public). There is no way to revoke access to a single photo, and no check that the viewer is allowed to see that student.

**2.2 (Medium) Validation is header-only (lines 22-31)**

`getimagesize()` confirms the file *starts* like an image. A "polyglot" file (a valid image header followed by PHP code or script) passes. Because the extension is forced from the detected type, it would normally just be an image on disk, but if the server is ever misconfigured to run PHP in that folder, it becomes remote code execution. The file is also stored byte for byte, so:
- **EXIF data is kept**, including GPS location and device details from phone photos of children.
- There is **no dimension limit.** A 3 MB PNG can declare a huge canvas (for example 30,000 × 30,000 pixels), which exhausts memory when it is resized or displayed.

**2.3 (Low)**
- When a student's photo is replaced or the student is removed, the old file isn't deleted here, so orphaned photos build up. Set a retention rule.
- The caller must check that the logged-in user is allowed to upload (this function does no permission check).
- Check that the stored path is escaped and validated when it is later printed into pages.

### Recommendations

1. **Store photos outside the web root** (for example `storage/student-photos/`) and serve them through a small PHP endpoint that checks the session and permission (staff role, or the student's own portal grant) before sending the file. Add `Cache-Control: private`.
2. **Re-encode every upload** with GD. That removes hidden payloads and EXIF data, and enforces the dimension limit:

```php
[$width, $height] = $imageInfo;
if ($width < 50 || $height < 50 || $width > 4000 || $height > 4000) {
    throw new InvalidArgumentException('Photo dimensions are out of range.');
}

$image = match ($mime) {
    'image/jpeg' => @imagecreatefromjpeg($tmpFile),
    'image/png'  => @imagecreatefrompng($tmpFile),
    'image/webp' => @imagecreatefromwebp($tmpFile),
};
if (!$image) {
    throw new InvalidArgumentException('The image could not be read.');
}

$saved = match ($mime) {
    'image/jpeg' => imagejpeg($image, $destination, 85),
    'image/png'  => imagepng($image, $destination, 6),
    'image/webp' => imagewebp($image, $destination, 85),
};
if (!$saved) {
    throw new RuntimeException('Unable to save student photo.');
}
```

   (For JPEGs, apply the EXIF orientation before re-encoding so portrait photos don't end up sideways.) Resizing to a standard size, for example 400 × 400, also saves disk space.
3. **If photos must stay under `public/`**, block script execution in that folder.

   Apache:
```apache
<FilesMatch "\.(php|phtml|phar)$">
    Require all denied
</FilesMatch>
Options -Indexes
```
   nginx:
```nginx
location ~* ^/images/.*\.(php|phtml|phar)$ { return 403; }
autoindex off;
```

---

## 3. `website-image-storage.php`

### What's good
- **Atomic writes**: a unique temporary file next to the target, then `rename()`, so readers never see a half-written manifest.
- The temp file is removed in a `finally` block, so failures don't leave debris.
- Restrictive modes (0750 for the folder, 0640 for the file).
- A broken or missing manifest behaves as an empty list instead of crashing.
- Entries that aren't plain non-empty strings are dropped.
- The comment explains why `LOCK_EX` isn't used.

### Issues

**3.1 (High if confirmed) The project appears to run from Android shared storage**

The comment about "Android shared storage (the app's normal Termux project location)" suggests the whole project, including `.env`, sessions, and uploads, lives on shared storage under Termux. On that storage:
- **Unix file permissions are not enforced.** The `0640`, `0750`, `0700`, and `chmod 600 .env` recommendations from Part 1 would have no effect, and any app on the phone with storage access could read `.env` (database and mail passwords), session files, backups, and student photos.
- File locking isn't supported (as the comment says). PHP's default session handler also depends on locking, so concurrent requests from the same user may overwrite each other's session data.

**This is conditional on your friend's real setup.** If it's only a development or demo setup, treat it as a note.

**3.2 (Low) Values are not validated**

Replacement values are any non-empty string. Wherever they are printed into `<img src>` or used to read a file, a bad value could point to an external tracking URL, a `javascript:` or `data:` URI, or a path like `../../.env`. Only admins write the manifest, but a compromised or careless admin shouldn't be able to do this.

**3.3 (Low) Lost updates**

The atomic rename prevents corrupt files but not **lost edits**: two admins who each read, change, and write will overwrite one another. Low impact with few admins.

**3.4 (Low)** No size limit on the manifest when it is read, and no `JSON_INVALID_UTF8_SUBSTITUTE` when it is written.

### Recommendations
- If the project is on shared storage, move everything except the public web files into Termux's **private home directory** (`$HOME`, not `~/storage/shared`), where permissions are enforced. For real production use, a proper host or VPS is much safer than a phone (power loss, patching, backups, network exposure).
- Validate on write (and again on read):

```php
function websiteImageReplacementIsSafe(string $value): bool
{
    return (bool) preg_match('#^images/[A-Za-z0-9._/-]{1,200}$#', $value)
        && !str_contains($value, '..');
}
```

- Consider storing these mappings in a database table instead. MySQL provides row-level updates and locking, which a JSON file cannot.

---

## 4. `online-class.php`

### What's good
- Consistent JSON helpers with `Content-Type`, `no-store`, and correct status codes.
- `onlineClassStudentSession()` checks the portal switch **and** the student's `is_active` flag on **every request**, so closing access or deactivating a student takes effect at once, and the session keys are cleared.
- It **fails closed**: a missing setting is treated as closed, and an unknown student returns an error.
- Score validation checks that values are numeric, within 0 to the field's maximum (20 / 20 / 60), and rounds to 2 decimals. Booleans and arrays are rejected.
- All queries are prepared statements.
- The error messages don't reveal whether an account exists.

### Issues

**4.1 (Medium) Online-class students use the staff session (line 34)**

`startSecureSession()` is the same session (and cookie) that staff use, and the student ID is saved in it as `online_student_id`. Staff and students share one session store and one cookie, and a single browser could hold both an `admin_id` and an `online_student_id`. Nothing here shows a flaw today, but it means any code that treats "has a session" as meaningful, or any future change to the keys, can mix the two. The main student portal avoids this with its own `MARKAZ_STUDENT_SESSION`; online class should do the same. The login code also needs to call `session_regenerate_id(true)` when it sets `online_student_id`.

**4.2 (Medium) No request-origin or Content-Type check (lines 11-16)**

`onlineClassInput()` accepts any body that decodes as JSON, whatever the `Content-Type`. A cross-site HTML form can send a JSON-looking body as `text/plain`. The `SameSite=Lax` cookie flag blocks this in modern browsers, but that is the only layer. Finance and the AI helper both have an origin check and this file doesn't.

**4.3 (Low)**
- `is_numeric()` also accepts values such as `"1e1"` (=10) and `" 5"`. They stay within the limits, so it is harmless, but a stricter pattern such as `^\d{1,2}(\.\d{1,2})?$` is cleaner.
- No body-size cap on `php://input`.
- The settings query runs on every call; cache it per request.
- The remark labels (such as "Poor" for scores under 30) are shown to children; consider whether gentler wording fits the school.

### Recommendations

```php
function onlineClassStudentSession(): int
{
    startSessionNamed('MARKAZ_ONLINE_SESSION');   // dedicated cookie, same hardening as Part 1
    // ... rest unchanged ...
}

function onlineClassInput(): array
{
    markazRequireSameOrigin();                    // one shared function (see Part 2)
    if (stripos((string) ($_SERVER['CONTENT_TYPE'] ?? ''), 'application/json') !== 0) {
        onlineClassJsonError(415, 'Send JSON.');
    }
    $raw = file_get_contents('php://input', false, null, 0, 1048577);
    if ($raw === false || strlen($raw) > 1048576) {
        onlineClassJsonError(413, 'Request too large.');
    }
    $data = json_decode($raw, true);
    if (!is_array($data)) onlineClassJsonError(400, 'Send a valid JSON request.');
    return $data;
}
```

---

## 5. `online-class-archives.php`

### What's good
- **AES-256-GCM** (authenticated encryption), so tampering is detected and not just hidden.
- A **new random salt (16 bytes) and nonce (12 bytes) for every backup**, which is correct for GCM (reusing a nonce with the same key would be a serious failure).
- The key is derived from the password with PBKDF2-SHA256, not used directly.
- The 16-byte tag length is verified on encryption, and the header (magic, minimum length) is verified on decryption.
- A version marker (`MOCBKP1`) is built in, so the format can be upgraded.
- Decryption failure returns `null` without saying why (wrong password vs tampered file).
- JSON encoding uses `JSON_THROW_ON_ERROR`, and decoding is wrapped in a try/catch.
- Data is compressed *before* encryption, which is the correct order.

### Issues

**5.1 (Medium) Weak passwords are accepted (line 26)**

Only an empty password is rejected. A backup with the password `1234` would be encrypted but trivially guessable offline, since anyone holding the file can try passwords as fast as their hardware allows. The backup contains student names and scores.

**5.2 (Medium) Iteration count is below current guidance (lines 31, 63)**

PBKDF2-HMAC-SHA256 with 210,000 iterations was a good number a few years ago. OWASP's current guidance for PBKDF2-HMAC-SHA256 is **600,000** (210,000 is the figure given for SHA-512). Since the iteration count is hard-coded and not stored in the file, upgrading later needs a new format version.

**5.3 (Medium) No size limit when decompressing (line 81)**

`gzdecode($compressed)` has no maximum output size. A small gzip file can expand to gigabytes and exhaust memory. Archives that pass GCM authentication are trustworthy (only someone with the password can create them), but `onlineClassArchiveDecode()` is also the function for "stored archive payloads", and unauthenticated or corrupted data would reach it.

**5.4 (Low)**
- The returned array holds both the raw file and its base64 copy, which doubles memory use for large backups.
- Whatever restores the archive must validate its contents (types, IDs, ranges) and not insert them blindly.
- Make sure backup passwords are never logged or stored.

### Recommendations

```php
// 1) Minimum password strength
if (mb_strlen($password) < 12) {
    throw new InvalidArgumentException('Backup password must be at least 12 characters.');
}

// 2) Versioned iteration counts (new backups use V2, old ones still decrypt)
const MOC_BACKUP_FORMATS = [
    'MOCBKP1' => 210000,
    'MOCBKP2' => 600000,
];
// Encrypt: write the 'MOCBKP2' magic and derive the key with 600000 iterations.
// Decrypt: read the magic, look up its iteration count in MOC_BACKUP_FORMATS, reject unknown magics.

// 3) Cap decompressed size (50 MB here; choose what fits your largest real backup)
$json = @gzdecode($compressed, 50 * 1024 * 1024);
```

Optionally, move to Argon2id (`sodium_pwhash`) with libsodium, which is available in modern PHP and is harder to attack with graphics cards.

---

## 6. `result-progress.php`

### What's good
- Pure function with no database or user-input risk.
- Careful input handling: unknown class types, zero IDs, and rows without a subject are skipped.
- A score of `0` correctly counts as *entered* (it checks for `null` or `''`, not falsiness).
- Behaviour rows can't create phantom students.
- Students are counted once even if they belong to both a conventional and an Arabic class.
- The comments explain the rules and point to the matching rule in `class-completion.php`.

### Issues

**6.1 (Low) The last behaviour row wins (lines 92-93)**

```php
$students[$studentKey]['behaviour_started']  = $hasAny;
$students[$studentKey]['behaviour_complete'] = $hasAll;
```

Each behaviour row *replaces* the previous result for that student. If the query returns more than one row for a student (several periods, duplicates), a complete row followed by an incomplete one makes the student look incomplete, and the outcome depends on row order.

**6.2 (Low) Duplicate logic**

The comment says this matches `api/results/class-completion.php`. Two copies of the rule can drift apart and show different numbers on different dashboards. Call one shared function from both places.

**6.3 (Info)** `expected_results` and `completed_results` count rows across all of a student's class contexts, while students are counted once. That's consistent with the comments, but the percentage and the student counts answer slightly different questions, so label them clearly in the UI.

### Recommendation

```php
$students[$studentKey]['behaviour_started']  = $students[$studentKey]['behaviour_started']  || $hasAny;
$students[$studentKey]['behaviour_complete'] = $students[$studentKey]['behaviour_complete'] || $hasAll;
```

and make sure the caller passes behaviour rows for **one academic period only**. Add a few unit tests (zero scores, duplicate rows, a student in two classes).

---

## 7. `ss-curriculum.php`

### What's good
- **Correct transaction handling**: it only starts a transaction if the caller hasn't, commits only what it started, rolls back on any error, and rethrows.
- All queries are prepared, and the curriculum is a fixed list in code, so no user input reaches the SQL.
- It is **idempotent**: if a class already matches, nothing is changed.
- It reuses the **earliest** matching subject ID, so existing subjects and scores stay linked.
- It limits itself to SS1-SS3 classes and leaves Arabic and other levels alone. The comments say clearly what it does and doesn't touch.
- Historic results are not deleted.

### Issues

**7.1 (High) A destructive rewrite that runs as a side effect (lines 31-117)**

The function is named "ensure", which suggests it is called while a page or class is loaded. When it runs for **one** SS class, it changes **all** SS1-SS3 classes:
- It **deletes every `class_subjects` row** for each non-matching class and re-inserts the fixed list of 11 subjects. Any subject an admin added (an elective, a special subject, a different order) disappears from that class's mapping on the next call. Results already entered for that subject stay in the table, but the subject is no longer mapped, so it can drop out of report cards, entry screens, and `result-progress.php` counts.
- It **overwrites shared subject records** (line 70): `UPDATE subjects SET name = ?, category = 'Senior Secondary', is_active = 1`. The `subjects` table is global and the lookup reuses the earliest subject with a matching name across **all levels**. If "Mathematics" (or English, Quran, Computer, and so on) is also used in primary or JSS, that single record is renamed and its category is set to `Senior Secondary`, which can hide it from the other levels. It also **turns subjects back on** after an admin deactivated them.
- It uses the alias list to merge different names (for example `ICT` and `Computer Studies` both become `computer`), renaming the earliest record.
- There is **no lock**. Two requests running together can both delete and re-insert, which risks duplicate-key errors or deadlocks.
- It loads every class and every subject on each call, even when nothing needs changing.
- It has no authorization of its own and writes nothing to an audit log.

**7.2 (Low)** It processes inactive classes too, and classes whose names include an arm (for example "SS 1 A") are silently skipped.

### Recommendations
1. **Don't run it implicitly.** Turn it into a migration, or an Admin-only action ("Apply approved SS curriculum") that first shows a preview of what will be added and removed, asks for confirmation, and writes an audit entry.
2. **Make the changes a diff, not a delete-all.** With a unique key on `(class_id, subject_id)`:

```sql
DELETE FROM class_subjects WHERE class_id = ? AND subject_id NOT IN (/* approved ids */);

INSERT INTO class_subjects (class_id, subject_id, is_required, sort_order)
VALUES (?, ?, 1, ?)
ON DUPLICATE KEY UPDATE is_required = 1, sort_order = VALUES(sort_order);
```

   Better still, don't remove admin-added subjects automatically; report them in the preview.
3. **Don't rewrite existing subjects.** For a subject that already exists, leave its name, category, and active flag alone, or create separate Senior Secondary subject records if the levels need different settings.
4. **Add a lock** so only one run happens at a time:

```php
$locked = (int) $pdo->query("SELECT GET_LOCK('markaz_ss_curriculum', 5)")->fetchColumn();
if ($locked !== 1) {
    throw new RuntimeException('A curriculum update is already running.');
}
try {
    // ... the work ...
} finally {
    $pdo->query("SELECT RELEASE_LOCK('markaz_ss_curriculum')");
}
```

5. Restrict to active classes and keep a version flag (for example a `ss_curriculum_version` setting) so the work is skipped when nothing has changed.

---

## 8. `subject-categories.php`

### What's good
- Pure functions with no database or user-input risk.
- Normalisation removes punctuation and case, so "Islamic Studies", "islamic-studies" and "ISLAMIC STUDIES" all match.
- Unknown names fall back to `Other`, so nothing breaks.
- The unique-code generator handles suffixes safely and has a loop limit to prevent endless loops.
- A clear comment states what the grouping is for ("without changing school-level eligibility").

### Issues (all Low)

**8.1 Possible mix-up between "category" and "group"**

This file says the grouping doesn't change school-level eligibility, but `ss-curriculum.php` writes `category = 'Senior Secondary'`, which looks like a school-level value, into the subjects table. Confirm these are two separate columns. If both write to the same one, they overwrite each other.

**8.2 Classification choices**

`civiceducation` and `economics` are listed under "Science". They are normally treated as social-science or humanities subjects. This is the school's decision, but worth a second look.

**8.3 Code generation edge cases**
- The unique list is passed in by the caller. Two admins creating subjects at the same moment can get the same code. The table needs a UNIQUE index on the code, with a retry when the database reports a duplicate.
- A code with a suffix can exceed the column length (a 12-character base plus digits). Check the column size.
- Subject names written only in Arabic script contain no A-Z or 0-9 characters, so the function throws "A valid subject name is required". Make sure the screen handles that and lets the admin type a code.
- Acronyms collide often (for example two three-word subjects). The suffix logic handles it, but the resulting codes (`IRS2`) aren't meaningful.

**8.4 Duplicate alias lists**

`ss-curriculum.php` and this file each keep their own list of subject aliases (`ict`, `computerstudies`, `quranicstudies`, and so on). They will drift apart over time. Keep one shared normaliser and one alias table.

---

## 9. Cross-Cutting Recommendations

**Session handling**
- Give each user type its own session cookie: staff, student portal, and online-class students (item 4.1).
- Release the session lock before slow work, including the AI provider call (item 1.3 and Part 2, item 11).
- Regenerate the session ID whenever a login sets a user ID.

**File storage and uploads**
- Keep sensitive files (student photos, backups, `.env`, session files) **outside** the web root and serve them through checked endpoints.
- Re-encode every uploaded image and cap its dimensions.
- Confirm where the server really stores the project. If it is Android shared storage, move private files to Termux's private home folder or to a proper server (item 3.1).

**Data-changing helpers**
- Anything that rewrites academic data (`ss-curriculum.php`) should be an explicit, logged, Admin-confirmed action, not a side effect of loading a page.
- Use database locks for jobs that must not run twice at once.

**Shared code**
- One origin/CSRF function for finance, AI, and online class (Part 2, item 6.1).
- One subject-name normaliser, one completion-rule function.
- Add small unit tests for the pure functions (`result-progress.php`, `subject-categories.php`, the archive encrypt/decrypt round trip including a wrong password and a tampered byte).

**Backups**
- Test restoring an encrypted backup regularly. A backup that can't be restored is not a backup.
- Store the backup password somewhere separate from the backup file.

---

## 10. Suggested Order of Work

1. `ss-curriculum.php`: stop it running implicitly; add a preview, a lock, and a diff-based update; stop rewriting shared subjects.
2. Confirm where the project runs. If it is on Android shared storage, move `.env`, sessions, uploads, and backups to private storage.
3. `student-photos.php`: re-encode uploads, cap dimensions, add script-blocking rules, and plan the move to protected storage.
4. `online-class.php`: separate session cookie, regenerate the session ID on login, add origin and Content-Type checks.
5. `online-class-archives.php`: minimum password length, a `MOCBKP2` format with 600,000 iterations, and a decompression limit.
6. `student-portal-access.php`: release the session early, validate the cookie format, and review the grant-creating lookup endpoint.
7. Smaller cleanups: behaviour flags in `result-progress.php`, manifest validation, code-generation edge cases, shared alias list.

---

## Not Reviewed (Please Send These Next)

- **The student result lookup endpoint** (creates `student_portal_result_access`): how students are identified, rate limiting, what it reveals about unknown accounts, grant lifetime.
- **The online-class login endpoint:** session regeneration, lockout use, how `online_student_id` is set.
- **The photo upload endpoint:** permission check, replacing and deleting old photos.
- **The backup/restore endpoints:** where passwords come from, size limits, how restored data is validated.
- **The finance, AI chat, and device heartbeat endpoints** listed in Part 2.
- **Web server configuration and deployment notes:** where the project actually runs, how it is exposed to the internet, and where backups go.
