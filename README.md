# Fantastic-9.5

MERN stack project (MongoDB, Express, React, Node).

## Project structure

```
Fantastic-9.5/
├── client/          # React + Vite frontend
│   └── src/
├── server/          # Express + MongoDB backend
│   └── src/
│       ├── config/  # DB connection
│       ├── app.js
│       └── server.js
└── README.md
```

## Setup

### 1. Backend

```bash
cd server
npm install
```

Create a `.env` file in `server/` (same level as `package.json`):

```
PORT=4000
MONGO_URI=your_mongodb_connection_string
CLIENT_URL=http://localhost:5173
```

Ask a teammate for the real `MONGO_URI` value — it's not committed to the repo.

Start the server:

```bash
npm run dev
```

### 2. Frontend

```bash
cd client
npm install
npm run dev
```

The app will run at `http://localhost:5173`, and the API at `http://localhost:4000`.
