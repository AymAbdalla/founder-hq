"use client";

import { useState } from "react";

// The Rules section on Daily. Reading the rules is the everyday use, so each rule's Edit and
// Delete stay out of sight until Edit rules is pressed (CSS shows them while data-editing is set).
export function RulesShell({ hasRules, children }: { hasRules: boolean; children: React.ReactNode }) {
  const [editing, setEditing] = useState(false);
  return (
    <section aria-labelledby="rules-h" className="drules" data-editing={editing ? "" : undefined}>
      <div className="drules-head">
        <h2 id="rules-h">Rules</h2>
        {hasRules && (
          <button type="button" className="btn btn-small" aria-pressed={editing} onClick={() => setEditing(!editing)}>
            Edit rules
          </button>
        )}
      </div>
      {children}
    </section>
  );
}
