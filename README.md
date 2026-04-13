# Bearable 🐻

A cute, lightweight schedule comparison web app that helps two people combine calendar screenshots into one shared weekly view.

## Quick Start

```bash
# Install dependencies
npm install

# Set up the database
npx prisma db push

# Start the dev server
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000).

## How It Works

1. **Sign up** — Create an account with your email, name, and timezone
2. **Upload your schedule** — Take a Teams calendar screenshot and upload it, or enter your schedule manually
3. **Pair with someone** — Create a pair code and share it, or enter a code from your partner
4. **View the combined calendar** — See both schedules merged into one week view with timezone normalization

## Tech Stack

- **Framework**: Next.js 14 (App Router)
- **Database**: SQLite via Prisma (easily swappable to Postgres)
- **Auth**: NextAuth.js with credentials provider
- **Styling**: Tailwind CSS with custom bear theme
- **Parsing**: optional OpenAI vision (`gpt-4o-mini` by default), plus local pixel heuristics (sharp) and Tesseract OCR fallback
- **Validation**: Zod

## Project Structure

```
bearable/
├── prisma/              # Database schema and seed
├── public/uploads/      # Uploaded schedule images
├── src/
│   ├── app/             # Next.js pages and API routes
│   │   ├── (auth)/      # Login and signup pages
│   │   ├── api/         # REST API endpoints
│   │   ├── calendar/    # Combined calendar view
│   │   ├── dashboard/   # Main dashboard
│   │   ├── settings/    # User settings
│   │   └── upload/      # Schedule upload flow
│   ├── components/      # React components
│   │   ├── calendar/    # Weekly calendar and legend
│   │   ├── layout/      # Header, auth provider
│   │   ├── ui/          # Button, Card, Input, Select
│   │   └── upload/      # Upload drop zone
│   ├── lib/             # Core libraries
│   │   ├── parsing/     # AI vision, pixel parser, OCR, Teams text heuristics
│   │   ├── auth.ts      # NextAuth configuration
│   │   ├── db.ts        # Prisma client
│   │   └── utils.ts     # Helpers and timezone utilities
│   └── types/           # TypeScript type definitions
└── .env                 # Environment variables
```

## API Routes

| Method | Route | Description |
|--------|-------|-------------|
| POST | `/api/auth/signup` | Create a new account |
| GET/PUT | `/api/user` | Get or update user profile |
| POST | `/api/upload` | Upload a schedule screenshot |
| GET/POST | `/api/schedule` | Get active schedule or save manual blocks |
| GET/POST/DELETE | `/api/pairing` | Manage pair relationships |
| GET | `/api/calendar` | Get merged calendar data |

## Accessibility

The color system is designed for red-green colorblind users:
- **Blue** — Your schedule blocks (left border accent)
- **Gold/Amber** — Partner's schedule blocks (left border accent)
- **Violet + diagonal pattern** — Both busy (conflict)
- **Teal** — Both free (opportunity)

All states use color + pattern + border + labels, never color alone.

## Seeding Demo Data

After creating your first account via signup:

```bash
npx tsx prisma/seed.ts
```

This creates a second user (Alex, Pacific time) with a schedule, pairs them with the first user, and adds demo schedule blocks.

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `DATABASE_URL` | Prisma database URL | `file:./dev.db` |
| `NEXTAUTH_SECRET` | JWT signing secret | dev default |
| `NEXTAUTH_URL` | App base URL | `http://localhost:3000` |
| `UPLOAD_DIR` | Upload file directory | `./public/uploads` |
| `OPENAI_API_KEY` | Optional. Enables **vision-based** extraction; reads the time axis and blocks like a human — best accuracy for Teams screenshots | *(unset)* |
| `OPENAI_VISION_MODEL` | OpenAI chat model with vision | `gpt-4o-mini` |

### Why times were wrong without AI

Teams renders a **grid + colored rectangles**. Guessing times from pixel rows or OCR is fragile (zoom, theme, density, “compact” view). A **vision model** aligns each block to the printed time labels and column headers, which is the same approach a person uses — so it is usually the right fix when “times are off” or the week is incomplete.

**Privacy:** If `OPENAI_API_KEY` is set, each processed screenshot is sent to OpenAI’s API (as a resized JPEG). Do not enable this if that is unacceptable for your deployment; the app still works with local parsing only.

**Debugging:** Server logs use the prefixes `[Bearable][OpenAI]` and `[Bearable][schedule]`. The API key is never printed in full — only a short masked preview (e.g. `sk-proj…xYz0`) and length.

## Parsing Pipeline

Order of operations (`lib/parsing/pipeline.ts`):

1. **AI vision** (`ai-vision-extractor.ts`) — runs only when `OPENAI_API_KEY` is set. Returns JSON blocks: `dayOfWeek` (Mon=0…Sun=6), `startTime`, `endTime`. **No meeting titles** are requested or stored.
2. **Visual + OCR anchors** (`visual-parser.ts`, `ocr.ts`) — colored-pixel columns + optional time-label positions from Tesseract.
3. **Text heuristics** (`teams-parser.ts`) — last resort on OCR text.

Manual entry on the upload page is always available.

## Screenshot tips (local or AI)

These help both humans and models:

- Capture the **full grid**: time gutter on the left, all day columns, and the **top day headers** (Mon, Tue, …).
- Use **browser zoom 100%** in Teams before screenshotting; extreme zoom skews proportions for pixel heuristics.
- Prefer **PNG** from Snipping Tool / Win+Shift+S over heavily compressed JPEGs from chat apps.
- Avoid cropping the **first/last hour** of the visible range if you have meetings near the edges.
- **“Work week” vs “full week”**: pick the matching option on the upload screen so column → weekday mapping is correct.

## Switching to Postgres

1. Update `prisma/schema.prisma`: change `provider = "sqlite"` to `provider = "postgresql"`
2. Update `.env`: set `DATABASE_URL` to your Postgres connection string
3. Run `npx prisma db push`
