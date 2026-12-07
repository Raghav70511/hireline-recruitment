import { useRef, useState } from "react";
import Papa from "papaparse";
import { FileUp, Download, Upload, Check } from "lucide-react";
import { Heading, Badge } from "@/components/common/Parts";
import { State } from "@/components/feedback/State";
import { useList, useWrite } from "@/services/api";
import { useSession } from "@/stores/session";
import { fields, labels, clean, mapColumns, type Raw } from "./clean";
export function ImportPage() {
  const cs = useList("candidates"),
    js = useList("jobs"),
    write = useWrite(),
    can = useSession((s) => s.role === "Recruiter");
  const [step, setStep] = useState(0),
    [rows, setRows] = useState<Raw[]>([]),
    [headers, setHeaders] = useState<string[]>([]),
    [mapping, setMapping] = useState<Raw>({}),
    [error, setError] = useState(""),
    [file, setFile] = useState(""),
    [summary, setSummary] = useState([0, 0]);
  const input = useRef<HTMLInputElement>(null);
  const checks = clean(rows, mapping, js.data || [], cs.data || []),
    valid = checks.filter((r) => !r.errors.length);
  async function parse(f?: File) {
    if (!f || !can) return;
    setError("");
    if (!f.name.toLowerCase().endsWith(".csv"))
      return setError("Choose a CSV file.");
    try {
      const parsed = Papa.parse<Raw>(await f.text(), {
        header: true,
        skipEmptyLines: "greedy",
        transformHeader: (s) => s.trim(),
      });
      if (parsed.errors.length || !parsed.data.length)
        throw Error(parsed.errors[0]?.message || "The CSV is empty.");
      const h = parsed.meta.fields || [];
      setHeaders(h);
      setMapping(mapColumns(h));
      setRows(parsed.data);
      setFile(f.name);
      setStep(1);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  if (js.isPending || cs.isPending)
    return <State loading error={js.error || cs.error} />;
  return (
    <>
      <Heading
        title="Import CSV"
        description="Map spreadsheet columns, review corrections, and import valid candidates."
      >
        <a className="btn" href="/candidate-import-template.csv" download>
          <Download size={15} />
          CSV template
        </a>
      </Heading>
      <div className="steps">
        {[
          "Upload",
          "Map columns",
          "Validate",
          "Review",
          "Confirm",
          "Summary",
        ].map((s, i) => (
          <span key={s} className={i === step ? "current" : ""}>
            <b>{i < step ? <Check size={13} /> : i + 1}</b>
            {s}
          </span>
        ))}
      </div>
      <section className="panel padded">
        <h2>
          {
            [
              "Upload candidate CSV",
              "Preview and map columns",
              "Validate and clean records",
              "Review corrected records",
              "Confirm import",
              "Import complete",
            ][step]
          }
        </h2>
        <State error={write.error || cs.error || js.error} />
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {step >= 2 &&
          step <= 4 &&
          checks.some((row) => row.errors.length > 0) && (
            <div role="region" aria-label="Row validation errors">
              <h3>Rows to skip</h3>
              <ul>
                {checks
                  .filter((row) => row.errors.length > 0)
                  .map((row) => (
                    <li key={row.row}>
                      <strong>
                        Row {row.row}
                        {row.value.email ? ` (${row.value.email})` : ""}
                      </strong>
                      <ul>
                        {row.errors.map((message, index) => (
                          <li key={index}>{message}</li>
                        ))}
                      </ul>
                    </li>
                  ))}
              </ul>
            </div>
          )}
        {step === 0 ? (
          <>
            <button
              className="drop"
              disabled={!can}
              onClick={() => input.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void parse(e.dataTransfer.files[0]);
              }}
            >
              <span className="upload-icon">
                <FileUp />
              </span>
              <strong>
                {can
                  ? "Choose a CSV or drop it here"
                  : "Recruiter permission required"}
              </strong>
              <small>CSV files with a header row</small>
            </button>
            <input
              hidden
              type="file"
              accept=".csv"
              ref={input}
              onChange={(e) => void parse(e.target.files?.[0])}
            />
          </>
        ) : step === 1 ? (
          <>
            <p>
              {file} · {rows.length} records
            </p>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    {headers.map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 3).map((r, i) => (
                    <tr key={i}>
                      {headers.map((h) => (
                        <td key={h}>{r[h]}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="form-grid">
              {fields.map((k) => (
                <label key={k}>
                  {labels[k]}
                  <select
                    aria-label={labels[k]}
                    value={mapping[k]}
                    onChange={(e) =>
                      setMapping({ ...mapping, [k]: e.target.value })
                    }
                  >
                    <option value="">Unmapped</option>
                    {headers.map((h) => (
                      <option key={h}>{h}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </>
        ) : step === 2 ? (
          <>
            <p>
              Whitespace, email case, phone formatting, job references, and
              stage names have been normalized.
            </p>
            <div className="notice">
              {valid.length} valid · {checks.length - valid.length} with issues
            </div>
          </>
        ) : step === 3 ? (
          <>
            <p>
              Rows with issues will be skipped. To correct a source value, edit
              your CSV and upload it again.
            </p>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    {["Row", ...fields.map((k) => labels[k]), "Result"].map(
                      (k) => (
                        <th key={k}>{k}</th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {checks.map((r) => (
                    <tr key={r.row}>
                      <td>{r.row}</td>
                      {fields.map((k) => (
                        <td key={k}>{r.value[k] || "—"}</td>
                      ))}
                      <td>{r.errors.join(" · ") || <Badge value="Valid" />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : step === 4 ? (
          <p>
            Import {valid.length} candidates into this workspace?{" "}
            {checks.length - valid.length} rows will be skipped.
          </p>
        ) : (
          <div className="notice">
            {summary[0]} candidates imported · {summary[1]} rows skipped
          </div>
        )}
        <footer>
          {step > 0 && step < 5 && (
            <button
              className="btn"
              disabled={write.isPending}
              onClick={() => setStep(step - 1)}
            >
              Back
            </button>
          )}
          {step > 0 && step < 4 && (
            <button
              className="btn primary"
              disabled={!cs.data || !js.data}
              onClick={() => setStep(step + 1)}
            >
              Continue
            </button>
          )}
          {step === 4 && (
            <button
              className="btn primary"
              disabled={!can || !valid.length || write.isPending}
              onClick={() => {
                setSummary([valid.length, checks.length - valid.length]);
                write.mutate(
                  {
                    path: "candidates/import",
                    body: { records: valid.map((r) => r.record) },
                  },
                  { onSuccess: () => setStep(5) },
                );
              }}
            >
              <Upload size={15} />
              Confirm import
            </button>
          )}
          {step === 5 && (
            <button className="btn" onClick={() => setStep(0)}>
              Import another CSV
            </button>
          )}
        </footer>
      </section>
    </>
  );
}
