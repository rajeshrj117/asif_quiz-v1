import { config } from './config.js';

export const aiEnabled = () => Boolean(config.groqKey);

async function chatJson(messages, { maxTokens = 4000, retries = 2 } = {}) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(`${config.groqBase}/chat/completions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${config.groqKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: config.groqModel,
          messages,
          temperature: 0.2,
          max_tokens: maxTokens,
          response_format: { type: 'json_object' },
        }),
        signal: AbortSignal.timeout(30_000),
      });
      if (res.status === 429 || res.status >= 500) {
        const wait = Math.min(Number(res.headers.get('retry-after')) || 2 ** attempt, 8) * 1000;
        lastErr = new Error(`Groq ${res.status}`);
        if (attempt < retries) await new Promise((r) => setTimeout(r, wait));
        continue;
      }
      if (!res.ok) throw new Error(`Groq ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const data = await res.json();
      return JSON.parse(data.choices?.[0]?.message?.content ?? '{}');
    } catch (e) {
      lastErr = e;
      if (attempt < retries) await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
    }
  }
  throw lastErr ?? new Error('Groq request failed');
}

const SYSTEM = `You write multiple-choice exam questions for a French civic-integration and French-language learning exam (République française values, symbols, institutions, history, daily life).
For each French question stem you receive, produce:
- options_fr: exactly 4 short answer options in French. Exactly ONE is correct and factually accurate; the other three are plausible but clearly wrong. No duplicates. Never use "toutes les réponses" / "aucune des réponses". If the stem is plural ("Quels sont…"), make every option a single complete answer (e.g. a pair or set) where only one is right.
- answer: index (0-3) of the correct option.
- question_en: faithful English translation of the stem.
- options_en: English translations of the 4 options, same order.
- explanation_fr and explanation_en: one or two sentences saying why the answer is correct.
Return ONLY JSON: {"questions":[{"id":"<same id>","options_fr":[..],"answer":0,"question_en":"..","options_en":[..],"explanation_fr":"..","explanation_en":".."}]}`;

const isStr = (s) => typeof s === 'string' && s.trim().length > 0;

function validate(q) {
  const ok =
    q &&
    Array.isArray(q.options_fr) && q.options_fr.length === 4 && q.options_fr.every(isStr) &&
    Array.isArray(q.options_en) && q.options_en.length === 4 && q.options_en.every(isStr) &&
    Number.isInteger(q.answer) && q.answer >= 0 && q.answer <= 3 &&
    isStr(q.question_en) && isStr(q.explanation_fr) && isStr(q.explanation_en) &&
    new Set(q.options_fr.map((o) => o.trim().toLowerCase())).size === 4;
  return Boolean(ok);
}

/** LLMs favour A/B for the right answer, so shuffle options (FR + EN together) after generation. */
function shuffleWithAnswer(q) {
  const order = [0, 1, 2, 3];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return {
    ...q,
    options_fr: order.map((i) => q.options_fr[i].trim()),
    options_en: order.map((i) => q.options_en[i].trim()),
    answer: order.indexOf(q.answer),
  };
}

/** items: [{id, question_fr}] -> Map(id -> details | Error) */
export async function generateQuestionDetails(items) {
  const out = new Map();
  let data;
  try {
    data = await chatJson(
      [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: JSON.stringify({ questions: items.map(({ id, question_fr }) => ({ id, question_fr })) }) },
      ],
    );
  } catch (e) {
    for (const it of items) out.set(it.id, new Error(e.message));
    return out;
  }
  const byId = new Map((data.questions || []).map((q) => [String(q.id), q]));
  for (const it of items) {
    const q = byId.get(String(it.id));
    out.set(it.id, validate(q) ? shuffleWithAnswer(q) : new Error('AI returned an incomplete or invalid question'));
  }
  return out;
}

export async function coachFeedback({ category, percent, language, wrong }) {
  const lang = language === 'fr' ? 'French' : 'English';
  const data = await chatJson(
    [
      {
        role: 'system',
        content: `You are a supportive French exam coach. Reply in ${lang}. Return JSON {"feedback":"..."} with 90-140 words: acknowledge the score, name the 2-3 themes the student struggled with based on the missed questions, and give 3 concrete study actions. No markdown.`,
      },
      { role: 'user', content: JSON.stringify({ category, percent, missed: wrong }) },
    ],
    { maxTokens: 600 },
  );
  if (!isStr(data.feedback)) throw new Error('AI returned no feedback');
  return data.feedback.trim();
}
