import { baseUrl } from "@/config/api";
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getPaginationRowModel,
  flexRender,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import {
  Plus,
  Search,
  ArrowUpDown,
  Eye,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Trash2,
} from "lucide-react";
import { Heading, Badge, Person } from "./Parts";
import { useList, useWrite } from "@/services/api";
import { useSession } from "@/stores/session";
import { RecordForm } from "@/components/forms/RecordForm";
import { Modal } from "@/components/ui/Dialog";
import { State } from "@/components/feedback/State";
import { stages, statuses, availability } from "@/constants/options";
import type { Job, Candidate } from "@/types";
import { dateLabel } from "@/utils/display";
export function Records({ group }: { group: "jobs" | "candidates" }) {
  const isJob = group === "jobs",
    noun = isJob ? "job" : "candidate";
  const jobs = useList("jobs"),
    cs = useList("candidates"),
    write = useWrite();
  const can = useSession((s) => s.role === "Recruiter");
  const [params, set] = useSearchParams(),
    [query, search] = useState(""),
    [job, setJob] = useState(""),
    [avail, setAvail] = useState(""),
    [sort, setSort] = useState<SortingState>([]);
  const stage = params.get("stage") || "",
    view = params.get("view"),
    edit = params.get("edit"),
    del = params.get("delete"),
    adding = params.has("new");
  const close = () => set(stage ? { stage } : {});
  const records = isJob ? jobs.data : cs.data;
  const selected = records?.find((r) => r.id === (view || edit || del));
  const data = useMemo(
    () =>
      (records || ([] as (Job | Candidate)[])).filter((r) => {
        const text =
          "title" in r
            ? [r.title, r.id, r.department, r.location]
            : [r.name, r.id, r.email, r.skills];
        return (
          text.join(" ").toLowerCase().includes(query.toLowerCase()) &&
          (!stage || stage === ("status" in r ? r.status : r.stage)) &&
          (!job || ("jobId" in r && r.jobId === job)) &&
          (!avail || ("availability" in r && r.availability === avail))
        );
      }),
    [records, query, stage, job, avail],
  );
  const cols: ColumnDef<Job | Candidate>[] = isJob
    ? [
        {
          header: "Job title",
          accessorKey: "title",
          cell: (x) => (
            <button
              className="row-name"
              onClick={() => set({ view: x.row.original.id })}
            >
              {String(x.getValue())}
            </button>
          ),
        },
        { header: "Department", accessorKey: "department" },
        { header: "Location", accessorKey: "location" },
        {
          header: "Candidates",
          accessorFn: (r) =>
            cs.data?.filter((c) => c.jobId === r.id).length || 0,
        },
        {
          header: "Status",
          accessorKey: "status",
          cell: (x) => <Badge value={String(x.getValue())} />,
        },
      ]
    : [
        {
          header: "Candidate",
          accessorKey: "name",
          cell: (x) => (
            <button onClick={() => set({ view: x.row.original.id })}>
              <Person
                name={String(x.getValue())}
                email={(x.row.original as Candidate).email}
              />
            </button>
          ),
        },
        {
          header: "Applied role",
          accessorFn: (r) =>
            jobs.data?.find((j) => j.id === (r as Candidate).jobId)?.title,
        },
        {
          header: "Stage",
          accessorKey: "stage",
          cell: (x) => <Badge value={String(x.getValue())} />,
        },
        { header: "Availability", accessorKey: "availability" },
        {
          header: "Applied",
          accessorKey: "date",
          cell: (x) => dateLabel(String(x.getValue())),
        },
      ];
  cols.push({
    header: "",
    id: "view",
    enableSorting: false,
    cell: (x) => (
      <button
        className="icon"
        aria-label={"View " + noun + " " + x.row.original.id}
        onClick={() => set({ view: x.row.original.id })}
      >
        <Eye size={16} />
      </button>
    ),
  });
  const table = useReactTable({
    data,
    columns: cols,
    state: { sorting: sort },
    onSortingChange: setSort,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageIndex: 0, pageSize: 8 } },
  });
  if (!jobs.data || !cs.data)
    return <State loading error={jobs.error || cs.error} />;
  return (
    <>
      <Heading
        title={isJob ? "Jobs" : "Candidates"}
        description={
          isJob
            ? "Manage open roles and track your hiring needs."
            : "Manage candidate profiles and follow their hiring progress."
        }
      >
        {can && (
          <button className="btn primary" onClick={() => set({ new: "1" })}>
            <Plus size={16} />
            {isJob ? "Create job" : "Add candidate"}
          </button>
        )}
      </Heading>
      <section className="panel">
        <div className="panel-title">
          <h2>
            {isJob ? "All jobs" : "Candidate directory"}{" "}
            <em>{records?.length || 0}</em>
          </h2>
        </div>
        <div className="filters">
          <label className="search-input">
            <Search size={16} />
            <input
              aria-label={"Search " + group}
              placeholder={"Search " + group + "..."}
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <select
            aria-label="Filter by status or stage"
            value={stage}
            onChange={(e) =>
              set(e.target.value ? { stage: e.target.value } : {})
            }
          >
            <option value="">{isJob ? "All statuses" : "All stages"}</option>
            {(isJob ? statuses : stages).map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          {!isJob && (
            <>
              <select
                aria-label="Filter by job"
                value={job}
                onChange={(e) => setJob(e.target.value)}
              >
                <option value="">All jobs</option>
                {jobs.data?.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.title}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by availability"
                value={avail}
                onChange={(e) => setAvail(e.target.value)}
              >
                <option value="">All availability</option>
                {availability.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </>
          )}
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              {table.getHeaderGroups().map((g) => (
                <tr key={g.id}>
                  {g.headers.map((h) => (
                    <th key={h.id}>
                      <button onClick={h.column.getToggleSortingHandler()}>
                        {flexRender(h.column.columnDef.header, h.getContext())}
                        {h.column.getCanSort() && <ArrowUpDown size={11} />}
                      </button>
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody>
              {table.getRowModel().rows.map((r) => (
                <tr key={r.id}>
                  {r.getVisibleCells().map((c) => (
                    <td key={c.id}>
                      {flexRender(c.column.columnDef.cell, c.getContext())}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <State
          loading={!records}
          error={jobs.error || cs.error}
          empty={
            records && !data.length
              ? "No matches. Try changing your filters or adding a record."
              : undefined
          }
        />
        <div className="pagination">
          {data.length} {group}
          <div>
            <button
              className="icon"
              aria-label="Previous page"
              disabled={!table.getCanPreviousPage()}
              onClick={() => table.previousPage()}
            >
              <ChevronLeft size={16} />
            </button>
            Page {table.getState().pagination.pageIndex + 1} of{" "}
            {Math.max(1, table.getPageCount())}
            <button
              className="icon"
              aria-label="Next page"
              disabled={!table.getCanNextPage()}
              onClick={() => table.nextPage()}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </section>
      {can && (adding || (edit && selected)) && (
        <Modal title={(adding ? "Create " : "Edit ") + noun} close={close}>
          <RecordForm
            group={group}
            jobs={jobs.data || []}
            record={edit ? selected : undefined}
            done={close}
          />
        </Modal>
      )}
      {view && selected && (
        <Modal
          title={isJob ? "Job details" : "Candidate profile"}
          close={close}
        >
          <h2 className="detail-name">
            {"name" in selected ? (
              <Person name={selected.name} />
            ) : (
              selected.title
            )}
          </h2>
          <dl className="details">
            {Object.entries(selected)
              .filter(
                ([k]) => !["version", "resumeId", "title", "name"].includes(k),
              )
              .map(([k, v]) => (
                <div key={k}>
                  <dt>
                    {{
                      submittedResume: "Submitted resume",
                      coverLetter: "Submitted cover letter",
                      jobId: "Applied job",
                      notice: "Notice period (days)",
                      id: "ID",
                      employmentType: "Employment type",
                      date: isJob ? "Created" : "Application date",
                    }[k] || k}
                  </dt>
                  <dd>
                    {k === "jobId" ? (
                      jobs.data?.find((j) => j.id === v)?.title
                    ) : k === "submittedResume" &&
                      "resumeId" in selected &&
                      selected.resumeId ? (
                      <a
                        className="text-link"
                        href={baseUrl + "/files/resume/" + selected.resumeId}
                      >
                        {String(v)}
                      </a>
                    ) : (
                      String(v || (v === 0 ? "0" : "—"))
                    )}
                  </dd>
                </div>
              ))}
          </dl>
          {can && (
            <footer>
              <button
                className="btn danger"
                onClick={() => {
                  write.reset();
                  set({ delete: selected.id });
                }}
              >
                <Trash2 size={14} />
                Delete
              </button>
              <button
                className="btn primary"
                onClick={() => set({ edit: selected.id })}
              >
                <Pencil size={14} />
                Edit {noun}
              </button>
            </footer>
          )}
        </Modal>
      )}
      {can && del && selected && (
        <Modal title={"Delete " + noun + "?"} close={close}>
          <p>
            Permanently remove{" "}
            {"name" in selected ? selected.name : selected.title} from this
            workspace?
          </p>
          <State error={write.error} />
          <footer>
            <button className="btn" onClick={close}>
              Cancel
            </button>
            <button
              disabled={write.isPending}
              className="btn danger"
              onClick={() =>
                write.mutate(
                  { path: group + "/" + selected.id, method: "DELETE" },
                  { onSuccess: close },
                )
              }
            >
              Confirm delete
            </button>
          </footer>
        </Modal>
      )}
    </>
  );
}
