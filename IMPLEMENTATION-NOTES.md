# Growth Bridge Advisory website update

- Added candidate registration and navigation entry.
- Added resume upload (PDF/DOC/DOCX, max 5 MB), talent consent and optional marketing consent.
- Updated business enquiry form fields to match the Apps Script `businessEnquiry` schema.
- Updated success messages to confirm that the data has been updated in GBA records and display the backend reference ID.
- Added a private, read-only admin dashboard at `/admin.html` for candidate and business enquiry records.
- Added password-authenticated admin login and server-side six-hour session validation to the Apps Script backend.
- Added dashboard search, summary counts, record details, refresh, sign-out, and private Drive resume links.
- Included the updated Apps Script source at `backend/Code.gs` and detailed setup steps in `ADMIN-SETUP.md`.

## Important deployment steps

The admin dashboard requires both the website files and the Apps Script backend to be updated. Follow `ADMIN-SETUP.md` in order: replace Apps Script code, run `configureGbaAdminPassword`, deploy a new Web App version, then publish the website files to GitHub Pages.

The frontend uses CORS fetch and expects JSON responses from Apps Script. Keep the existing endpoint URL consistent in `script.js` and `admin.js`.

The admin dashboard is read-only and displays up to the latest 500 records in each category. The Google Sheet and Drive folder must remain private. Resume links work only for Google accounts that already have Drive access.
