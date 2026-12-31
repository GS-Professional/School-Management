/**
 * AI Homework Helper service.
 * Uses OpenAI Chat Completions when OPENAI_API_KEY is configured; otherwise
 * falls back to a deterministic, offline tutor so the feature always works.
 */

const SYSTEM_PROMPT = `You are "Scholar AI", a patient, encouraging school homework tutor.
Explain concepts step by step, guide the student to the answer rather than just giving it,
use clear age-appropriate language, and finish with a short "Try this" practice prompt.
Keep answers under 220 words and format with short paragraphs or numbered steps.`;

function detectSubject(question) {
  const q = question.toLowerCase();
  if (/\b(algebra|equation|fraction|percent|triangle|area|perimeter|derivative|geometry|math|calculate|solve)|\d+\s*[+\-*/]/.test(q)) return 'Mathematics';
  if (/\b(photosynthesis|cell|atom|gravity|force|energy|chemical|biology|physics|chemistry|planet|mitosis)/.test(q)) return 'Science';
  if (/\b(history|war|century|empire|revolution|ancient|independence|treaty)/.test(q)) return 'History';
  if (/\b(grammar|verb|noun|poem|essay|sentence|literature|metaphor)/.test(q)) return 'English';
  if (/\b(code|javascript|python|function|array|loop|algorithm|html|css)/.test(q)) return 'Computer Science';
  return 'General';
}

function solveArithmetic(question) {
  const match = question.match(/(-?\d+(?:\.\d+)?(?:\s*[+\-*/]\s*-?\d+(?:\.\d+)?)+)\s*[=?]?/);
  if (!match) return null;
  const expr = match[1].replace(/\s+/g, '');
  if (!/^[0-9+\-*/().]+$/.test(expr)) return null;
  try {
    // Safe arithmetic evaluation: characters are strictly limited to digits and operators.
    const value = Function(`"use strict"; return (${expr});`)();
    if (!Number.isFinite(value)) return null;
    const rounded = Math.round(value * 10000) / 10000;
    return `**Working it out step by step**\n\nWe evaluate \`${expr}\` using the order of operations (multiplication and division first, then addition and subtraction):\n\n\`${expr} = ${rounded}\`\n\n**Answer: ${rounded}**\n\n**Try this:** Can you check the result by working from the end back to the start? If you have a word problem around this calculation, share the full question and I'll help you set it up.`;
  } catch {
    return null;
  }
}

function solveLinearEquation(question) {
  // Matches simple forms like "solve 2x + 3 = 11" or "3x - 4 = 8"
  const m = question.match(/([+-]?\d*)\s*x\s*([+-]\s*\d+)?\s*=\s*([+-]?\d+(?:\.\d+)?)/i);
  if (!m) return null;
  const a = m[1] === '' || m[1] === '+' ? 1 : m[1] === '-' ? -1 : Number(m[1]);
  const b = m[2] ? Number(m[2].replace(/\s+/g, '')) : 0;
  const c = Number(m[3]);
  if (!a || !Number.isFinite(a)) return null;
  const x = (c - b) / a;
  return `**Solving the linear equation**\n\nWe want to isolate \`x\` in \`${a}x ${b >= 0 ? '+' : '-'} ${Math.abs(b)} = ${c}\`.\n\n1. Move the constant to the other side: \`${a}x = ${c} ${b >= 0 ? '-' : '+'} ${Math.abs(b)} = ${c - b}\`\n2. Divide both sides by \`${a}\`: \`x = ${c - b} / ${a}\`\n3. Simplify: **x = ${Math.round(x * 10000) / 10000}**\n\n**Check:** Substitute back into the original equation — both sides should match.\n\n**Try this:** What changes if the right-hand side were ${c + 2} instead?`;
}

function fallbackTutor(question, subject) {
  const arithmetic = solveArithmetic(question);
  if (arithmetic) return { answer: arithmetic, subject: 'Mathematics' };
  const equation = solveLinearEquation(question);
  if (equation) return { answer: equation, subject: 'Mathematics' };

  const topic = question.trim().replace(/\?+$/, '').slice(0, 110);
  const guides = {
    Mathematics: [
      'Identify what is given and what you need to find, then assign a variable to the unknown.',
      'Choose the formula or theorem that connects the knowns to the unknown, and substitute carefully.',
      'Solve step by step, keep units consistent, and check whether the answer is reasonable.',
    ],
    Science: [
      'Start with the core scientific principle behind the question (cause and effect, conservation, or structure and function).',
      'List the given observations or data and connect them to that principle.',
      'Explain the mechanism in your own words, then verify with an example from class.',
    ],
    History: [
      'Place the event in time and identify the key people, places, and causes.',
      'Separate immediate triggers from longer-term causes, and note the consequences.',
      'Support your explanation with a specific date, source, or example.',
    ],
    English: [
      'Read the prompt closely and identify the exact task (compare, explain, analyse, or summarise).',
      'Plan a clear topic sentence, supporting evidence, and a brief conclusion.',
      'Revise for tense agreement, punctuation, and precise vocabulary.',
    ],
    'Computer Science': [
      'Define the inputs, expected output, and any constraints first.',
      'Break the problem into small steps or functions before writing code.',
      'Trace your solution with a small example and check edge cases.',
    ],
    General: [
      'Restate the question in your own words so you know exactly what is being asked.',
      'Break it into smaller parts and recall the key concept from your lesson.',
      'Write a short first draft, then check it against the question before finishing.',
    ],
  };
  const steps = guides[subject] || guides.General;
  const answer = `**Let's work through: "${topic}"**\n\nI don't have a live AI key configured right now, so here is a structured study guide to help you reason it out:\n\n1. ${steps[0]}\n2. ${steps[1]}\n3. ${steps[2]}\n\n**Key idea:** Understanding *why* each step works is more useful than memorising the final line — try explaining it back in your own words.\n\n**Try this:** Share the exact numbers, passage, or multiple-choice options from your question and I can guide you through a concrete solution. Add \`OPENAI_API_KEY\` to the server environment to enable full live AI answers.`;
  return { answer, subject };
}

async function askOpenAI(question, subject) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
        temperature: 0.5,
        max_tokens: 500,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: `Subject: ${subject}\nQuestion: ${question}` },
        ],
      }),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(`OpenAI returned ${response.status}: ${detail.slice(0, 200)}`);
    }
    const data = await response.json();
    const answer = data.choices?.[0]?.message?.content?.trim();
    if (!answer) throw new Error('Empty response from OpenAI');
    return { answer, subject, source: 'openai' };
  } finally {
    clearTimeout(timeout);
  }
}

async function getHomeworkHelp(question) {
  const subject = detectSubject(question);
  if (process.env.OPENAI_API_KEY) {
    try {
      return await askOpenAI(question, subject);
    } catch (err) {
      console.warn('[ai] OpenAI unavailable, falling back to built-in tutor:', err.message);
    }
  }
  const result = fallbackTutor(question, subject);
  return { ...result, source: 'fallback' };
}

module.exports = { getHomeworkHelp, detectSubject, fallbackTutor };
