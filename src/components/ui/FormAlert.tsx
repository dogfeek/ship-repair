// One form-level error banner. Field errors still render under their own
// inputs; this catches server messages that can't be tied to one field
// (unique-constraint text, cross-field rules) so nothing is silently lost.
export function FormAlert({ message }: { message?: string | null }) {
  if (!message) return null;

  return (
    <p
      role="alert"
      className="rounded-(--radius-md) border border-danger/30 bg-danger-tint px-3 py-2.5 text-[13px] leading-relaxed text-danger"
    >
      {message}
    </p>
  );
}
