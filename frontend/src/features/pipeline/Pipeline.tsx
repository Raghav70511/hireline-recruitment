import { Link } from "react-router-dom";
import { BriefcaseBusiness } from "lucide-react";
import { useList, useWrite } from "@/services/api";
import { useSession } from "@/stores/session";
import { Heading, Person, Badge } from "@/components/common/Parts";
import { State } from "@/components/feedback/State";
import { stages } from "@/constants/options";
import type { Stage } from "@/types";
export function Pipeline() {
  const cs = useList("candidates"),
    js = useList("jobs"),
    write = useWrite(),
    can = useSession((s) => s.role === "Recruiter");
  function move(id: string, stage: Stage) {
    if (can && cs.data?.some((c) => c.id === id && c.stage !== stage))
      write.mutate({
        path: "candidates/" + id,
        method: "PATCH",
        body: { stage, version: cs.data.find((c) => c.id === id)?.version },
      });
  }
  if (!cs.data || !js.data)
    return <State loading error={cs.error || js.error} />;
  return (
    <>
      <Heading
        title="Hiring pipeline"
        description="Track candidates by stage and move them through the hiring process."
      />
      <State
        loading={cs.isLoading || js.isLoading}
        error={cs.error || js.error || write.error}
      />
      <div className="board">
        {stages.map((s) => (
          <section
            className="lane"
            key={s}
            onDragOver={(e) => {
              if (can) e.preventDefault();
            }}
            onDrop={(e) => {
              e.preventDefault();
              move(e.dataTransfer.getData("text/plain"), s);
            }}
          >
            <h2>
              <Badge value={s} />
              <em>{cs.data?.filter((c) => c.stage === s).length || 0}</em>
            </h2>
            {cs.data
              ?.filter((c) => c.stage === s)
              .map((c) => (
                <div
                  key={c.id}
                  className="candidate-card panel"
                  draggable={can}
                  onDragStart={(e) =>
                    e.dataTransfer.setData("text/plain", c.id)
                  }
                >
                  <Link to={"/recruiter/candidates?view=" + c.id}>
                    <Person name={c.name} />
                  </Link>
                  <p>
                    <BriefcaseBusiness size={14} />
                    {js.data?.find((j) => j.id === c.jobId)?.title}
                  </p>
                  <small>
                    {c.experience} years · {c.availability}
                  </small>
                  {can && (
                    <select
                      aria-label={"Stage for " + c.name}
                      value={c.stage}
                      disabled={write.isPending}
                      onChange={(e) => move(c.id, e.target.value as Stage)}
                    >
                      {stages.map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  )}
                </div>
              ))}
          </section>
        ))}
      </div>
    </>
  );
}
