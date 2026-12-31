# Implementation plan

Reuse the Angular canvas and store for both sandbox and levels. Give components and sticky notes an optional groupId in the existing graph requests and responses. Treat grouped items as one block during layout. Keep the worker ID for compatibility. Route explicit saves through the same serialized save queue and concurrency check as autosave.

Extend GET /api/v1/progress with an optional IANA timeZone (default UTC). Return activity as an array of {date, designs, checks} for active dates in the last 53 weeks. Dates use YYYY-MM-DD. Count distinct designs edited and all check attempts in the authenticated workspace. Preserve existing attempts and track new edits without resetting existing data.

## Constitution check

- I. Learners can manipulate groups and inspect individual days.
- II. Keep the current exercise launch path, focus editors on opening and report save status immediately.
- III. Angular, Express, SQLite and existing dependencies suffice.
- IV. Share canvas behavior across the two lazy routes and extend the versioned progress API.
- V. Bound the calendar to 53 weeks, keep layout off the pointer-move path and test narrow viewports.
