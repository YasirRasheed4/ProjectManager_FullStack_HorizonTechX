# TaskFlow: Project Management Tool

A Trello-style team task board.

Built for the Horizon TechX Full Stack Development Internship.

## Features
- User authentication
- Project creation and team members
- Boards with drag-and-drop task cards
- Task assignment, due dates and comments
- Real-time notifications over WebSockets

## Screenshots

**Dashboard**

![Dashboard](screenshots/dashboard.png)

**Project board**

![Project board](screenshots/board.png)

**Live notification**

![Live notification](screenshots/live-notification.png)

**Task details**

![Task details](screenshots/task.png)

## Tech stack
HTML, CSS, JavaScript · Node.js, Express · SQLite (Node's built-in `node:sqlite`) · WebSockets (`ws`)

## Run locally
Requires Node.js 22.13 or newer.

```bash
npm install
npm start
```
Open http://localhost:3000

## Test
```bash
npm test
```

## Structure
- `server.js`: REST API and database tables
- `auth.js`: registration, login, sessions (scrypt hashes, HttpOnly cookie)
- `public/`: frontend
- `test/`: API tests

