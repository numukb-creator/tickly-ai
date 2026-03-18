# Tickly AI

Browser extension that auto-detects Terms & Conditions checkboxes on sign-up pages, analyses the linked legal documents using AI, and delivers a plain-English risk briefing (Red/Amber/Green) before you click "I Agree."

## Architecture

- **Extension** (`extension/`): Plasmo Manifest V3 browser extension with content scripts, Shadow DOM panel UI, and React popup
- **Backend** (`backend/`): Vercel Edge Functions API with Claude AI analysis, Supabase caching, Firebase auth, and Stripe payments
- **Shared** (`shared/`): TypeScript type definitions shared between extension and backend

## Tech Stack

- **Extension Framework**: Plasmo (Manifest V3)
- **AI Engine**: Anthropic Claude API (claude-sonnet-4-6) with tool-use for structured JSON
- **Database/Cache**: Supabase (PostgreSQL)
- **Auth**: Firebase Auth (Google + Email/Password)
- **Payments**: Stripe Checkout (£4.99/month Pro tier)
- **Backend**: Vercel Edge Functions (TypeScript)

## Getting Started

### Prerequisites
- Node.js 18+
- pnpm 9+

### Setup

1. Clone the repository
2. Copy environment variables:
   ```bash
   cp .env.example .env
   ```
3. Fill in all values in `.env`
4. Install dependencies:
   ```bash
   pnpm install
   ```
5. Start development:
   ```bash
   # Terminal 1 — Extension
   pnpm dev:extension

   # Terminal 2 — Backend
   pnpm dev:backend
   ```

### Loading the Extension
1. Open Chrome and navigate to `chrome://extensions`
2. Enable "Developer mode"
3. Click "Load unpacked" and select `extension/build/chrome-mv3-dev`

## Project Structure

```
tickly-ai/
├── extension/          ← Plasmo browser extension
│   └── src/
│       ├── content.ts      ← DOM watcher + T&C detection
│       ├── detector.ts     ← Checkbox classifier
│       ├── extractor.ts    ← T&C URL extractor
│       ├── background.ts   ← Service worker message hub
│       ├── panel/          ← Shadow DOM injected UI
│       ├── popup/          ← React toolbar popup
│       ├── auth/           ← Firebase auth helpers
│       └── utils/          ← Text processing utilities
├── backend/            ← Vercel Edge Functions
│   ├── api/            ← API endpoints
│   ├── lib/            ← Service clients
│   └── prompts/        ← AI system prompts
├── shared/             ← Shared TypeScript types
└── package.json        ← Root workspace config
```

## Freemium Model

- **Free**: 5 analyses per calendar month
- **Pro**: £4.99/month, unlimited analyses

## License

Proprietary — All rights reserved.
