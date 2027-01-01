import { config } from '../config.js';

const API = 'https://openrouter.ai/api/v1/chat/completions';
const TIMEOUT_MS = 40_000;
const PRIVATE_SUFFIX = ':tee';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface Completion {
  text: string;
  /** Сколько долларов списано. */
  cost: number;
}

interface Answer {
  choices?: { message?: { content?: string | null } }[];
  usage?: { cost?: number };
}

export const hasModel = Boolean(config.OPENROUTER_API_KEY);

/** Спрашивает модель. Если защищённый вариант занят, берёт обычный без хранения данных. */
export async function complete(
  messages: ChatMessage[],
  maxTokens: number,
): Promise<Completion> {
  const answer = await ask(config.AI_MODEL, messages, maxTokens);
  if (answer) return answer;
  if (config.AI_MODEL.endsWith(PRIVATE_SUFFIX)) {
    const plainModel = config.AI_MODEL.slice(0, -PRIVATE_SUFFIX.length);
    const second = await ask(plainModel, messages, maxTokens);
    if (second) return second;
  }
  throw new Error('Модель не ответила');
}

async function ask(
  model: string,
  messages: ChatMessage[],
  maxTokens: number,
): Promise<Completion | null> {
  const response = await fetch(API, {
    method: 'POST',
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: {
      authorization: `Bearer ${config.OPENROUTER_API_KEY}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model,
      messages,
      max_tokens: maxTokens,
      temperature: 0.7,
      // Долгие рассуждения втрое дороже, а разговору не помогают.
      reasoning: { effort: 'none' },
      // Только те, кто не хранит запросы и не учится на них.
      provider: { data_collection: 'deny', zdr: true },
    }),
  }).catch(() => null);
  if (!response?.ok) return null;

  const answer = (await response.json()) as Answer;
  const text = answer.choices?.[0]?.message?.content?.trim();
  return text ? { text, cost: answer.usage?.cost ?? 0 } : null;
}
