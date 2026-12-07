import { baseUrl } from "@/config/api";
import { InlineSkeleton } from "@/components/feedback/Skeleton";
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
import { useQuery } from "@tanstack/react-query";
import { api, useWrite } from "@/services/api";
import { useSession } from "@/stores/session";
import { Heading } from "@/components/common/Parts";
import { State } from "@/components/feedback/State";
import type { Reply, Action } from "@/types";
type Message = Reply & { mode?: string; id: string; who: "You" | "Assistant" };
type Chat = { id: string; messages: Message[] };

const questions = [
  "Which candidates can join within 15 days?",
  "How many applications are in the interview stage?",
  "Show candidates who know React and can join within ten days.",
  "Which jobs are currently open?",
  "What is our interview policy?",
  "How many interview rounds are required?",
  "What is our recruitment approval process?",
  "What documents are required during onboarding?",
  "Move a candidate to the interview stage.",
];
export function Assistant() {
  const history = useQuery({
    queryKey: ["assistant-conversations"],
    queryFn: () => api<Chat[]>("assistant/conversations"),
  });
  const chats = history.data ?? [];
  const [id, setId] = useState<string | null>(null),
    [prompt, setPrompt] = useState("");
  const chat = chats.find((c) => c.id === (id ?? chats[0]?.id));
  const ask = useWrite<{ id: string }>(),
    action = useWrite(),
    can = useSession((s) => s.role === "Recruiter");
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [chat?.id, chat?.messages.length]);
  const pendingTurn = useRef<{
    text: string;
    conversation?: string;
    requestId: string;
  } | null>(null);
  async function send(text: string) {
    if (!text.trim() || ask.isPending) return;
    if (
      !pendingTurn.current ||
      pendingTurn.current.text !== text ||
      pendingTurn.current.conversation !== chat?.id
    ) {
      pendingTurn.current = {
        text,
        conversation: chat?.id,
        requestId: crypto.randomUUID(),
      };
    }
    try {
      const saved = await ask.mutateAsync({
        path: "assistant/chat",
        body: {
          prompt: text,
          conversationId: chat?.id,
          requestId: pendingTurn.current.requestId,
        },
      });
      pendingTurn.current = null;
      setId(saved.id);
      setPrompt("");
    } catch {
      setPrompt(text);
    }
  }
  function approve(a: Action, op: string) {
    action.mutate({ path: "assistant/actions/" + a.id + "/" + op });
  }
  if (history.isPending || history.error)
    return <State loading={history.isPending} error={history.error} />;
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
              setId("");
              setPrompt("");
              pendingTurn.current = null;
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
              className={chat?.id === c.id ? "selected" : ""}
              onClick={() => {
                setId(c.id);
                pendingTurn.current = null;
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
            {!chat?.messages.length && (
              <div className="chat-intro">
                <span className="assistant-icon">
                  <Sparkles size={26} />
                </span>
                <h2>How can I help with hiring?</h2>
                <p>
                  Groq receives relevant recruitment data and policy excerpts.
                  Keep private details out of your message.
                </p>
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
            {chat?.messages.map((m) => (
              <article
                className={"message " + (m.who === "You" ? "user" : "")}
                key={m.id}
              >
                <strong>
                  {m.who === "Assistant" ? (
                    <>
                      <Sparkles size={14} />
                      Hireline Assistant ·{" "}
                      {m.mode === "groq"
                        ? "Groq"
                        : (m.mode ?? "local assistant")}
                    </>
                  ) : (
                    m.who
                  )}
                </strong>
                <p style={{ whiteSpace: "pre-line" }}>{m.text}</p>
                {m.sources?.length ? (
                  <details>
                    <summary>
                      {m.sources.length} source
                      {m.sources.length === 1 ? "" : "s"}
                    </summary>
                    {m.sources.map((s, i) => {
                      const ref = m.documentSources?.find(
                        (source) => source.label === s,
                      );
                      return (
                        <div className="source" key={i}>
                          <FileText size={14} />
                          {ref ? (
                            <a
                              href={baseUrl + "/files/policy/" + ref.documentId}
                            >
                              {s}
                            </a>
                          ) : (
                            s
                          )}
                        </div>
                      );
                    })}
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
                          disabled={!can || action.isPending}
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
            {ask.isPending && (
              <InlineSkeleton label="Checking workspace data" />
            )}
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
        </section>
      </div>
    </>
  );
}
