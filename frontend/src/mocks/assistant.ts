import { stages } from "@/constants/options";
import type { DB, Reply, Action } from "@/types";
export function answer(prompt: string, db: DB): Reply {
  const q = prompt.trim().toLowerCase();
  const unknown = { text: "I don't know based on the available data." };
  if (/^(move|change|set|update)\b/.test(q)) {
    const target = q
      .split(/\bto\b/)
      .at(-1)
      ?.replace(/[.!?]/g, "")
      .replace(/\b(the|stage)\b/g, "")
      .trim();
    const stage = stages.find((s) => s.toLowerCase() === target);
    if (!stage)
      return { text: "Choose a valid stage: " + stages.join(", ") + "." };
    const subject = q
      .split(/\bto\b/)[0]
      .replace(/^(move|change|set|update)\s+/, "")
      .replace(/^(the |a )?candidate\s*/, "")
      .replace(/['’]s( hiring)? stage$/, "")
      .trim();
    const tokens = subject.split(/\s+/).filter(Boolean);
    const list = db.candidates.filter(
      (c) =>
        c.id.toLowerCase() === subject ||
        (tokens.length > 0 &&
          tokens.every((token) =>
            c.name.toLowerCase().split(/\s+/).includes(token),
          )),
    );
    if (list.length !== 1)
      return {
        text: list.length
          ? "Several candidates match. Use a candidate ID: " +
            list.map((c) => c.name + " (" + c.id + ")").join(", ")
          : "Please specify the candidate by name or ID, for example “Move Olivia Bennett to Interview”.",
      };
    const c = list[0];
    if (c.stage === stage)
      return { text: c.name + " is already in " + stage + "." };
    const action: Action = {
      id: crypto.randomUUID(),
      candidateId: c.id,
      name: c.name,
      from: c.stage,
      to: stage,
      version: c.version,
      status: "pending",
    };
    db.actions.push(action);
    return { text: "Review this proposed stage change.", action };
  }
  if (
    q.includes("interview") &&
    (q.includes("policy") || q.includes("guidelines"))
  ) {
    const d = db.documents.find((d) => d.id === "DOC-101" && d.content);
    return d
      ? {
          text: d.content!,
          sources: ["Document · " + d.name + " · " + d.section],
        }
      : unknown;
  }
  if (q.includes("open") && q.includes("job")) {
    const list = db.jobs.filter((j) => j.status === "Open");
    return {
      text: list.length + " open jobs: " + list.map((j) => j.title).join(", "),
      sources: list.map((j) => "Job · " + j.title + " · " + j.id),
    };
  }
  const filter = q.includes("15 days")
    ? db.candidates.filter(
        (c) => c.notice <= 15 && c.availability !== "Unavailable",
      )
    : q.includes("interview")
      ? db.candidates.filter((c) => c.stage === "Interview")
      : q.includes("react")
        ? db.candidates.filter((c) =>
            c.skills
              .toLowerCase()
              .split(",")
              .some((s) => s.trim() === "react"),
          )
        : null;
  if (!filter) return unknown;
  return {
    text:
      filter.length +
      " matching candidates" +
      (filter.length ? ": " + filter.map((c) => c.name).join(", ") : "."),
    sources: filter.map((c) => "Candidate · " + c.name + " · " + c.id),
  };
}
