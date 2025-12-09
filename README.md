# Recycling demo (PostgreSQL + Node + Express)

Small web UI and API wired to the PostgreSQL schema you provided.

## Setup

1) Install dependencies  
`npm install`

2) Configure environment  
Copy `env.example` to `.env` (or set env vars another way) and adjust the
connection string if needed:
```
DATABASE_URL=postgres://postgres:password@localhost:5432/vtproje
PORT=3000
```

3) Load the database schema + seed  
Run your SQL script in your PostgreSQL instance (e.g. `psql -f schema.sql`).

4) Start the server  
`npm run dev`

Then open `http://localhost:3000` to use the UI.

## API routes

- `GET /api/users`
- `GET /api/items`
- `GET /api/reservations`
- `GET /api/items/unreserved` — mirrors the EXCEPT example
- `GET /api/collectors/heavy?min=20` — mirrors the HAVING example, min is configurable
- `GET /api/user/:id/summary` — uses `get_user_summary` function

## Notes

- Express serves the static UI from `public/index.html`.
- Database pool is defined in `db.js`; SSL can be toggled with `DB_SSL=true`.
- No migrations included; load your provided SQL directly.

