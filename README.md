# Sounds API

A full-stack **ambient sounds** API built with Next.js, TypeScript, Tailwind CSS, and **MongoDB** (via Mongoose).

## Features

- **MongoDB** — All categories, sounds, and settings stored in MongoDB (no local SQLite/JSON records)
- **Sound Categories** — Organized by category with folder-based ZIP import
- **Ordered Sounds** — Each sound has an `order` field; API returns sounds sorted by order
- **ZIP Upload** — Bulk import from ZIP; folder names become categories automatically
- **Admin Dashboard** — JWT/cookie-protected panel with drag-and-drop reordering
- **Audio CRUD** — Add, edit, delete, preview sounds (MP3, WAV, OGG, M4A)
- **API Key Protection** — All `/api/v1/*` endpoints require `x-api-key` header

## Getting Started

**Prerequisites:** MongoDB running locally or a MongoDB Atlas connection string.

```bash
npm install
cp .env.example .env
# Edit .env — set MONGODB_URI to your MongoDB connection string
npm run dev
```

### MongoDB Atlas on Windows

If you see `querySrv ECONNREFUSED` with a `mongodb+srv://` URI, Windows or Node.js may be unable to resolve Atlas SRV records via system DNS (even when `nslookup -type=SRV` works). This app auto-retries with public DNS and converts to a standard `mongodb://` URI.

You can also set **`MONGODB_URI_DIRECT`** to a standard connection string from Atlas (**Connect → Drivers → Connection string only**) to bypass SRV entirely:

```env
MONGODB_URI="mongodb+srv://USER:PASS@cluster.mongodb.net/sounds-api"
MONGODB_URI_DIRECT="mongodb://USER:PASS@host1:27017,host2:27017,host3:27017/sounds-api?replicaSet=...&ssl=true&authSource=admin"
```

The database starts **empty**. Upload sounds via **Admin → ZIP Upload**.

Default admin credentials (configure in `.env`):
- Email: `admin@example.com`
- Password: `admin123`

## Environment

```env
MONGODB_URI="mongodb://127.0.0.1:27017/sounds-api?directConnection=true"
# MONGODB_URI_DIRECT="mongodb://..."  # optional Atlas fallback (see above)
JWT_SECRET="..."
ADMIN_EMAIL="admin@example.com"
ADMIN_PASSWORD="admin123"
API_SECRET_KEY="snd_live_..."
NEXT_PUBLIC_APP_URL="http://localhost:3000"
NEXT_PUBLIC_API_BASE_URL="http://localhost:3000"
```

See **[docs/MEDIA_URLS.md](docs/MEDIA_URLS.md)** for how sound/media URLs are stored, returned, and resolved in client apps.

## ZIP Upload

1. Admin → **ZIP Upload**
2. Drop a `.zip` file (max 300MB)
3. Folder names inside the ZIP become categories
4. Root-level audio files use the selected default category
5. Supported audio: `.mp3`, `.wav`, `.ogg`, `.m4a`

## API Authentication

```
x-api-key: YOUR_API_KEY
```

## Public Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/v1/categories` | List categories with sounds |
| GET | `/api/v1/categories/:id` | Get category with ordered sounds |
| GET | `/api/v1/sounds` | List active sounds |
| GET | `/api/v1/sounds/:id` | Get single active sound |

## Tech Stack

- Next.js 15 (App Router)
- TypeScript + Tailwind CSS v4
- Prisma + MongoDB
- @dnd-kit for drag-and-drop ordering
