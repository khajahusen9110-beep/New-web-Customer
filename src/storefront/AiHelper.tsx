import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { MessageCircle, Send, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { chatHistory, cleanQuestion, showsHelper, starterQuestions, type ChatTurn } from './aiChat';

// A small chat box on the vendor's website: the AI answers from what the website shows (menu, prices, timings, delivery, offers).
// It cannot order, pay or see orders. The vendor turns it on in the app; each website gets a number of answers per day.

async function ask(storefrontId: string, question: string, turns: ChatTurn[]): Promise<string> {
  const { data, error } = await supabase.functions.invoke('website-ai', { body: { action: 'chat', storefront_id: storefrontId, question, history: chatHistory(turns) } });
  if (error) {
    let msg = 'Abhi jawab nahi mil paya. Thodi der baad poochhein.';
    try { const j = await (error as { context?: Response }).context?.json(); if (j?.error) msg = j.error; } catch { /* keep the default */ }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return String(data?.answer ?? '');
}

export default function AiHelper({ storefrontId, kind, name }: { storefrontId: string; kind?: string | null; name: string }) {
  const { pathname } = useLocation();
  const [on, setOn] = useState(false);
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [pending, setPending] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [text, setText] = useState('');
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    supabase.rpc('get_storefront_ai_chat', { p_storefront_id: storefrontId }).then(({ data }) => { if (live) setOn(data === true); }, () => undefined);
    return () => { live = false; };
  }, [storefrontId]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [turns, pending, open]);

  if (!on || !showsHelper(pathname)) return null;

  const send = async (raw: string) => {
    const q = cleanQuestion(raw);
    if (!q || pending) return;
    setText(''); setProblem(null); setPending(q);
    try {
      const a = await ask(storefrontId, q, turns);
      setTurns((t) => [...t, { q, a }]);
    } catch (e) {
      setProblem((e as Error).message);
      setText(q);
    } finally {
      setPending(null);
    }
  };

  if (!open)
    return (
      <button className="sf-ai-fab" onClick={() => setOpen(true)} aria-label="Sawal poochhein">
        <MessageCircle size={22} />
        <span>Sawal poochhein</span>
      </button>
    );
  return (
    <div className="sf-ai-box" role="dialog" aria-label={`${name} se sawal`}>
      <div className="sf-ai-head">
        <strong>{name} se poochhein</strong>
        <button onClick={() => setOpen(false)} aria-label="Band karein"><X size={18} /></button>
      </div>
      <div className="sf-ai-body">
        <p className="sf-ai-note">AI jawab deta hai, website ki jaankari se. Order aap khud karte hain.</p>
        {turns.length === 0 && !pending && (
          <div className="sf-ai-starters">
            {starterQuestions(kind).map((s) => <button key={s} onClick={() => send(s)}>{s}</button>)}
          </div>
        )}
        {turns.map((t, i) => (
          <div key={i}>
            <div className="sf-ai-q">{t.q}</div>
            <div className="sf-ai-a">{t.a}</div>
          </div>
        ))}
        {pending && (<><div className="sf-ai-q">{pending}</div><div className="sf-ai-a sf-ai-wait">Likh raha hai…</div></>)}
        {problem && <div className="sf-ai-problem">{problem}</div>}
        <div ref={end} />
      </div>
      <form className="sf-ai-input" onSubmit={(e) => { e.preventDefault(); void send(text); }}>
        <input value={text} maxLength={300} onChange={(e) => setText(e.target.value)} placeholder="Apna sawal likhein" aria-label="Apna sawal" />
        <button type="submit" disabled={!cleanQuestion(text) || !!pending} aria-label="Bhejein"><Send size={18} /></button>
      </form>
    </div>
  );
}
