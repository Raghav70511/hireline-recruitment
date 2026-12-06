import type { DB, Job, Candidate } from "@/types";
import { stages } from "@/constants/options";
import { day } from "@/utils/display";
const roles = [
  ["Product Designer", "Design"],
  ["Frontend Engineer", "Engineering"],
  ["Product Manager", "Product"],
  ["Data Analyst", "Analytics"],
  ["Brand Designer", "Design"],
  ["Backend Engineer", "Engineering"],
  ["Talent Partner", "People"],
  ["Marketing Lead", "Marketing"],
  ["UX Researcher", "Design"],
];
const names =
  "Olivia Bennett,James Wilson,Sophia Chen,Noah Patel,Ava Thompson,Ethan Brooks,Maya Rivera,Liam Carter,Isabella Moore,Lucas Kim,Amelia Reed,Oliver Davis,Charlotte Evans,Elijah Scott,Harper Lane,Leo Martin,Aria Shah,Henry Park,Ella Hayes,Theo Brown,Grace Lee,Finn Walker,Zoe King,Adam Green,Nora James,Sam Foster,Ivy Cole,Owen Bell,Lily Young,Max Taylor,Ruby Hall,Alex Silva,Leah White,Ezra Lewis,Mila Adams,Ben Cooper,Clara Wood,Arjun Rao,Mei Lin,Daniel Price,Chloe Ross,Luca Hill,Sara Ali,Jack Ward,Anya Roy,Kai Allen,Freya Clark,Ian Cook".split(
    ",",
  );
const applicationOffsets = [
  0, 0, 0, 0, 1, 1, 1, 1, 1, 2, 2, 2, 3, 4, 4, 5, 5, 5, 5, 6, 6, 6, 7, 7, 8, 9,
  10, 10, 11, 11, 11, 12, 12, 13, 14, 15, 15, 16, 16, 16, 17, 18, 20, 20, 22,
  23, 25, 27,
];
export function seed(): DB {
  const jobs: Job[] = roles.map(([title, department], i) => ({
    id: "JOB-" + (101 + i),
    title,
    department,
    location: ["Remote", "Bengaluru", "London"][i % 3],
    employmentType: "Full-time",
    experience: "3–5 years",
    openings: (i % 3) + 1,
    description:
      "Join our " +
      department.toLowerCase() +
      " team to shape thoughtful products and collaborate with colleagues across disciplines.",
    status: i < 7 ? "Open" : i === 7 ? "Draft" : "Closed",
    date: day(-37 + i * 4),
  }));
  const candidates: Candidate[] = names.map((name, i) => ({
    id: "CAN-" + (1001 + i),
    version: 1,
    name,
    email: name.toLowerCase().replace(" ", ".") + "@example.com",
    phone: "+1 202 555 " + String(1000 + i),
    jobId: jobs[i % 9].id,
    skills: [
      "Figma, Prototyping",
      "React, TypeScript",
      "Strategy, Research",
      "SQL, Python",
    ][i % 4],
    experience: 2 + (i % 8),
    notice: [0, 15, 30, 60][i % 4],
    availability: i % 3 ? "Serving notice" : "Available",
    stage: stages[[0, 2, 1, 3, 4, 0, 1, 2, 0, 5, 1, 0][i % 12]],
    date: day(-applicationOffsets[i]),
    notes: "",
  }));
  for (const [index, person] of [
    [40, 1],
    [41, 6],
  ]) {
    const origin = candidates[person];
    Object.assign(candidates[index], {
      name: origin.name,
      email: origin.email,
      phone: origin.phone,
    });
  }
  return {
    jobs,
    candidates,
    documents: [
      {
        id: "DOC-101",
        name: "Interview guidelines.pdf",
        size: 124800,
        date: day(-12),
        readyAt: 0,
        section: "Section 2 · Interview process",
        content:
          "Each candidate completes a structured skills interview. Interviewers score the shared rubric independently before the debrief.",
      },
      {
        id: "DOC-102",
        name: "Recruiter onboarding.txt",
        size: 860,
        date: day(-8),
        readyAt: 0,
        section: "Getting started",
        content:
          "Review the role brief with the hiring manager before screening applications.",
      },
    ],
    actions: [],
    activity: candidates.slice(0, 8).map((c, i) => ({
      id: "ACT-" + i,
      text: c.name + " applied for " + jobs[i].title,
      date: new Date(Date.now() - (i + 1) * 3600000).toISOString(),
      kind: "candidate",
    })),
  };
}
