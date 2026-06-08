# Splitwise WhatsApp Bot

Log expenses to Splitwise by sending WhatsApp voice messages, receipt photos, or plain text.

## How it works

1. You message the bot on WhatsApp (linked via QR code).
2. **Voice** — audio is transcribed, then Claude extracts the expense details.
3. **Image** — Claude reads the receipt and extracts amount, merchant, etc.
4. **Text** — Claude parses natural language like `lunch 18.40 groceries`.
5. The bot creates the expense in your default Splitwise group.

## Prerequisites

- Node.js 20+
- [ffmpeg](https://ffmpeg.org/) installed (`brew install ffmpeg` on macOS)
- A [Splitwise app](https://secure.splitwise.com/apps) (personal/non-commercial use)
- An [Anthropic API key](https://console.anthropic.com/)
- An [OpenAI API key](https://platform.openai.com/) — used only for Whisper voice transcription (Anthropic does not offer audio STT)

## Setup

```bash
cd ~/Documents/splitwise-whatsapp-bot
cp .env.example .env
npm install
```

### 1. Splitwise

Register an app at https://secure.splitwise.com/apps.

**Easiest:** on your app's details page, generate a **personal API key** and set:

```env
SPLITWISE_API_KEY=your_key_here
SPLITWISE_DEFAULT_GROUP_ID=12345
```

Find your group ID by messaging `groups` to the bot after startup, or from the group URL in Splitwise.

**OAuth alternative:**

```bash
# Set SPLITWISE_CONSUMER_KEY, SPLITWISE_CONSUMER_SECRET, SPLITWISE_REDIRECT_URI in .env
npm run auth:splitwise
```

### 2. API keys

```env
ANTHROPIC_API_KEY=sk-ant-...
OPENAI_API_KEY=sk-...
```

### 3. Run

```bash
npm run dev
```

Scan the QR code with WhatsApp → **Linked Devices** → **Link a device**.

## Usage

| Input | Example |
|-------|---------|
| Voice | "Paid 32 euros for dinner at La Piazza, split equally" |
| Image | Photo of a receipt (optional caption) |
| Text | `uber 14.20 transport` |
| `groups` | List Splitwise groups and IDs |
| `help` | Show commands |

## Security notes

- By default, only messages **you send to yourself** are processed (`fromMe`).
- To allow specific numbers, set `ALLOWED_NUMBERS=15551234567,15559876543`.
- Keep `.env`, `.wwebjs_auth/`, and `data/` out of version control.

## Project structure

```
src/
  ai/           Claude parsing + Whisper transcription
  splitwise/    Splitwise API client
  whatsapp/     whatsapp-web.js bot
scripts/
  auth-splitwise.ts
```

## Troubleshooting

| Issue | Fix |
|-------|-----|
| QR code won't scan | Delete `.wwebjs_auth/` and restart |
| Voice fails | Ensure `ffmpeg` is installed and `OPENAI_API_KEY` is set |
| "No group_id" | Set `SPLITWISE_DEFAULT_GROUP_ID` or mention the group in your message |
| Splitwise 401 | Regenerate API key or re-run `npm run auth:splitwise` |
