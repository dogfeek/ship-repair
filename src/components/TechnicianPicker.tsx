import { useMemo, useState } from "react";
import { X } from "lucide-react";
import { Input } from "@/components/ui/Input.tsx";
import { useTeamMembers, type TeamMember } from "@/api/team-members.ts";

// Bare search + chips control, no trigger/collapse of its own -- the
// caller decides whether to render it directly (inside a form) or inside
// a Popover's content (the inline, few-clicks edit from a table cell).
export function TechnicianPicker({
  value,
  onChange,
  disabled,
}: {
  value: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
}) {
  const { data: teamMembers, isLoading, isError, refetch } = useTeamMembers();
  const [query, setQuery] = useState("");

  const eligible = useMemo(() => (teamMembers ?? []).filter((m) => m.isActive && m.isTechnician), [teamMembers]);
  const byId = useMemo(() => new Map((teamMembers ?? []).map((m) => [m.id, m])), [teamMembers]);
  const selected = value
    .map((id) => byId.get(id))
    .filter((m): m is NonNullable<typeof m> => Boolean(m));

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pool = q ? eligible.filter((m) => m.name.toLowerCase().includes(q)) : eligible;
    return pool.filter((m) => !value.includes(m.id)).slice(0, 30);
  }, [eligible, query, value]);

  return (
    <div className="space-y-2">
      <Input placeholder="Search technicians…" value={query} onChange={(e) => setQuery(e.target.value)} disabled={disabled} />

      <div className="max-h-36 overflow-y-auto rounded-(--radius-md) border border-line">
        {isLoading ? (
          <p className="px-3 py-2 text-[13px] text-ink-faint">Loading…</p>
        ) : isError ? (
          <p className="px-3 py-2 text-[13px] text-danger">
            Couldn't load technicians.{" "}
            <button type="button" onClick={() => refetch()} className="font-semibold underline">
              Retry
            </button>
          </p>
        ) : results.length === 0 ? (
          <p className="px-3 py-2 text-[13px] text-ink-faint">{eligible.length === 0 ? "No active technicians found." : "No matches."}</p>
        ) : (
          results.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onChange([...value, m.id])}
              disabled={disabled}
              className="flex w-full items-center px-3 py-1.5 text-left text-[13px] text-ink hover:bg-chrome disabled:cursor-not-allowed disabled:opacity-50"
            >
              {m.name}
            </button>
          ))
        )}
      </div>

      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selected.map((m) => (
            <span key={m.id} className="inline-flex items-center gap-1 rounded-(--radius-sm) bg-accent-tint px-2 py-1 text-[12px] font-medium text-accent">
              {m.name}
              <button type="button" onClick={() => onChange(value.filter((id) => id !== m.id))} aria-label={`Remove ${m.name}`} disabled={disabled} className="disabled:cursor-not-allowed disabled:opacity-50">
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
