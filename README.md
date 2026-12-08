# Circle: Social Media Platform

A mini social network.

Built for the Horizon TechX Full Stack Development Internship.

## Features
- User profiles with editable name and bio
- Posts and comments
- Likes and follow system
- Explore and Following feeds

## Tech stack
HTML, CSS, JavaScript · Node.js, Express · SQLite (Node's built-in `node:sqlite`)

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

