// The AI helper on a vendor's website: pure parts (no React, no network), so they can be tested.

export type ChatTurn = { q: string; a: string };

/** What goes to the server with a question: the last 4 answered turns, each cut to size. */
export function chatHistory(turns: ChatTurn[]): ChatTurn[] {
  return turns.filter((t) => t.q.trim() && t.a.trim()).slice(-4).map((t) => ({ q: t.q.trim().slice(0, 300), a: t.a.trim().slice(0, 500) }));
}

/** A question the server takes: 2 to 300 characters, spaces collapsed. Null when too short. */
export function cleanQuestion(raw: string): string | null {
  const q = raw.replace(/\s+/g, ' ').trim();
  return q.length >= 2 ? q.slice(0, 300) : null;
}

/** Pages where the helper button shows: not at checkout, on the poster or on a bill. */
export function showsHelper(pathname: string): boolean {
  return !['/checkout', '/poster', '/bill/'].some((p) => pathname.startsWith(p));
}

/** Questions to start with, for a restaurant or a shop. */
export function starterQuestions(kind: string | null | undefined): string[] {
  return kind === 'shop'
    ? ['Until when do you deliver?', 'Are there any offers?', 'Is there cash on delivery?']
    : ['What is special today?', 'What veg items do you have?', 'How much is the delivery fee?'];
}
