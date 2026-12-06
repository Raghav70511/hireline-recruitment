import type { ReactNode } from "react";
import { initials } from "@/utils/display";
export function Avatar({ name }: { name: string }) {
  return (
    <span
      className={
        "avatar tone" +
        (Array.from(name).reduce((a, b) => a + b.charCodeAt(0), 0) % 6)
      }
    >
      {initials(name)}
    </span>
  );
}
export function Badge({ value }: { value: string }) {
  return (
    <span className={"badge " + value.toLowerCase().replaceAll(" ", "-")}>
      <i />
      {value}
    </span>
  );
}
export function Heading({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      <div className="actions">{children}</div>
    </div>
  );
}
export function Person({ name, email }: { name: string; email?: string }) {
  return (
    <span className="person">
      <Avatar name={name} />
      <span>
        <strong>{name}</strong>
        {email && <small>{email}</small>}
      </span>
    </span>
  );
}
