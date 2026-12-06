import { useState } from "react";
import { Plus, X } from "lucide-react";
import { useForm, useFieldArray, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Heading, Person } from "@/components/common/Parts";
import { State } from "@/components/feedback/State";
import { useWrite } from "@/services/api";
import { availability } from "@/constants/options";
import { useWorkspace } from "./shared";
import { completion, profileSchema } from "./model";
type Values = z.infer<typeof profileSchema>;
export function ProfilePage() {
  const w = useWorkspace(),
    write = useWrite(),
    [skill, setSkill] = useState(""),
    [saved, setSaved] = useState(false);
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(profileSchema),
    defaultValues: w.profile,
  });
  const work = useFieldArray({ control, name: "work" }),
    edu = useFieldArray({ control, name: "education" });
  const field = (
    key:
      | "name"
      | "email"
      | "phone"
      | "location"
      | "portfolio"
      | "linkedin"
      | "experience"
      | "notice",
    label: string,
    type = "text",
  ) => (
    <label>
      {label}
      <input
        type={type}
        {...register(key, {
          setValueAs: (v) =>
            type === "number" ? (v === "" ? null : Number(v)) : v,
        })}
      />
      <small className="error">{errors[key]?.message}</small>
    </label>
  );
  return (
    <>
      <Heading
        title="My profile"
        description="Keep your details current for future applications."
      />
      <section className="panel padded form-panel">
        <div className="section-heading">
          <Person name={w.profile.name} email={w.profile.email} />
          <strong>{completion(w.profile)}% complete</strong>
        </div>
        <progress
          aria-label="Profile completion"
          max={100}
          value={completion(w.profile)}
        />
        <p className="hint">
          Completion counts name, email, phone, location, skills, experience,
          availability, and notice period equally. Other sections are optional.
        </p>
        <form
          onChange={() => setSaved(false)}
          noValidate
          onSubmit={handleSubmit((body) =>
            write.mutate(
              { path: "candidate/profile", method: "PATCH", body },
              { onSuccess: () => setSaved(true) },
            ),
          )}
        >
          <h3>Personal information</h3>
          <div className="form-grid">
            {field("name", "Full name")}
            {field("email", "Email", "email")}
            {field("phone", "Phone number", "tel")}
            {field("location", "Location")}
            <label className="wide">
              Professional summary
              <textarea rows={3} {...register("summary")} />
            </label>
          </div>
          <h3>Skills</h3>
          <Controller
            name="skills"
            control={control}
            render={({ field: f }) => (
              <>
                <div className="job-tags">
                  {f.value.map((s) => (
                    <button
                      type="button"
                      className="btn"
                      key={s}
                      aria-label={"Remove skill " + s}
                      onClick={() => {
                        setSaved(false);
                        f.onChange(f.value.filter((v) => v !== s));
                      }}
                    >
                      {s}
                      <X size={12} />
                    </button>
                  ))}
                </div>
                <div className="actions">
                  <input
                    aria-label="Add skill"
                    value={skill}
                    onChange={(e) => setSkill(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn"
                    disabled={!skill.trim()}
                    onClick={() => {
                      if (!f.value.includes(skill.trim()))
                        f.onChange([...f.value, skill.trim()]);
                      setSkill("");
                      setSaved(false);
                    }}
                  >
                    Add skill
                  </button>
                </div>
              </>
            )}
          />
          <h3>Work experience</h3>
          {work.fields.map((x, i) => (
            <div className="form-grid" key={x.id}>
              <label>
                Role
                <input {...register(`work.${i}.role`)} />
              </label>
              <label>
                Organization
                <input {...register(`work.${i}.organization`)} />
              </label>
              <button
                type="button"
                className="text-link"
                onClick={() => work.remove(i)}
              >
                Remove experience
              </button>
            </div>
          ))}
          <button
            type="button"
            className="btn"
            onClick={() => work.append({ role: "", organization: "" })}
          >
            <Plus size={14} />
            Add experience
          </button>
          <h3>Education</h3>
          {edu.fields.map((x, i) => (
            <div className="form-grid" key={x.id}>
              <label>
                Qualification
                <input {...register(`education.${i}.qualification`)} />
              </label>
              <label>
                School
                <input {...register(`education.${i}.school`)} />
              </label>
              <button
                type="button"
                className="text-link"
                onClick={() => edu.remove(i)}
              >
                Remove education
              </button>
            </div>
          ))}
          <button
            type="button"
            className="btn"
            onClick={() => edu.append({ qualification: "", school: "" })}
          >
            <Plus size={14} />
            Add education
          </button>
          <h3>Availability and links</h3>
          <div className="form-grid">
            {field("experience", "Years of experience", "number")}
            {field("notice", "Notice period (days)", "number")}
            <label>
              Availability
              <select {...register("availability")}>
                <option value="">Select availability</option>
                {availability.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            {field("portfolio", "Portfolio URL", "url")}
            {field("linkedin", "LinkedIn URL", "url")}
          </div>
          {(errors.work || errors.education) && (
            <p role="alert" className="error">
              Complete both fields for each experience and education entry.
            </p>
          )}
          <State error={write.error} />
          <footer>
            {saved && <span role="status">Profile saved.</span>}
            <button className="btn primary" disabled={write.isPending}>
              Save profile
            </button>
          </footer>
        </form>
      </section>
    </>
  );
}
