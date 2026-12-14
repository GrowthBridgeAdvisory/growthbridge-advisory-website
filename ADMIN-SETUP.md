# GBA Admin Dashboard – setup and deployment

The website now includes a private, read-only admin dashboard at `/admin.html`. It reads candidate and business-enquiry records from the existing Google Sheets tabs through the Apps Script Web App. The public website does not expose a spreadsheet URL or Drive folder listing.

## 1. Update the Apps Script backend

1. Open the existing Google Sheet and choose **Extensions → Apps Script**.
2. Replace the contents of `Code.gs` with the `backend/Code.gs` file included in this package.
3. Save the project.
4. In the Apps Script function selector, select `configureGbaAdminPassword` and click **Run**.
5. Authorise the script if prompted, then enter a strong, unique admin password of at least 14 characters in the prompt. The password is stored as a salted SHA-256 hash in Script Properties; the raw password is not stored.
6. Open **Deploy → Manage deployments**, edit the existing Web App deployment, select **New version**, and deploy. Keep **Execute as: Me** and **Who has access: Anyone** so the public website forms continue to work. Admin data actions require a valid password-authenticated session token.
7. Confirm the deployed Web App URL remains the same as the URL configured in `script.js` and `admin.js`.

If `configureGbaAdminPassword` is not available in the function selector, save and reload the Apps Script editor. The project must be the same Apps Script project used by the current website endpoint.

## 2. Publish the website files

Publish the contents of this package's website root to the existing GitHub Pages repository, keeping the existing `CNAME`, `.nojekyll`, and `assets` folder. New admin files are:

- `admin.html`
- `admin.css`
- `admin.js`

The success messages in `script.js` now say: **“Your data has been successfully updated in our records.”** and include the backend reference ID.

## 3. Open the dashboard

After GitHub Pages finishes deploying, open:

`https://growthbridgeadvisory.com/admin.html`

Sign in using the password configured in Apps Script. The dashboard provides:

- Candidate and business-enquiry counts.
- New-record counts based on the existing status columns.
- Candidate and enquiry tables with search.
- A record detail view.
- Private Drive resume links (the Google account opening the link must already have permission to the private Drive file).
- Manual refresh and sign-out.

The dashboard is read-only. It does not modify sheet records or statuses.

## Security notes

- Keep the Google Sheet and resume folder private. Do not publish either one.
- The Apps Script Web App remains publicly reachable for website intake. Admin read actions are protected by a password and a six-hour server-side session token.
- Use a unique, randomly generated password of 20+ characters; do not reuse an email or Google account password. Share it only with authorised administrators. The Apps Script endpoint does not expose client IP addresses for per-IP throttling, so a long random password is important for this lightweight MVP.
- The dashboard is marked `noindex`, but that is not an access-control mechanism; the server-side password check is the actual access gate.
- Resume files remain private in Drive. A dashboard link does not grant access to someone who lacks Drive permission.
- This is a lightweight MVP admin portal. For multiple administrators, role-based permissions, status editing, audit trails, or higher assurance, move admin access behind Google sign-in / an authenticated backend rather than a shared password.
