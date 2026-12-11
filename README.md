# Nord Assignments

A clean, Nord-themed Windows desktop app for tracking class assignments.

## Features
- Track assignments with subject, due date, priority, status, and notes
- Filter by due today / upcoming / overdue / completed
- Search and sort (due date, priority, subject, recently added)
- Local autosave (stored on your device)
- Focus sprint timer (25/5) with per-day focus tracking
- Smooth, calm Nord UI with a custom icon

## Run locally
```bash
npm install
npm start
```

## Build (Windows)
```bash
npm run dist
```
Outputs an NSIS installer and a portable `.exe` in `dist/`.

## Tech
- Electron
- Plain HTML/CSS/JS (no framework)
