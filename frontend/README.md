# Hireline portals

Run Django and PostgreSQL using the [backend setup](../backend/README.md). Start Vite with Node 22 and npm.

```sh
npm ci
npm run dev
```

Use `/login` for recruiter and viewer accounts, `/candidate/login` for candidates, and `/candidate/register` to create a candidate account. Django staff sign in at `/admin/`. The server supplies the signed-in account and role. The [development account table](../backend/README.md#demo-identities) lists database-backed accounts. Use the password supplied when the account was created. Credentials from the former browser demo cannot authenticate a database account.

## Data and files

Vite proxies `/api`, `/admin` and `/static/admin/` to `http://127.0.0.1:8043`. Set `HIRELINE_API_TARGET` in the shell to use another local backend address. For a deployed build, route `/api` and `/admin/` to Django on the same origin and serve its collected admin assets at `/static/admin/`. The browser sends the Django session cookie and a CSRF token for writes.

Dashboards and filters use records returned by Django. Successful writes refresh affected views. Open portals also refresh on focus and periodically. Settings stores the theme on the device.

Resume and policy uploads send the selected file to private backend storage. The assistant reads current application records, open jobs, and available text policies. Django stores conversations per account and requires confirmation and a current application version for proposed stage changes.

## Verification

Run `npm test`, `npm run lint` and `npm run build`. For `npm run test:e2e`, export local development PostgreSQL and Django environment variables. The account needs permission to create test databases. Playwright starts Django with a disposable PostgreSQL database on port 8045 and a separate Vite server on port 5174. Test uploads use a temporary directory. To use an installed browser, set `CHROME_PATH` to its executable.
