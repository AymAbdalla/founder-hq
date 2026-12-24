"use client";

import { useRouter } from "next/navigation";
import { useActionState } from "react";
import { createProjectAction } from "./projects/actions";
import { NAME_MAX } from "@/lib/projects/input";

type State = { problems: string[]; name: string; attempt: number };

// First run, step 1: only a name. Everything else about the project can be filled in later.
export function FirstProject() {
  const router = useRouter();
  const [state, action, pending] = useActionState(
    async (prev: State, form: FormData): Promise<State> => {
      const raw = form.get("name");
      const name = typeof raw === "string" ? raw : "";
      try {
        const result = await createProjectAction(form);
        if (result.ok) {
          router.push("/welcome");
          return { problems: [], name, attempt: prev.attempt };
        }
        return { problems: result.problems, name, attempt: prev.attempt + 1 };
      } catch {
        return { problems: ["Not saved: HQ couldn't be reached. Try again when you're back online."], name, attempt: prev.attempt + 1 };
      }
    },
    { problems: [], name: "", attempt: 0 },
  );
  return (
    <form key={state.attempt} action={action} className="first-project" noValidate>
      <div className="field">
        <label htmlFor="first-project-name">Project name</label>
        <input id="first-project-name" name="name" defaultValue={state.name} maxLength={NAME_MAX} autoComplete="off" />
      </div>
      <button type="submit" className="btn btn-primary" disabled={pending}>Create project</button>
      {state.problems.length > 0 && (
        <div role="alert" className="form-alert">
          {state.problems.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </div>
      )}
    </form>
  );
}
