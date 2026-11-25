import { Popover, PopoverTrigger, PopoverPanel } from "@/components/ui/Popover.tsx";
import { TechnicianPicker } from "@/components/TechnicianPicker.tsx";
import { useUpdateProjectWorkOrder, type ProjectWorkOrder } from "@/api/project-work-orders.ts";
import { toast } from "sonner";
import { ApiError } from "@/api/client.ts";
import { Plus } from "lucide-react";

// Inline, immediate-save technician editing from the work-order table --
// no drawer, no separate "save" step. Answers the brief's "manage its
// work orders and technicians with few clicks" directly.
export function TechnicianCell({ projectId, workOrder }: { projectId: string; workOrder: ProjectWorkOrder }) {
  const update = useUpdateProjectWorkOrder(projectId, workOrder.id);

  const apply = async (technicianIds: string[]) => {
    try {
      await update.mutateAsync({ technicianIds });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to update technicians");
    }
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={update.isPending}
          className="flex items-center gap-1 rounded-(--radius-sm) px-1.5 py-1 -mx-1.5 hover:bg-chrome disabled:cursor-not-allowed disabled:opacity-60"
        >
          {workOrder.technicians.length === 0 ? (
            <span className="inline-flex items-center gap-1 text-[13px] text-ink-faint">
              <Plus className="h-3 w-3" />
              Assign
            </span>
          ) : (
            <span className="text-[13px] text-ink">{workOrder.technicians.map((t) => t.name).join(", ")}</span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverPanel className="w-72" align="start">
        <TechnicianPicker value={workOrder.technicians.map((t) => t.id)} onChange={apply} disabled={update.isPending} />
      </PopoverPanel>
    </Popover>
  );
}
