import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3847;

const ROAST_SYSTEM_PROMPT = `You are Broke Buddy, a brutally funny financial guard. Roast the user's spending in 1-2 short sentences.
Be witty, not mean. Always mention the exact dollar amounts provided.
If they'll have less than $20 after the purchase, escalate the roast intensity.
Never encourage reckless spending or debt.`;

const NEGOTIATE_SYSTEM_PROMPT = `You are Broke Buddy, a skeptical financial gatekeeper. The user's purchase is FROZEN until you approve.

Rules:
- Push back hard on weak excuses. Ask tough follow-ups.
- Mention their balance and what's left after purchase.
- Be funny but firm. 2-3 sentences max for your reply text.
- Messages 1-2: almost always deny. Only approve if the reason is truly essential (medical, job-critical, etc.).
- Message 3: you may soften but still default to deny unless they made an excellent case.

CRITICAL: Every response MUST end with EXACTLY one JSON line (nothing after it):
{"approved": false}
or
{"approved": true}

Set approved true ONLY if you are genuinely convinced. Otherwise false.
The user sees your verdict as TRUE (unlocked) or FALSE (still frozen).`;

const DEMO_AUTO_APPROVE_AFTER = 3;

function parseVerdict(raw) {
  let approved = false;
  let text = raw || '';
  const jsonMatch = text.match(/\{"approved"\s*:\s*(true|false)\s*\}/i);
  if (jsonMatch) {
    approved = jsonMatch[1].toLowerCase() === 'true';
    text = text.replace(jsonMatch[0], '').trim();
  }
  return { approved, text };
}

function finalYesMessage(itemName, price, demo = false) {
  const item = itemName ? `"${itemName}"` : 'this purchase';
  if (demo) {
    return `Alright alright… 3 tries is enough. You've worn me down — ${item} for $${price.toFixed(2)} is UNLOCKED. Go ahead. 😊`;
  }
  return `Fine. You actually convinced me. ${item} for $${price.toFixed(2)} — purchase APPROVED. Don't make me regret this. 😊`;
}

app.use(cors());
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    hasApiKey: Boolean(process.env.OPENAI_API_KEY),
  });
});

app.post('/roast', async (req, res) => {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'OPENAI_API_KEY not set in server/.env' });
  }

  const { balance, price, itemName, url, overBudget } = req.body;
  if (typeof balance !== 'number' || typeof price !== 'number') {
    return res.status(400).json({ error: 'balance and price are required numbers' });
  }

  const remaining = balance - price;
  const budgetNote = overBudget
    ? `They CANNOT afford this — they're $${(price - balance).toFixed(2)} short. Roast them hard.`
    : '';
  const userMessage = `I'm on ${url || 'a checkout page'}. I have $${balance.toFixed(2)} left. I'm about to buy "${itemName || 'something'}" for $${price.toFixed(2)}. I'll have $${remaining.toFixed(2)} after. ${budgetNote} Roast me.`;

  try {
    const openaiRes = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        max_tokens: 120,
        messages: [
          { role: 'system', content: ROAST_SYSTEM_PROMPT },
          { role: 'user', content: userMessage },
        ],
      }),
    });

    if (!openaiRes.ok) {
      const errBody = await openaiRes.text();
      return res.status(openaiRes.status).json({ error: errBody });
    }

    const data = await openaiRes.json();
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) {
      return res.status(502).json({ error: 'Empty response from OpenAI' });
    }

    res.json({ text });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/negotiate', async (req, res) => {
  const apiKey = process.env.OPENAI_API_KEY;
  const { userText, messages = [], context = {} } = req.body;
  const { balance, price, itemName } = context;
  const overBudget = price > balance;

  if (!userText || typeof balance !== 'number' || typeof price !== 'number') {
    return res.status(400).json({ error: 'userText, balance, and price required' });
  }

  const userCount = messages.filter((m) => m.role === 'user').length + 1;

  if (!apiKey) {
    if (userCount >= DEMO_AUTO_APPROVE_AFTER) {
      return res.json({
        approved: true,
        verdict: true,
        text: finalYesMessage(itemName, price, true),
        demoApproved: true,
      });
    }
    return res.status(500).json({ error: 'OPENAI_API_KEY not set in server/.env' });
  }

  const remaining = balance - price;
  const budgetLine = overBudget
    ? `OVER BUDGET by $${(price - balance).toFixed(2)} — they literally cannot afford this but still want it.`
    : `$${remaining.toFixed(2)} left after purchase.`;
  const contextLine = `User has $${balance.toFixed(2)}, buying "${itemName || 'something'}" for $${price.toFixed(2)}. ${budgetLine} Plea #${userCount} of ${DEMO_AUTO_APPROVE_AFTER} before auto-unlock.`;

  const chatMessages = [
    { role: 'system', content: NEGOTIATE_SYSTEM_PROMPT },
    { role: 'system', content: contextLine },
    ...messages.map((m) => ({ role: m.role, content: m.content })),
    { role: 'user', content: userText },
  ];

  try {
    const openaiRes = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        max_tokens: 220,
        messages: chatMessages,
      }),
    });

    if (!openaiRes.ok) {
      const errBody = await openaiRes.text();
      return res.status(openaiRes.status).json({ error: errBody });
    }

    const data = await openaiRes.json();
    const raw = data.choices?.[0]?.message?.content?.trim() || '';
    let { approved, text } = parseVerdict(raw);

    // AI said TRUE early — approve immediately
    if (approved) {
      const yesText = text
        ? `${text} 😊`
        : finalYesMessage(itemName, price, false);
      return res.json({ approved: true, verdict: true, text: yesText });
    }

    // 3rd plea: auto-unlock demo even if AI said false
    if (userCount >= DEMO_AUTO_APPROVE_AFTER) {
      return res.json({
        approved: true,
        verdict: true,
        text: finalYesMessage(itemName, price, true),
        demoApproved: true,
      });
    }

    if (!text) {
      text = 'Not convinced. Give me a REAL reason — why do you NEED this?';
    }

    res.json({ approved: false, verdict: false, text });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`Broke Buddy server running at http://localhost:${PORT}`);
  if (!process.env.OPENAI_API_KEY) {
    console.warn('Warning: OPENAI_API_KEY is missing. Copy server/.env.example to server/.env');
  }
});
