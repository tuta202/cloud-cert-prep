# Security policy

## Supported versions

CloudCert Prep is deployed continuously from `main`. Only the latest commit on `main` is supported; fixes are made there.

## Reporting a vulnerability

**Please do not open a public issue or pull request for a security problem.**

Report it privately with GitHub's *private vulnerability reporting*: open the repository's **Security** tab, choose **Report a vulnerability**, and describe

- what you found and where (page, route or database function),
- how to reproduce it, ideally with a minimal example (a SQL or API call is ideal),
- what an attacker could do with it.

Please do not include real secrets, other people's data or the contents of exam question banks in the report. If the **Report a vulnerability** button is not available,
open an issue that asks for a private way to get in touch, without any technical detail, and a maintainer will reply.

This is a personal project maintained in spare time. You can expect an acknowledgement within about a week and a fix or an explanation as soon as it can be done.
Please give a reasonable time to fix a problem before you disclose it publicly. Do not test against accounts or data that are not yours.

## What is in scope

- Reading the **correct answers or explanations** of questions you should not be able to see (for example during a timed exam, or for an exam you were not granted).
- Reading or changing another person's attempts, notes, bookmarks, goals or reports.
- Gaining access to an exam you were not granted, or granting yourself access.
- Becoming an admin, or using admin functions without being one.
- Taking over or enumerating accounts; leaking the Supabase service-role key.
- Running script from question or note content (cross-site scripting), or other injection.

## What is out of scope

- Findings in third-party services (Supabase, Vercel); report those to the provider.
- Denial of service by sending a very large volume of traffic.
- Issues that need a victim to have already lost control of their own account or device.
- Missing best-practice headers or similar without a demonstrated impact.
- Wrong answers or typos in question content: use the **Report** button in the app.

## How the project protects itself

The threat model, the layers of protection, the automated attack suite (`npm run check:security`, more than 200 checks run as an outsider with only the public key) and the
known remaining risks are described (in Vietnamese) in [docs/security.md](docs/security.md). In short: all access rules are enforced in the database with row level security
and checked functions, sign-up is disabled, the service-role key exists only in one server-only module, and answers are revealed only through functions that check the rules.
