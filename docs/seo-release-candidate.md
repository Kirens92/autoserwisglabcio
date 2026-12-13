# Gl@bcio SEO & Marketing Center — RC 1.0

## Status
Candidate branch: feature/seo-marketing-center (PR #14). Do not merge or deploy production until the checks below are signed off. No actual production backup or staging deployment is performed by these instructions.

## CI / browser verification
Run npm ci --ignore-scripts, npm run build, npm test, node --test scripts/seo-smoke.test.mjs and SEO_TEST_BUILT=1 node --test scripts/seo-smoke.test.mjs. CI also installs pinned Playwright 1.56.1 as test-only tooling without modifying package.json or package-lock.json. Chromium tests use a temporary copy of data, disable Gemini, IndexNow, Search Console and Places, and block external browser requests (including /mw/). They exercise desktop/mobile layouts, no-JS homepage, authentication, SEO tabs and private article creation. Screenshots are retained for 7 days. This is a smoke suite, not a complete accessibility, penetration or visual-diff test. Real MotoWarsztat, Google, assistant and consent behavior must be checked separately. Do not send customer records to test services.

## Staging in Coolify
1. Create a separate application from the same repository and feature/seo-marketing-center branch, with a separate hostname, TLS and access restrictions (e.g. allowlisted VPN/IP or authenticated gateway). Do not change the live application, proxy, DNS or existing volume. Use a sanitized copy of data, never the live shared volume.
2. Build with the existing Dockerfile, internal port 3000. Use a separate persistent mount /app/data and DATA_DIR=/app/data. Initial container data may be hidden by a fresh mount: explicitly copy the sanitized initial data to that mount first.
3. Set SEO_NOINDEX=1, AI_SEO_RUN=0, AI_SEO_FREE_TIER_CONFIRMED=0, INDEXNOW_ENABLED=0, SEO_MONITOR_ENABLED=0. Do not copy production keys: AI_SEO_GEMINI_KEY, GSC_SERVICE_ACCOUNT_JSON_B64, INDEXNOW_KEY, GOOGLE_PLACES_API_KEY. Generate separate ADMIN_LOGIN, strong ADMIN_PASSWORD and SESSION_SECRET. Do not commit credentials or expose them in VITE_ variables.
4. In the runtime container, execute node scripts/seo-preflight.mjs staging (included in image). It prints only pass/fail and variable names, not values. Confirm the persistent volume and staging access control manually. Verify x-robots-tag and HTML robots noindex on the test domain.
5. Manually check public routes, mobile menu, phone picker, service modals, galleries, partner section, privacy and consent, old CMS and all new SEO tabs. Check initial HTML-to-React transition for layout shifts, real mobile/desktop screenshots and Lighthouse before/after. Verify persistence after container restart using test data. Exercise publish/unpublish on staging only; use dummy content. External integrations remain disabled.
6. Only after these checks, run approved end-to-end integrations in a dedicated safe environment with test credentials. Real Gemini requires a verified Free Tier project without billing; real IndexNow must never submit production URLs from a staging instance.

## Offline backup and restore
Stop all processes writing to DATA_DIR first, including agents. Use the same Node 22 runtime and run the utility from the checked-out candidate or runtime image. Mount a separate private backup directory writable by the maintenance user. Example paths below are illustrative and must be adapted to the actual volume:
```sh
node scripts/seo-backup.mjs backup /app/data /backups/glabcio-before-rc
node scripts/seo-backup.mjs verify /backups/glabcio-before-rc
node scripts/seo-backup.mjs restore /backups/glabcio-before-rc /backups/glabcio-restore-test
```
The destination must not exist and its parent must exist. The utility copies the entire data directory, including old CMS, SEO JSON and uploads, validates file sizes and SHA-256, rejects symlinks, and never restores over an existing directory. It does not preserve original ownership, empty directories, or permissions; restored files are private (0600) and directories 0700. Set ownership to the runtime user and test read/write permissions before using restored data. It is an offline directory copy, not an encrypted archive, database snapshot or online consistency guarantee. Keep a second private off-site copy; do not upload backups to GitHub. Separately record the original image/tag/commit, Coolify configuration and required secrets in a secure password manager. The script does not copy environment variables. Do not print or export production credentials to logs.

## Production gate and rollback
- Confirm all CI checks for the exact release SHA, review browser screenshots and manual staging results.
- Record live commit/image, mount source and current robots configuration. Stop writes and make verified backup. Test restoring to a new directory first.
- Only on explicit approval, merge reviewed PR and deploy with SEO_NOINDEX disabled, external automation flags still off, and existing persistent volume preserved. Run node scripts/seo-preflight.mjs production, smoke-test all routes and CMS, check logs and verify existing public URLs/redirects. Confirm the CMS homepage robots value is index, follow if intended.
- Configure Search Console, then Gemini Free Tier and IndexNow separately after checking each integration. Keep agent draft-only. Enable the weekly monitor separately. No production API calls have been made by the RC checks.
- Rollback: disable external automation, stop writes, redeploy the recorded previous image/commit with its previous environment. If data recovery is needed, restore the verified backup to a NEW directory/volume, verify owner/permissions, then switch the mount while the app is stopped. Preserve the failed data volume for investigation. Do not blindly overwrite live data or discard changes since the backup. Verify home, CMS, contact and existing integrations after restart.
- No release tag, merge, or production deployment is authorized by this document.

## Known limitations
Server-generated HTML is a simplified fallback, not hydration/complete SSR. Browser screenshots need human inspection; LCP/INP/CLS need real measurements. Search Console/Gemini/IndexNow require live credentials and separately approved testing. The session-cookie and SEO write-origin guards are not a full security audit of the legacy application. One runtime instance per data volume remains required.
