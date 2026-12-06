import { useResumePreview } from "./resumePreview";
import { useRef, useState } from "react";
import { Upload, FileText, Trash2, Star } from "lucide-react";
import { Heading } from "@/components/common/Parts";
import { Modal } from "@/components/ui/Dialog";
import { State } from "@/components/feedback/State";
import { useWrite } from "@/services/api";
import { useWorkspace } from "./shared";
import { fileSchema, maxResumeBytes, type Resume } from "./model";
import { dateLabel } from "@/utils/display";
export function ResumeUpload({
  replace,
  done,
}: {
  replace?: Resume;
  done?: (id: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null),
    write = useWrite<Resume>();
  const [error, setError] = useState("");
  const remember = useResumePreview((s) => s.remember);
  async function upload(f?: File) {
    if (!f || write.isPending) return;
    setError("");
    const v = fileSchema.safeParse({ name: f.name, size: f.size });
    if (!v.success) {
      setError(v.error.issues[0].message);
      return;
    }
    write.mutate(
      {
        path: "candidate/resumes" + (replace ? "/" + replace.id : ""),
        method: replace ? "PATCH" : "POST",
        body: v.data,
      },
      {
        onSuccess: (r) => {
          remember(r, f);
          done?.(r.id);
        },
      },
    );
  }
  return (
    <>
      <button
        type="button"
        className="drop"
        disabled={write.isPending}
        onClick={() => input.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void upload(e.dataTransfer.files[0]);
        }}
      >
        <span className="upload-icon">
          <Upload size={20} />
        </span>
        <strong>
          {write.isPending
            ? "Saving resume…"
            : replace
              ? "Choose replacement resume"
              : "Browse or drop a resume"}
        </strong>
        <small>
          PDF or DOCX · Up to {maxResumeBytes / (1024 * 1024)} MB · Metadata
          only
        </small>
      </button>
      <input
        aria-label="Upload resume file"
        type="file"
        hidden
        ref={input}
        accept=".pdf,.docx"
        onChange={(e) => {
          void upload(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <State error={write.error} />
    </>
  );
}
export function Resumes() {
  const { files, forget } = useResumePreview();
  const w = useWorkspace(),
    write = useWrite(),
    [remove, setRemove] = useState<Resume>(),
    [replace, setReplace] = useState<Resume>();
  return (
    <>
      <Heading
        title="My resume"
        description="Manage resume versions and choose a default for new applications."
      />
      <ResumeUpload />
      <section className="panel">
        <div className="panel-title">
          <h2>Resume library</h2>
        </div>
        {w.resumes.map((r) => (
          <div className="app-line" key={r.id}>
            <span className="file-icon">
              <FileText size={20} />
            </span>
            <div className="flex-grow">
              <strong>{r.name}</strong>
              <small>
                {r.type} · {Math.ceil(r.size / 1024)} KB · Uploaded{" "}
                {dateLabel(r.date)}
              </small>
            </div>
            <div className="actions">
              {files[r.id]?.date === r.date && (
                <a
                  className="btn"
                  href={files[r.id].url}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  Preview PDF
                </a>
              )}
              {r.isDefault ? (
                <span className="badge hired">Default</span>
              ) : (
                <button
                  className="icon"
                  aria-label={"Set default " + r.name}
                  disabled={write.isPending}
                  onClick={() =>
                    write.mutate({
                      path: "candidate/resumes/" + r.id,
                      method: "PATCH",
                      body: { isDefault: true },
                    })
                  }
                >
                  <Star size={16} />
                </button>
              )}
              <button className="btn" onClick={() => setReplace(r)}>
                Replace
              </button>
              <button
                className="icon"
                aria-label={"Delete " + r.name}
                onClick={() => setRemove(r)}
              >
                <Trash2 size={16} />
              </button>
            </div>
          </div>
        ))}
        {!w.resumes.length && (
          <State empty="Upload your first resume to apply for jobs." />
        )}
        <State error={write.error} />
      </section>
      {replace && (
        <Modal
          title={"Replace " + replace.name}
          close={() => setReplace(undefined)}
        >
          <p>Submitted applications keep their original resume details.</p>
          <ResumeUpload replace={replace} done={() => setReplace(undefined)} />
        </Modal>
      )}
      {remove && (
        <Modal title="Delete resume?" close={() => setRemove(undefined)}>
          <p>
            Remove {remove.name} from your library? Submitted applications keep
            their original resume details.
          </p>
          <footer>
            <button className="btn" onClick={() => setRemove(undefined)}>
              Cancel
            </button>
            <button
              className="btn danger"
              disabled={write.isPending}
              onClick={() =>
                write.mutate(
                  { path: "candidate/resumes/" + remove.id, method: "DELETE" },
                  {
                    onSuccess: () => {
                      forget(remove.id);
                      setRemove(undefined);
                    },
                  },
                )
              }
            >
              Delete resume
            </button>
          </footer>
          <State error={write.error} />
        </Modal>
      )}
    </>
  );
}
