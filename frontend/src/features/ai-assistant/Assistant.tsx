import { useEffect, useRef, useState } from "react";
import {
  Sparkles,
  Plus,
  Send,
  MessageSquare,
  FileText,
  ArrowRight,
  ShieldCheck,
} from "lucide-react";
import { useWrite } from "@/services/api";
import { useSession } from "@/stores/session";
import { Heading } from "@/components/common/Parts";
import { State } from "@/components/feedback/State";
import type { Reply, Action } from "@/types";
type Message = Reply & { id: string; who: "You" | "Assistant" };
type Chat = { id: string; messages: Message[] };
const fresh = (): Chat => ({ id: crypto.randomUUID(), messages: [] });
const key = "hireline.chats";
const questions = [
  "Which candidates can join within 15 days?",
  "How many candidates are in the interview stage?",
  "Show candidates with React experience.",
  "Which jobs are currently open?",
  "What is our interview policy?",
  "Move a candidate to the interview stage.",
];
export function Assistant() {
  const [chats, setChats] = useState<Chat[]>(
    () => JSON.parse(localStorage.getItem(key) || "null") || [fresh()],
  );
  const [id, setId] = useState(chats[0].id),
    [prompt, setPrompt] = useState("");
  const chat = chats.find((c) => c.id === id)!;
  const ask = useWrite<Reply>(),
    action = useWrite<Action>(),
    can = useSession((s) => s.role === "Recruiter");
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(chats));
    end.current?.scrollIntoView({ block: "nearest" });
  }, [chats]);
  function update(fn: (m: Message[]) => Message[]) {
    setChats((prev) =>
      prev.map((c) => (c.id === id ? { ...c, messages: fn(c.messages) } : c)),
    );
  }
  async function send(text: string) {
    if (!text.trim() || ask.isPending) return;
    setPrompt("");
    update((m) => [...m, { who: "You", id: crypto.randomUUID(), text }]);
    try {
      const [reply] = await Promise.all([
        ask.mutateAsync({ path: "assistant/chat", body: { prompt: text } }),
        new Promise((r) => setTimeout(r, 300)),
      ]);
      update((m) => [
        ...m,
        { ...reply, who: "Assistant", id: crypto.randomUUID() },
      ]);
    } catch {
      setPrompt(text);
    }
  }
  function approve(a: Action, op: string) {
    action.mutate(
      { path: "assistant/actions/" + a.id + "/" + op },
      {
        onSuccess: (next) =>
          update((ms) =>
            ms.map((m) =>
              m.action?.id === next.id ? { ...m, action: next } : m,
            ),
          ),
      },
    );
  }
  return (
    <>
      <Heading
        title="AI Assistant"
        description="Ask about hiring data and policies, or propose a candidate stage change."
      />
      <div className="chat-layout panel">
        <aside className="chat-history">
          <button
            className="btn"
            disabled={ask.isPending || action.isPending}
            onClick={() => {
              const c = fresh();
              setChats([c, ...chats]);
              setId(c.id);
              ask.reset();
              action.reset();
            }}
          >
            <Plus size={15} />
            New conversation
          </button>
          <h3>Conversations</h3>
          {chats.map((c) => (
            <button
              disabled={ask.isPending || action.isPending}
              key={c.id}
              className={id === c.id ? "selected" : ""}
              onClick={() => {
                setId(c.id);
                ask.reset();
                action.reset();
              }}
            >
              <MessageSquare size={14} />
              <span>{c.messages[0]?.text || "New conversation"}</span>
            </button>
          ))}
        </aside>
        <section className="chat-main">
          <div className="chat-scroll">
            {!chat.messages.length && (
              <div className="chat-intro">
                <span className="assistant-icon">
                  <Sparkles size={26} />
                </span>
                <h2>How can I help with hiring?</h2>
                <p>Explore your workspace with the simulated assistant.</p>
                <div className="suggestions">
                  {questions.map((q) => (
                    <button key={q} onClick={() => send(q)}>
                      {q}
                      <ArrowRight size={14} />
                    </button>
                  ))}
                </div>
              </div>
            )}
            {chat.messages.map((m) => (
              <article
                className={"message " + (m.who === "You" ? "user" : "")}
                key={m.id}
              >
                <strong>
                  {m.who === "Assistant" ? (
                    <>
                      <Sparkles size={14} />
                      Hireline Assistant
                    </>
                  ) : (
                    m.who
                  )}
                </strong>
                <p>{m.text}</p>
                {m.sources?.length ? (
                  <details>
                    <summary>
                      {m.sources.length} source
                      {m.sources.length === 1 ? "" : "s"}
                    </summary>
                    {m.sources.map((s) => (
                      <div className="source" key={s}>
                        <FileText size={14} />
                        {s}
                      </div>
                    ))}
                  </details>
                ) : null}
                {m.action && (
                  <div className="proposal">
                    <h3>
                      <ShieldCheck size={16} />
                      Stage change approval
                    </h3>
                    <strong>
                      {m.action.name} · {m.action.candidateId}
                    </strong>
                    <p>
                      {m.action.from} → {m.action.to}
                    </p>
                    {m.action.status === "pending" ? (
                      <>
                        <button
                          className="btn primary"
                          disabled={!can || action.isPending}
                          onClick={() => approve(m.action!, "confirm")}
                        >
                          Confirm change
                        </button>{" "}
                        <button
                          className="btn"
                          disabled={action.isPending}
                          onClick={() => approve(m.action!, "cancel")}
                        >
                          Cancel
                        </button>
                        {!can && (
                          <small>
                            Recruiter permission required to confirm.
                          </small>
                        )}
                      </>
                    ) : (
                      <b>
                        {m.action.status === "confirmed"
                          ? "Stage change applied"
                          : "Proposal cancelled"}
                      </b>
                    )}
                  </div>
                )}
              </article>
            ))}
            {ask.isPending && <p role="status">Checking workspace data…</p>}
            <State error={ask.error || action.error} />
            <div ref={end} />
          </div>
          <form
            className="composer"
            onSubmit={(e) => {
              e.preventDefault();
              void send(prompt);
            }}
          >
            <input
              aria-label="Message"
              placeholder="Ask about your recruitment workspace..."
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
            />
            <button
              className="btn primary"
              aria-label="Send message"
              disabled={!prompt.trim() || ask.isPending}
            >
              <Send size={16} />
            </button>
          </form>
          <small className="sim-note">
            Simulated assistant · Responses use local demo data.
          </small>
        </section>
      </div>
    </>
  );
}
