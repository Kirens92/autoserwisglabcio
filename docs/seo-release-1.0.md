# Gl@bcio SEO & Marketing Center 1.0 — release gate

Status: release candidate on feature/seo-marketing-center. No merge or deployment authorized by this document.

## 1. Gate A — code and staging
- Record candidate commit and the currently deployed production commit/image. Require successful GitHub Actions for the exact candidate (source and built HTTP tests, unit tests, Playwright desktop/mobile, backup/restore and security tests). A running or cancelled job is not a pass.
- Coolify staging: testowy.zarembatech.pl, separate app, runtime credentials, volume and OAuth client. SEO_NOINDEX=1. No public indexing or IndexNow. Manual Gemini only when configured as an isolated Free Tier test; scheduler off.
- In staging container run:
  node scripts/seo-preflight.mjs staging
  node scripts/seo-release-check.mjs staging https://testowy.zarembatech.pl
- Release check uses only anonymous GETs, does not authenticate, write data or invoke AI/Google APIs. It checks 30 routes including canonical/robots, 404/301, sitemap and protected SEO endpoints; printed timings are sequential response observations, not load or Core Web Vitals measurements.
- Verify login, logout, existing CMS editing, service and realization views, upload images, contact links, MotoWarsztat flow without submitting real bookings, mobile navigation, knowledge draft/publish/unpublish, metadata rollback, GSC after redeploy, local observations, reviewed AI import, export PNG in all formats and scan actual review QR. Generate weekly and four-week report; inspect HTML export. Use only staging records. Do not retry Gemini repeatedly.
- Check browser console/network, real device, PageSpeed Insights/Lighthouse (use local Lighthouse for restricted staging); compare against existing production for regressions. No blanket performance score claimed.

## 2. Gate B — production inventory and restore rehearsal
Before any approved cutover, identify production app, exact old revision/image and DATA_DIR mount via Coolify Storage or docker inspect. Do not print full container environment or credentials. Verify the app's production CMS files and uploads exist. Preserve existing volumes; never replace with repository data or staging data.
- Quiesce writes/schedulers during a maintenance window, create a storage snapshot or stop the application before copying. The backup utility does not itself stop writers.
- Run Node 22 using a trusted host checkout of the candidate scripts, or isolated helper container with data mounted read-only and a separate writable backup volume. Paths below are placeholders on the host/helper, NOT assumed container paths; create the backup parent first.
  node scripts/seo-backup.mjs backup /ACTUAL/PROD/DATA /PRIVATE/BACKUPS/glabcio-2026-12-13
  node scripts/seo-backup.mjs verify /PRIVATE/BACKUPS/glabcio-2026-12-13
  node scripts/seo-backup.mjs restore /PRIVATE/BACKUPS/glabcio-2026-12-13 /PRIVATE/RESTORE/glabcio-test
- Restore destination must not exist; verify separately, never overwrite the live volume. Backup contains checksums, private reports and potentially encrypted OAuth credentials. Store encrypted/offsite and restrict access; keep runtime secrets and encryption key in separate protected secret backup. Do not expose manifest or data to web/CI.
- Backup verifies file content and detects many concurrent modifications but cannot guarantee atomic multi-file consistency while application writes are active. It is not a database snapshot. Restore on isolated test instance with staging integrations disabled, never use production OAuth secrets, never expose production customer data. Verify ownership/permissions before remounting. Stop and investigate any failed verification.

## 3. Gate C — production configuration (after explicit approval only)
First deploy with AI_SEO_RUN=0, AI_SEO_STAGING_TEST=0, AI_SEO_FREE_TIER_CONFIRMED=0, INDEXNOW_ENABLED=0, SEO_MONITOR_ENABLED=0, GSC_OAUTH_STAGING_TEST=0, SEO_NOINDEX=0. Preserve original production CMS, domain, proxy, admin and existing unrelated integration configuration. Never reuse test secrets or volume.
- Use production-only OAuth client and callback https://autoserwisglabcio.pl/api/admin/seo/google/callback, production encryption key and GSC_PROPERTY matching actual verified property (currently https://autoserwisglabcio.pl/ was confirmed on staging). Reconnect manually; testing OAuth tokens may expire after 7 days.
- Keep secrets out of Git and build-time VITE_ variables. Run node scripts/seo-preflight.mjs production on the actual candidate container. CMS_DATA must pass; if homepage robots was intentionally noindex, investigate rather than blindly rewriting it.
- Restrict admin access where practicable. Configure rate limiting on login at the trusted reverse proxy, TLS, backups and log retention. Never log OAuth callback query strings. App request limits and origin checks do not replace perimeter protections.
- Require explicit operator approval before merge/deploy. Disable auto deploy while reviewing or merging if production watches main. Record deployment and revision. No change of DNS or external APIs necessary for initial release.
- After deployment run node scripts/seo-release-check.mjs production https://autoserwisglabcio.pl and validate actual workflows. If errors occur, stop release and roll back. Activate GSC, then Gemini Free Tier, monitoring and IndexNow one at a time after reviewing results. Confirm billing disabled; code does not verify Google's billing tier. No automatic publication. IndexNow does not send URLs to Google.

## 4. Rollback
Trigger on persistent HTTP 5xx, lost CMS content, broken login/booking/contact, noindex on production, private data exposure or broken core workflow. Stop new writes and automations; use Coolify previous known-good deployment/image (confirm exact recorded revision). Do not restore an old backup over current data automatically; assess changes since backup and preserve current volume separately. If data recovery is necessary, verify backup and restore to a NEW directory, set correct ownership, mount only after checking in isolation. Re-run smoke tests and public/user workflows. Revoke OAuth grants or rotate secrets if exposed. Keep old data until verified. Production backup, restore rehearsal, deployment and real traffic validation require access and operator action; GitHub CI does not prove production is safe.

## 5. Final acceptance
All gates checked and documented with date, commit and operator. Confirm privacy, SEO metrics provenance, actual workshop services, publishing review and data ownership. No claim of guaranteed Google TOP 1. Record known limitations: reports manual, Marketing Studio projects ephemeral, Maps observations manual, local data not equal to GSC, staging data must never be treated as production.
