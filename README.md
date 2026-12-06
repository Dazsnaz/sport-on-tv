# Sport on TV

Search sporting events by sport, competition, team or channel and see which TV and streaming
channels show them, in the UK first and worldwide.

- `server.js`: dependency-free Node server. Serves `public/` and `GET /api/day?d=YYYY-MM-DD`,
  built from TheSportsDB `eventstv.php` (TV rows) joined with `eventsday.php` (competition, teams).
  Each day is cached for an hour.
- `public/index.html`: the site. Times shown in UK time.

## Run

    TSDB_KEY=your_premium_key npm start   # http://localhost:3000

Without `TSDB_KEY` it runs in demo mode on the bundled sample day (22 June 2024).

    npm test
