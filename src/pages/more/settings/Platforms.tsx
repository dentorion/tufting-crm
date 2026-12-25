import { useApp } from "../../../lib/api";
import { AddRow, EditableRow, Rows } from "./rows";

/** Где продаются ковры. */
export function Platforms() {
  const { s } = useApp();
  return (
    <>
      <Rows>
        {s.platforms
          .filter((p) => !p.removed)
          .map((p) => (
            <li key={p.id}>
              <EditableRow kind="platform" item={p} />
            </li>
          ))}
      </Rows>
      <AddRow kind="platform" />
    </>
  );
}
