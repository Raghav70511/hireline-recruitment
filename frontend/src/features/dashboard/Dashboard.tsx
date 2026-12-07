import { Button } from "@/components/ui/button";
import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Users,
  BriefcaseBusiness,
  CalendarCheck2,
  UserCheck,
  Plus,
  ArrowRight,
  FileUp,
  Activity as Pulse,
  Columns3,
  TrendingUp,
  GitBranch,
} from "lucide-react";
import { useList } from "@/services/api";
import { Heading, Person, Badge } from "@/components/common/Parts";
import { State } from "@/components/feedback/State";
import { day, dateLabel } from "@/utils/display";
import { stages } from "@/constants/options";
import { useSession } from "@/stores/session";
const colors = ["#6759e8", "#399d9a", "#db963e", "#4c90cc"];
const stageColors = [
  "#6254db",
  "#8073e6",
  "#9b8dec",
  "#b3a8f2",
  "#cac3f6",
  "#dcD8f8",
];
export function Dashboard() {
  const jobs = useList("jobs"),
    candidates = useList("candidates"),
    activity = useList("activity");
  const role = useSession((s) => s.role);
  const [period, setPeriod] = useState(28),
    [funnel, setFunnel] = useState(false);
  if (!jobs.data || !candidates.data || !activity.data)
    return (
      <State loading error={jobs.error || candidates.error || activity.error} />
    );
  const cs = candidates.data,
    js = jobs.data;
  const counts = stages.map((s) => cs.filter((c) => c.stage === s).length);
  const displayStages = funnel ? stages.slice(0, 5) : stages;
  const bars = funnel
    ? displayStages.map((_, i) =>
        i === 0 ? cs.length : counts.slice(i, 5).reduce((a, b) => a + b, 0),
      )
    : counts;
  const active = js.filter((j) => j.status === "Open");
  const stats = [
    {
      label: "Total candidates",
      n: cs.length,
      icon: Users,
      sub: "Across all roles",
      rows: cs,
    },
    {
      label: "Active jobs",
      n: active.length,
      icon: BriefcaseBusiness,
      sub: "Of " + js.length + " total jobs",
      rows: active,
    },
    {
      label: "In interview",
      n: counts[2],
      icon: CalendarCheck2,
      sub: "Currently interviewing",
      rows: cs.filter((c) => c.stage === "Interview"),
    },
    {
      label: "Selected candidates",
      n: counts[4],
      icon: UserCheck,
      sub: "Reached hired stage",
      rows: cs.filter((c) => c.stage === "Hired"),
    },
  ];
  const chart = Array.from({ length: period }, (_, i) => {
    const d = day(i - period + 1);
    return {
      date: dateLabel(d),
      Applications: cs.filter((c) => c.date === d).length,
    };
  });
  const recent = [...cs]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 5);
  return (
    <>
      <Heading
        title="Recruitment overview"
        description="A snapshot of your hiring activity and candidate pipeline."
      >
        {role === "Recruiter" && (
          <Button asChild variant="outline">
            <Link to="/recruiter/import">
              <FileUp size={15} />
              Import CSV
            </Link>
          </Button>
        )}
        {role === "Recruiter" && (
          <Button asChild>
            <Link to="/recruiter/candidates?new=1">
              <Plus size={16} />
              Add candidate
            </Link>
          </Button>
        )}
      </Heading>
      <div className="kpi-grid">
        {stats.map((s, i) => {
          const history = Array.from({ length: 10 }, (_, k) => ({
            n: s.rows.filter((r) => r.date <= day(-27 + 3 * k)).length,
          }));
          return (
            <section className="kpi panel" key={s.label}>
              <div className="k-label">
                <span className={"tile t" + i}>
                  <s.icon size={17} />
                </span>
                {s.label}
              </div>
              <div className="k-value">
                <b>{s.n}</b>
                <div className="spark">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={history}>
                      <Area
                        type="monotone"
                        dataKey="n"
                        stroke={colors[i]}
                        strokeWidth={2}
                        fill={colors[i]}
                        fillOpacity={0.09}
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <small>{s.sub}</small>
            </section>
          );
        })}
      </div>
      <div className="analytics">
        <section className="panel chart-panel">
          <div className="panel-title">
            <div>
              <h2>
                <Pulse />
                Recruitment activity
              </h2>
              <p>Candidate applications over time</p>
            </div>
            <select
              aria-label="Activity period"
              value={period}
              onChange={(e) => setPeriod(+e.target.value)}
            >
              <option value={28}>Last 28 days</option>
              <option value={14}>Last 14 days</option>
              <option value={7}>Last 7 days</option>
            </select>
          </div>
          <div className="chart-legend">
            <i />
            Applications
          </div>
          <div className="chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={chart}
                margin={{ left: -26, right: 12, bottom: 0, top: 8 }}
              >
                <defs>
                  <linearGradient id="area" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#8174ed" stopOpacity={0.32} />
                    <stop
                      offset="100%"
                      stopColor="#8174ed"
                      stopOpacity={0.025}
                    />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  vertical={false}
                  stroke="#dedfe8"
                  strokeDasharray="3 4"
                />
                <XAxis
                  dataKey="date"
                  tickLine={false}
                  axisLine={false}
                  minTickGap={30}
                  tickMargin={10}
                  tick={{ fontSize: 10, fill: "#818797" }}
                />
                <YAxis
                  allowDecimals={false}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 10, fill: "#818797" }}
                />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="Applications"
                  stroke="#7260e5"
                  strokeWidth={2.6}
                  fill="url(#area)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="panel funnel">
          <div className="panel-title">
            <div>
              <h2>
                <GitBranch />
                Hiring pipeline
              </h2>
              <p>
                {funnel
                  ? "Candidates at or beyond each stage"
                  : "Candidate distribution by stage"}
              </p>
            </div>
            <select
              aria-label="Pipeline chart"
              value={funnel ? "funnel" : "stage"}
              onChange={(e) => setFunnel(e.target.value === "funnel")}
            >
              <option value="stage">By stage</option>
              <option value="funnel">Funnel</option>
            </select>
          </div>
          <div className="funnel-rows">
            {displayStages.map((s, i) => (
              <Link
                to={
                  funnel
                    ? "/recruiter/pipeline"
                    : "/recruiter/candidates?stage=" + s
                }
                key={s}
              >
                <span>{s}</span>
                <div>
                  <i
                    style={{
                      width: (100 * bars[i]) / Math.max(...bars, 1) + "%",
                      background: stageColors[i],
                    }}
                  />
                </div>
                <b>{bars[i]}</b>
              </Link>
            ))}
          </div>
        </section>
      </div>
      <div className="lower-grid">
        <section className="panel recent">
          <div className="panel-title">
            <div>
              <h2>
                <Users />
                Recent candidates
              </h2>
              <p>Latest additions to your workspace</p>
            </div>
            <Link className="text-link" to="/recruiter/candidates">
              View all <ArrowRight size={14} />
            </Link>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Candidate</th>
                  <th>Applied role</th>
                  <th>Stage</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <Link to={"/recruiter/candidates?view=" + c.id}>
                        <Person name={c.name} />
                      </Link>
                    </td>
                    <td>{js.find((j) => j.id === c.jobId)?.title}</td>
                    <td>
                      <Badge value={c.stage} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!recent.length && <State empty="No candidates yet." />}
          </div>
        </section>
        <section className="panel timeline">
          <div className="panel-title">
            <div>
              <h2>
                <TrendingUp />
                Recent activity
              </h2>
              <p>Latest workspace updates</p>
            </div>
          </div>
          {!activity.data.length && <State empty="No activity recorded yet." />}
          {activity.data.slice(0, 4).map((a) => (
            <div className="event" key={a.id}>
              <span>
                {a.kind === "stage" ? (
                  <Columns3 size={14} />
                ) : (
                  <Users size={14} />
                )}
              </span>
              <div>
                {a.text}
                <small>
                  {dateLabel(a.date)} ·{" "}
                  {new Date(a.date).toLocaleTimeString("en-US", {
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </small>
              </div>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
