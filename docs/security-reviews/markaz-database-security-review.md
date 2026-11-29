# MARKAZ Result Management System: Database & Security Review

**Scope:** `database.php`, `env.php`, `app.php`, `session.php`, `auth.php`, `password-reset-mailer.php`
**Focus:** database setup/connection, secrets handling, session security, access control
**Not reviewed:** login endpoint, password-reset request/confirm endpoints, database schema, web server config, and any file that actually runs queries with user input (see [Not Reviewed](#not-reviewed-please-send-these-next)).

---

## Summary

The foundations are solid. PDO runs in exception mode with native prepared statements, every query in `auth.php` uses bound parameters, secrets come from the environment rather than code, and permission checks fail closed. The weaknesses are mostly **insecure defaults** (what happens when configuration is missing) and **session cookie settings**. All of them are quick fixes.

| # | Severity | File | Issue |
|---|----------|------|-------|
| 1 | **High** | `database.php` | Falls back to `root` with an empty password if env vars are missing |
| 2 | **High** | `session.php` | Cookie `secure` flag hardcoded to `false` |
| 3 | **High** | `auth.php` | Role is trusted from the session and never re-checked against the database |
| 4 | **Medium** | `app.php` | `APP_ENV` defaults to `development` |
| 5 | **Medium** | `session.php` | No idle timeout; session files in a custom path may never be cleaned up |
| 6 | **Medium** | `database.php` | Connection failures can leak the DSN/credentials in stack traces |
| 7 | **Medium** | `auth.php` | Device-block check is silently skipped if the session has no device hash |
| 8 | **Medium** | `password-reset-mailer.php` | Reset URL origin and token handling must be verified in the caller |
| 9 | Low | `env.php` | Quote stripping can mangle values; `putenv` exposes secrets to child processes |
| 10 | Low | `auth.php` | `requireLogin()` re-runs its queries many times per request |
| 11 | Low | `auth.php` | Missing JSON `Content-Type` on several error responses; duplicated response code |
| 12 | Low | `session.php` | Two near-duplicate functions |
| 13 | Low | `password-reset-mailer.php` | `SMTP_USERNAME` forced to be an email; hardcoded "administrator" wording |

---

## 1. `database.php`

### What's good
- `PDO::ERRMODE_EXCEPTION` means failures are not silent.
- `PDO::ATTR_EMULATE_PREPARES => false` gives real server-side prepared statements, which is the correct setting for SQL injection resistance.
- `utf8mb4` charset is set in the DSN.
- Credentials come from the environment, not from code.

### Issues

**1.1 (High) Insecure fallback credentials (lines 20-21)**

```php
$username = $env('DB_USER', 'root');
$password = $env('DB_PASSWORD', '');
```

If `.env` is incomplete or a variable is misspelled, the app silently connects as `root` with no password. This fails open: a misconfiguration becomes a full-privilege connection instead of an error. It also means the app would "work" with a badly configured database, so the mistake goes unnoticed.

**1.2 (Medium) Connection errors can leak credentials (line 25)**

If `new PDO(...)` throws, the exception can reach the browser or logs with a stack trace containing the DSN and constructor arguments, depending on `display_errors` and `zend.exception_ignore_args`.

**1.3 (Low) No TLS option for remote databases**

Fine while MySQL is on `127.0.0.1`. If the DB ever moves to a separate host or managed service, the connection should be encrypted.

### Recommendations

1. Remove the insecure defaults and fail closed.
2. Wrap the connection in a `try/catch`, log the real error server-side, and throw a generic one.
3. Use a **dedicated least-privilege MySQL user** instead of `root`.

```php
function getDatabaseConnection(): PDO
{
    $env = static function (string $key): string {
        $value = getenv($key);
        if ($value === false || $value === '') {
            $value = $_ENV[$key] ?? '';
        }
        return is_string($value) ? $value : '';
    };

    $host     = $env('DB_HOST') ?: '127.0.0.1';
    $port     = $env('DB_PORT') ?: '3306';
    $database = $env('DB_NAME');
    $username = $env('DB_USER');
    $password = $env('DB_PASSWORD');

    if ($database === '' || $username === '') {
        throw new RuntimeException('Database configuration is incomplete.');
    }

    $isProduction = ($env('APP_ENV') ?: 'production') === 'production';
    if ($isProduction && ($password === '' || strtolower($username) === 'root')) {
        throw new RuntimeException('Production must use a non-root DB user with a password.');
    }

    $dsn = "mysql:host={$host};port={$port};dbname={$database};charset=utf8mb4";

    try {
        return new PDO($dsn, $username, $password, [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
        ]);
    } catch (PDOException $e) {
        error_log('Database connection failed: ' . $e->getMessage());
        throw new RuntimeException('Database connection failed.');
    }
}
```

Create a restricted MySQL user for the app:

```sql
CREATE USER 'markaz_app'@'localhost' IDENTIFIED BY '<long-random-password>';
GRANT SELECT, INSERT, UPDATE, DELETE ON markaz_result_system.* TO 'markaz_app'@'localhost';
FLUSH PRIVILEGES;
```

The app user should **not** have `DROP`, `ALTER`, `CREATE`, `GRANT` or `FILE`. Run schema migrations with a separate, privileged user that the running app never uses. This limits the damage if an SQL injection bug is ever introduced elsewhere.

---

## 2. `env.php`

### What's good
- Throws if `.env` is missing instead of continuing silently.
- Skips blank lines and `#` comments, and splits on the first `=` only (so values containing `=` survive).

### Issues

**2.1 (Low) Quote stripping is too aggressive (line 28)**

```php
$value = trim($value, "\"'");
```

This strips quote characters from either end independently. A password like `abc"` or `'secret` is silently altered, producing a hard-to-diagnose authentication failure. It also doesn't handle inline comments (`KEY=value # note`).

**2.2 (Low) `putenv()` exposes secrets to child processes (line 31)**

Every secret set with `putenv` is inherited by any process the app spawns (`exec`, `shell_exec`, PDF tools, etc.) and can show up in some diagnostic output. `$_ENV` alone is sufficient since `database.php` already falls back to it.

**2.3 (Info) Existing real environment variables are overwritten**

A `.env` file will override variables set by the server or hosting panel. Usually you want the opposite: real environment first, `.env` as the fallback.

### Recommendations

```php
// Strip quotes only when they wrap the whole value
if (
    strlen($value) >= 2
    && ($value[0] === '"' || $value[0] === "'")
    && $value[strlen($value) - 1] === $value[0]
) {
    $value = substr($value, 1, -1);
}

// Don't override variables already set by the server; skip putenv()
if (!array_key_exists($key, $_ENV) && getenv($key) === false) {
    $_ENV[$key] = $value;
}
```

Also verify:
- `.env` is **outside the public web root** (or the server explicitly denies it).
- `.env` is listed in `.gitignore`, and a sanitized `.env.example` is committed instead.
- File permissions are restrictive (`chmod 600 .env`, owned by the web server user).
- If a real `.env` was ever committed to Git, **rotate every secret in it**. Deleting the file does not remove it from history.

---

## 3. `app.php`

### What's good
- `db()` uses a static singleton, so there is one connection per request.
- `require_once` is used correctly.
- `.env` is resolved from a fixed path relative to the file, not from user input.

### Issues

**3.1 (Medium) Insecure default environment (line 11)**

```php
define('APP_ENV', $_ENV['APP_ENV'] ?? 'development');
```

A missing or mistyped `APP_ENV` on the production server will put the app into development mode, which usually means verbose errors. Defaults should be safe: **production unless explicitly told otherwise**.

**3.2 (Medium) No error-display policy**

Nothing here ensures `display_errors` is off in production. Combined with finding 1.2 and the exceptions thrown in `env.php`, an unconfigured server could print internal paths or configuration details to visitors.

**3.3 (Info) `.env` path**

`dirname(__DIR__, 2) . '/.env'` places `.env` two directories above `config/`. Please confirm that location is **not** under the public document root.

### Recommendations

```php
$appEnv = strtolower((string) ($_ENV['APP_ENV'] ?? 'production'));
define('APP_ENV', in_array($appEnv, ['development', 'production'], true) ? $appEnv : 'production');

if (APP_ENV === 'production') {
    ini_set('display_errors', '0');
    ini_set('log_errors', '1');
    error_reporting(E_ALL);
} else {
    ini_set('display_errors', '1');
    error_reporting(E_ALL);
}
```

Also set `display_errors = Off` in the server's `php.ini` for production as a second layer.

---

## 4. `session.php`

### What's good
- `httponly` is on, so JavaScript cannot read the cookie.
- `use_only_cookies` and `use_strict_mode` are enabled, which blocks session ID injection via URL and rejects unknown IDs.
- `samesite = Lax` gives reasonable baseline CSRF protection.
- Sessions are stored in a private directory (`0700`).
- Staff and student sessions use separate cookie names.

### Issues

**4.1 (High) `secure` flag is hardcoded to `false` (lines 23 and 56)**

Session cookies will be sent over plain HTTP. On shared or school Wi-Fi, anyone on the network can capture a staff session cookie and take over an admin account. This should be `true` in production.

**4.2 (Medium) No idle or absolute timeout**

`lifetime => 0` only means "until the browser closes". An unattended, logged-in admin session stays valid until PHP's garbage collection removes the file. There is no server-side idle timeout.

**4.3 (Medium) Custom session directory may never be cleaned (lines 10, 46)**

On Debian/Ubuntu, PHP's built-in session garbage collection is disabled (`gc_probability = 0`) and a system cron job cleans only the *default* session path. With a custom path, expired session files can accumulate indefinitely. Set GC explicitly.

**4.4 (Info) Session ID regeneration is not visible here**

`session_regenerate_id(true)` must be called immediately after a successful login, otherwise the app is open to session fixation. This belongs in the login endpoint, which I haven't seen.

**4.5 (Low) Duplicate code**

`startSecureSession()` and `startStudentPortalSession()` are almost identical. Any fix (such as 4.1) has to be applied twice, which is how they drift apart.

### Recommendations

Merge into one function and fix the above in a single place. Because the `secure` decision depends on `APP_ENV`, make sure `app.php` is loaded first.

```php
function startSessionNamed(string $name): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }

    $sessionPath = dirname(__DIR__, 2) . '/storage/sessions';
    if (!is_dir($sessionPath) && !mkdir($sessionPath, 0700, true) && !is_dir($sessionPath)) {
        throw new RuntimeException('Unable to create session directory.');
    }

    $secure = !defined('APP_ENV') || APP_ENV === 'production';

    ini_set('session.use_cookies', '1');
    ini_set('session.use_only_cookies', '1');
    ini_set('session.use_strict_mode', '1');
    ini_set('session.gc_maxlifetime', '7200');   // 2 hours
    ini_set('session.gc_probability', '1');
    ini_set('session.gc_divisor', '100');

    session_save_path($sessionPath);
    session_name($name);
    session_set_cookie_params([
        'lifetime' => 0,
        'path'     => '/',
        'secure'   => $secure,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();

    // Idle timeout
    $idleLimit = 1800; // 30 minutes
    if (isset($_SESSION['last_activity']) && time() - $_SESSION['last_activity'] > $idleLimit) {
        $_SESSION = [];
        session_destroy();
        session_start();
    }
    $_SESSION['last_activity'] = time();
}

function startSecureSession(): void       { startSessionNamed('MARKAZ_SESSION'); }
function startStudentPortalSession(): void { startSessionNamed('MARKAZ_STUDENT_SESSION'); }
```

Also confirm `storage/` is not web-accessible (deny rule or placement outside the document root).

---

## 5. `auth.php`

### What's good
- **Every query is a prepared statement with bound parameters**, so there is no SQL injection exposure in this file.
- Account freezes and device blocks are re-checked on **every request**, so revoking access takes effect immediately instead of waiting for the session to expire.
- A deleted account (`$isFrozen === false`) is correctly treated as unauthenticated.
- Permission checks **fail closed**: a missing setting evaluates to "closed" (`systemAccessEnabled`), and unknown roles are denied.
- Permission keys are whitelisted before use (`managementPermissionAllowed`, `requireRolePermission`), so the dynamically built setting key (line 427) can't be abused.
- Teacher access is scoped to assigned classes and subjects.
- Role tiers are clear (admin / exam officer / teacher / management).

### Issues

**5.1 (High) Role is trusted from the session (lines 71, 94)**

```php
$role = (string) ($_SESSION['admin_role'] ?? '');
```

The freeze check queries the `admins` table every request, but the role is read from the session, which was set at login. If an admin is demoted (for example from `admin` to `teacher`), their existing session keeps full admin rights until they log out or the session expires. The freeze mechanism shows the intent to support live revocation. The role should get the same treatment.

**5.2 (Medium) Device-block check can be skipped (lines 47-48)**

```php
if (preg_match('/^[a-f0-9]{64}$/i', $deviceHash)) { ... }
```

If the session has no `device_token_hash`, or it's malformed, the block check is skipped instead of denied. Confirm login always sets it. If it does, treat a missing or invalid hash as a failed check.

**5.3 (Medium) `requireLogin()` alone permits any role**

`requireLogin()` authenticates but doesn't authorize. Any endpoint that calls only `requireLogin()` (or `currentAdminRole()`) is open to *every* role, including `student`. Audit every endpoint to ensure each one calls a specific guard (`requireAdmin`, `requireResultStaff`, `requireSeniorAdmin`, etc.).

**5.4 (Low) Repeated queries per request (lines 92, 122, 161, 190, 306, 334, 352, 373, 390)**

`currentAdminRole()` calls `requireLogin()` each time, and most guards call `currentAdminRole()`. A request passing through several guards runs the freeze, device, and settings queries several times. `systemAccessEnabled()` also re-queries the same setting repeatedly. This is a performance cost, not a security hole, and is easy to remove with a per-request flag and cache.

**5.5 (Low) Inconsistent error responses (e.g. lines 257, 268, 290, 398, 419, 465)**

Some error responses call `echo json_encode(...)` without setting `Content-Type: application/json`, unlike the rest of the file. The same ~8-line block is copy-pasted around 15 times, which is where the inconsistency came from.

**5.6 (Low) Session destroy doesn't clear the cookie (lines 29-32, 55-58)**

`session_destroy()` removes server-side data, but the browser keeps sending the old cookie. Harmless with `use_strict_mode`, but cleaner to expire it.

**5.7 (Low) Redundant checks**

`requireLogin()` already enforces the portal switches (`exam_officer_access`, `teacher_access`, ...) for all non-admin roles (lines 71-88). `requireAdmin()` and `requireResultStaff()` then re-check the same switches. Not harmful, but it adds queries and two places to update when rules change.

**5.8 (Info) Housekeeping**

- Lines 236-241 contain an orphaned docblock ("Enforce independently assigned role permissions...") that doesn't belong to any function.
- `requireRolePermission()` for teachers only accepts assignments with `subject_id IS NULL` (whole-class). Confirm that is intended, since `requireTeacherAssignment()` also allows subject-specific assignments.
- The `$_GET['class_id']` / `$_GET['class_type']` fallback (lines 433-434) is validated, but passing them as explicit parameters is clearer and safer.

### Recommendations

**Re-check role from the database** (adjust column names to your schema) and refresh the session value:

```php
$stmt = db()->prepare('SELECT is_frozen, role FROM admins WHERE id = ? LIMIT 1');
$stmt->execute([(int) $_SESSION['admin_id']]);
$account = $stmt->fetch();

if ($account === false) { /* 401: account removed */ }
if ((bool) $account['is_frozen']) { /* 403: blocked */ }

$_SESSION['admin_role'] = (string) $account['role'];
```

**Run `requireLogin()` once per request:**

```php
function requireLogin(): void
{
    static $verified = false;
    if ($verified) {
        return;
    }
    // ... all existing checks (each failure path already exits) ...
    $verified = true;
}
```

**Cache setting lookups per request:**

```php
function systemAccessEnabled(string $settingKey): bool
{
    static $cache = [];
    if (!array_key_exists($settingKey, $cache)) {
        // ... existing query ...
        $cache[$settingKey] = in_array(strtolower(trim((string) $value)), ['1', 'true', 'yes', 'on'], true);
    }
    return $cache[$settingKey];
}
```

**Replace the repeated error blocks with one helper:**

```php
function jsonError(int $status, string $message, array $extra = []): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['success' => false, 'message' => $message] + $extra);
    exit;
}

function destroyAuthSession(): void
{
    $_SESSION = [];
    if (session_status() === PHP_SESSION_ACTIVE) {
        $p = session_get_cookie_params();
        setcookie(session_name(), '', [
            'expires'  => time() - 3600,
            'path'     => $p['path'],
            'secure'   => $p['secure'],
            'httponly' => $p['httponly'],
            'samesite' => $p['samesite'],
        ]);
        session_destroy();
    }
}
```

Usage example:

```php
jsonError(403, 'This account has been blocked.', ['account_frozen' => true]);
```

---

## 6. `password-reset-mailer.php`

### What's good
- SMTP credentials come from the server environment, not code.
- Config is validated up front (host, port range, encryption type, email formats).
- STARTTLS or SMTPS is always used, and certificate verification is left at PHPMailer's secure default.
- `SMTPDebug = 0` prevents SMTP traffic from being echoed to visitors.
- The name and URL are HTML-escaped before going into the email body.
- A plain-text alternative is included, and the connection has a timeout.
- The email states the expiry and that the link is single-use.

### Issues

**6.1 (Medium) Reset URL origin must be verified in the caller (line 13)**

This function trusts whatever `$resetUrl` it is given. If the calling code builds the URL from `$_SERVER['HTTP_HOST']`, an attacker can send a reset request with a forged `Host` header, causing the victim to receive a legitimate email whose link points to the **attacker's** domain (password reset poisoning). The URL base must come from a fixed config value such as `APP_URL`.

**6.2 (Medium) Token handling is outside this file but critical**

The email promises "expires in 30 minutes and can only be used once." That must be enforced server-side. Verify that:
- tokens are generated with `random_bytes()` (at least 32 bytes);
- only a **hash** of the token is stored in the database (`hash('sha256', $token)`), so a database leak doesn't hand out working reset links;
- the token is deleted or marked used immediately after a successful reset;
- all other tokens for that account are invalidated when a new one is requested or when the password changes;
- existing sessions for the account are invalidated after a password reset.

**6.3 (Medium) Account enumeration risk**

The function throws if the recipient email is invalid and the caller presumably looks up the account first. The "request reset" endpoint should return the **same message and similar timing** whether or not the email exists. Exceptions from this function (which can contain SMTP server responses) should be logged, never shown to users.

**6.4 (Low) Username forced to be an email (line 38)**

Several SMTP providers use non-email usernames (for example `apikey`). Only `MAIL_FROM` needs to be a valid email address.

**6.5 (Low) Hardcoded wording**

The subject and body say "administrator", but the system also has exam officers, teachers, and management accounts. Consider "account" instead.

**6.6 (Low) Autoload inside the function (lines 15-19)**

Loading Composer's autoloader belongs in the application bootstrap, not inside a mail function.

### Recommendations

```php
// Only validate the sender address, not the SMTP username
if (!filter_var($from, FILTER_VALIDATE_EMAIL)) {
    throw new RuntimeException('MAIL_FROM must be a valid email address.');
}

// Refuse non-HTTPS links in production
if (defined('APP_ENV') && APP_ENV === 'production' && !str_starts_with($resetUrl, 'https://')) {
    throw new RuntimeException('Reset URL must use HTTPS in production.');
}
```

In the caller, build the link from configuration:

```php
$resetUrl = rtrim($_ENV['APP_URL'], '/') . '/reset-password.php?token=' . urlencode($token);
```

Serve the reset page with `Referrer-Policy: no-referrer` so the token is not leaked to third-party resources through the Referer header.

---

## 7. Cross-Cutting Recommendations

**Secrets & configuration**
- Rotate any credential that has ever been committed, pasted into chat, or shared.
- Keep `.env` out of Git and out of the web root; commit only `.env.example`.
- Use different credentials for development and production.

**Database**
- Use a least-privilege DB user (section 1) and a separate migration user.
- Bind MySQL to localhost (`bind-address = 127.0.0.1`) unless remote access is needed, and firewall port 3306.
- Set up automated, encrypted, tested **backups**. This system holds student results, so integrity matters as much as secrecy.

**Authentication hardening**
- Passwords: `password_hash()` with `PASSWORD_DEFAULT` or Argon2, verified with `password_verify()`, and `password_needs_rehash()` on login.
- Call `session_regenerate_id(true)` right after login and on privilege changes.
- Add login rate limiting or lockout (per account and per IP).
- Add **CSRF tokens** to all state-changing requests. `SameSite=Lax` helps but isn't sufficient on its own.

**Transport & headers**
- Enforce HTTPS site-wide and add HSTS.
- Send `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` (or CSP `frame-ancestors`), and a reasonable `Content-Security-Policy`.

**Operations**
- Log security events (failed logins, freezes, blocks, resets, role changes) with timestamps and IPs.
- Keep PHP, MySQL, and Composer dependencies (especially PHPMailer) up to date.
- Make sure the student result portal can only ever query the **logged-in student's own** records, with the student ID taken from the session and never from a request parameter.

---

## Suggested Order of Work

1. `database.php`: remove root/empty-password defaults, add try/catch, create the restricted DB user.
2. `session.php`: set `secure` correctly, merge the two functions, add GC and idle timeout.
3. `app.php`: default `APP_ENV` to production and turn off `display_errors`.
4. `auth.php`: re-check the role from the database; memoize `requireLogin()`; audit endpoints that use only `requireLogin()`.
5. `password-reset-mailer.php` and its callers: confirm fixed `APP_URL`, hashed single-use tokens, uniform responses.
6. Remaining cleanup: `env.php` quote handling, `jsonError()` helper, orphaned comments.

---

## Not Reviewed (Please Send These Next)

These files are where the highest-impact bugs usually hide, so this review is incomplete without them:

- **Login endpoint:** password verification, session regeneration, rate limiting, device-token creation
- **Password-reset request and confirm endpoints:** token generation/storage/expiry, enumeration behavior
- **Database schema / migrations:** `admins`, `login_devices`, `settings`, `account_permissions`, `teacher_assignments`, reset tokens
- **Any endpoint that accepts user input and runs queries:** especially result viewing, search, export, and the student portal
- **Web server config** (`.htaccess` / nginx): access to `.env` and `storage/`, HTTPS redirect, headers
- **`.gitignore` and `.env.example`**
