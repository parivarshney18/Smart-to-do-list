# Daymark

A responsive, local-first to-do list. Open `index.html` in a modern browser; no build step or account is required.

## Features

- Add, edit, complete, and delete tasks with notes, categories, priorities, and due dates.
- Create custom categories and browse tasks by category, Today, Upcoming, or Completed.
- Filter by status, category, and priority; search task titles, notes, and categories; sort by due date.
- Dashboard counts pending, completed, and overdue tasks.
- Saves tasks, categories, and the selected theme in browser `localStorage`.
- Responsive layout, dark theme, and keyboard shortcuts: `N` for a new task, `/` to search, and `Ctrl/Cmd+K` to search.

Data stays in the current browser profile on this device. Clearing browser site data clears the saved list.

## Tests

Run `npm test` (or `node --test tests/app.test.js`) with Node.js. The tests exercise task creation, completion, editing, deletion, persistence, categories, search filtering, and overdue counts.

