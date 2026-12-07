import { baseUrl } from "@/config/api";
import { useRef, useState } from "react";
import { FileText, Upload, Trash2 } from "lucide-react";
import { useList, useWrite } from "@/services/api";
import { useSession } from "@/stores/session";
import { Heading, Badge } from "@/components/common/Parts";
import { State } from "@/components/feedback/State";
import { Modal } from "@/components/ui/Dialog";
import type { Doc } from "@/types";
import { dateLabel } from "@/utils/display";
const configuredPolicyBytes =
  Number(import.meta.env.VITE_POLICY_MAX_BYTES) || 10 * 1024 * 1024;
const maxPolicyBytes = import.meta.env.PROD
  ? Math.min(configuredPolicyBytes, 4 * 1024 * 1024)
  : configuredPolicyBytes;
export function Documents() {
  const docs = useList("documents"),
    write = useWrite(),
    can = useSession((s) => s.role === "Recruiter");
  const [selected, setSelected] = useState<Doc>(),
    [remove, setRemove] = useState<Doc>(),
    [error, setError] = useState(""),
    [uploading, setUploading] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  async function upload(f?: File) {
    if (!can || !f || uploading) return;
    setError("");
    if (
      !/\.(pdf|docx|txt)$/i.test(f.name) ||
      f.size <= 0 ||
      f.size > maxPolicyBytes
    )
      return setError(
        `Choose a non-empty PDF, DOCX, or TXT file up to ${maxPolicyBytes / (1024 * 1024)} MB.`,
      );
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", f);
      await write.mutateAsync({
        path: "documents",
        body,
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUploading(false);
      if (input.current) input.current.value = "";
    }
  }
  if (docs.isPending) return <State loading />;
  return (
    <>
      <Heading
        title="Documents"
        description="Manage HR policies and reference material for your workspace."
      />
      {can && (
        <>
          <button
            className="drop panel"
            disabled={uploading}
            onClick={() => input.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void upload(e.dataTransfer.files[0]);
            }}
          >
            <span className="upload-icon">
              <Upload />
            </span>
            <strong>
              {uploading
                ? "Uploading…"
                : "Browse files or drag a document here"}
            </strong>
            <small>
              PDF, DOCX, TXT · Up to {maxPolicyBytes / (1024 * 1024)} MB
            </small>
          </button>
          <input
            hidden
            type="file"
            ref={input}
            accept=".pdf,.docx,.txt"
            onChange={(e) => void upload(e.target.files?.[0])}
          />
        </>
      )}
      <State error={docs.error || write.error} />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <section className="panel">
        <div className="panel-title">
          <h2>
            <FileText />
            Policy library
          </h2>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {["Document", "Type", "Size", "Uploaded", "Status", ""].map(
                  (k) => (
                    <th key={k}>{k}</th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {docs.data?.map((d) => (
                <tr key={d.id}>
                  <td>
                    <button className="row-name" onClick={() => setSelected(d)}>
                      {d.name}
                    </button>
                  </td>
                  <td>{d.name.split(".").at(-1)?.toUpperCase()}</td>
                  <td>{Math.ceil(d.size / 1024)} KB</td>
                  <td>{dateLabel(d.date)}</td>
                  <td>
                    <Badge value={d.status} />
                    {d.status === "Ready" && <small> Indexed</small>}
                    {d.error && <p role="status">{d.error}</p>}
                    {can &&
                      (d.status === "Pending" || d.status === "Failed") && (
                        <button
                          className="btn"
                          disabled={write.isPending}
                          onClick={() =>
                            write.mutate({ path: "documents/" + d.id })
                          }
                        >
                          {d.status === "Failed"
                            ? "Retry indexing"
                            : "Index document"}
                        </button>
                      )}
                  </td>
                  <td>
                    {can && (
                      <button
                        aria-label={"Remove " + d.name}
                        className="icon"
                        onClick={() => {
                          write.reset();
                          setRemove(d);
                        }}
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {docs.data?.length === 0 && (
          <State empty="Your document library is empty." />
        )}
      </section>
      {selected && (
        <Modal title={selected.name} close={() => setSelected(undefined)}>
          <p>
            {Math.ceil(selected.size / 1024)} KB · Uploaded {selected.date}
          </p>

          <p>
            <a className="btn" href={baseUrl + "/files/policy/" + selected.id}>
              Open document
            </a>
          </p>
        </Modal>
      )}
      {remove && (
        <Modal title="Remove document?" close={() => setRemove(undefined)}>
          <p>Remove {remove.name} from the policy library?</p>
          <State error={write.error} />
          <footer>
            <button className="btn" onClick={() => setRemove(undefined)}>
              Cancel
            </button>
            <button
              className="btn danger"
              disabled={write.isPending}
              onClick={() =>
                write.mutate(
                  { path: "documents/" + remove.id, method: "DELETE" },
                  { onSuccess: () => setRemove(undefined) },
                )
              }
            >
              Remove document
            </button>
          </footer>
        </Modal>
      )}
    </>
  );
}
