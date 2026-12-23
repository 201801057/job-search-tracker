# Next Stop: job search tracker

**Live site: https://201801057.github.io/job-search-tracker/**

Track job applications from saved to offer, and see which resume version and which job site get replies.

- **Board:** drag jobs between Saved, Applied, Screening, Interview and Offer. Moving a job to Applied sets a follow-up for a week later.
- **Replies:** reply rate by resume version and by where you found the job.
- **Resume match:** paste a job description to see which of its skills are on your resume and which are missing.
- **Import and export:** JSON backup and CSV.

## Your data

Jobs are stored in your browser's local storage. There is no server, account or tracking, and nothing you enter is uploaded. Clearing the browser's site data deletes your jobs, so download a backup now and then. To move to another device, import that backup there.

## Run it locally

Open `index.html` in a browser. There is nothing to install or build.

Run the tests with Node 20 or later:

```bash
node --test
```

Pushing to `main` updates the live site.
