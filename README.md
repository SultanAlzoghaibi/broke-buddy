# Broke Buddy

Chrome extension that detects checkout pages, compares the price against a **$100 balance stub**, redirects you to YouTube if you can't afford it, and roasts you via OpenAI if you can.

## Setup

### 1. API key in `.env`

```bash
cd broke-buddy/server
cp .env.example .env
```

Edit `server/.env`:

```env
OPENAI_API_KEY=sk-your-key-here
PORT=3847
```

### 2. Start the server

```bash
cd broke-buddy/server
npm install
npm start
```

You should see: `Broke Buddy server running at http://localhost:3847`

### 3. Load the extension

1. Chrome → **Extensions** → enable **Developer mode**
2. **Load unpacked** → select the `broke-buddy/` folder
3. Enable **Allow access to file URLs** (for local testing)
4. Click the Broke Buddy icon — popup should show **Server: running, API key set**

## UI

Full-screen overlay with:
- **Three.js animated face** — talks while AI text types, turns red/angry when broke, green when approved
- **"Are you sure?"** headline with live stats (balance → price → left after)
- **Purchase FROZEN** until you convince Broke Buddy in chat
- **Negotiation chat** — plead your case; AI approves or denies
- **Demo mode:** auto-unlocks after **3 messages**
- **Complete purchase** button only appears after approval

1. Detects checkout URLs (Amazon, Stripe, generic `/checkout`, etc.)
2. Extracts price from the page
3. Compares to `$100` stub balance
4. **Over $100** → "You're broke" bubble → redirect to YouTube
5. **Under $100** → extension calls `http://localhost:3847/roast` → OpenAI roast bubble

## Test it

Open `test-checkout.html` in Chrome:
- **$149.99** (default) → redirect
- Change to **$49.99** → roast (requires server running)

## Files

- `server/.env` — your OpenAI API key (gitignored)
- `server/index.js` — local API proxy
- `src/content.js` — `purchaseDetected()`, bubbles, pay-button guard
- `src/background.js` — `$100` stub + calls local server
- `src/sites/` — Amazon, Stripe, generic detectors

## Phase 2

Replace `BALANCE_STUB` in `src/background.js` with real PayPal balance API.
