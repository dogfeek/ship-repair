import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { ApiError } from "@/api/client.ts";

/**
 * NestJS ValidationPipe sends 400s as one or more strings that start with the
 * DTO property they refer to ("name should not be empty", "code must be an
 * integer number"). Map those onto react-hook-form fields so the error lands
 * under the right input.
 *
 * Returns every server message (matched or not) so the caller can also show a
 * form-level summary -- a matched field that doesn't render its own error slot
 * would otherwise swallow the message. Returns null when the error isn't a
 * validation failure (e.g. 500/403), so the caller keeps its toast path.
 */
export function applyServerFieldErrors<T extends FieldValues>(
  error: unknown,
  fieldNames: readonly string[],
  setError: UseFormSetError<T>,
): string[] | null {
  if (!(error instanceof ApiError) || error.statusCode !== 400) return null;

  for (const message of error.messages) {
    const lower = message.toLowerCase();
    const field = fieldNames.find((name) => {
      const key = name.toLowerCase();
      return (
        lower.startsWith(`${key} `) ||
        lower.startsWith(`property ${key} `) ||
        lower.includes(`"${key}"`) ||
        lower.includes(`'${key}'`)
      );
    });

    if (field) setError(field as Path<T>, { type: "server", message });
  }

  return error.messages;
}
