import { useEffect, useState } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Drawer } from "@/components/ui/Drawer.tsx";
import { Button } from "@/components/ui/Button.tsx";
import { Input, Textarea } from "@/components/ui/Input.tsx";
import { Field } from "@/components/ui/Field.tsx";
import { FormAlert } from "@/components/ui/FormAlert.tsx";
import { Select, SelectOption } from "@/components/ui/Select.tsx";
import { Checkbox } from "@/components/ui/Checkbox.tsx";
import { TechnicianPicker } from "@/components/TechnicianPicker.tsx";
import { applyServerFieldErrors } from "@/lib/form-errors.ts";
import {
  useCreateProjectWorkOrder,
  useUpdateProjectWorkOrder,
  WORK_ORDER_PRIORITIES,
  WORK_ORDER_STATUSES,
  type ProjectWorkOrder,
} from "@/api/project-work-orders.ts";
import { useWorkTypes } from "@/api/work-types.ts";
import { ApiError } from "@/api/client.ts";

const NO_TYPE = "__none__";

const baseSchema = z.object({
  title: z.string().trim().min(1, "Title is required"),
  description: z.string().optional(),
  workTypeId: z.string(),
  priority: z.enum(WORK_ORDER_PRIORITIES),
  status: z.enum(WORK_ORDER_STATUSES),
  scheduleStart: z.string().min(1, "Schedule start date is required"),
  scheduleEnd: z.string().min(1, "Schedule end date is required"),
  billable: z.boolean(),
  notes: z.string().optional(),
  technicianIds: z.array(z.string()),
});

const schema = baseSchema.refine(
  (data) => {
    if (data.scheduleStart && data.scheduleEnd) {
      return data.scheduleStart <= data.scheduleEnd;
    }
    return true;
  },
  {
    message: "Schedule end date must be on or after start date",
    path: ["scheduleEnd"],
  },
);
type FormValues = z.infer<typeof schema>;

const DEFAULTS: FormValues = {
  title: "",
  description: "",
  workTypeId: NO_TYPE,
  priority: "medium",
  status: "open",
  scheduleStart: "",
  scheduleEnd: "",
  billable: false,
  notes: "",
  technicianIds: [],
};

export function WorkOrderDrawer({
  open,
  onOpenChange,
  projectId,
  workOrder,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  workOrder?: ProjectWorkOrder | null;
}) {
  const { data: workTypes } = useWorkTypes();
  const createWorkOrder = useCreateProjectWorkOrder(projectId);
  const updateWorkOrder = useUpdateProjectWorkOrder(projectId, workOrder?.id ?? "");
  const isEditing = !!workOrder;

  const [formError, setFormError] = useState<string | null>(null);

  const { register, handleSubmit, reset, control, setError, formState } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: DEFAULTS,
  });

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    reset(
      workOrder
        ? {
            title: workOrder.title,
            description: workOrder.description ?? "",
            workTypeId: workOrder.workTypeId ?? NO_TYPE,
            priority: workOrder.priority,
            status: workOrder.status,
            scheduleStart: workOrder.scheduleStart,
            scheduleEnd: workOrder.scheduleEnd,
            billable: workOrder.billable,
            notes: workOrder.notes ?? "",
            technicianIds: workOrder.technicians.map((t) => t.id),
          }
        : DEFAULTS,
    );
  }, [open, workOrder, reset]);

  const isPending = createWorkOrder.isPending || updateWorkOrder.isPending;

  const onSubmit = async (values: FormValues) => {
    const payload = { ...values, workTypeId: values.workTypeId === NO_TYPE ? undefined : values.workTypeId };
    setFormError(null);
    try {
      if (isEditing) {
        await updateWorkOrder.mutateAsync(payload);
        toast.success("Work order updated");
      } else {
        await createWorkOrder.mutateAsync(payload);
        toast.success("Work order created");
      }
      onOpenChange(false);
    } catch (err) {
      const serverMessages = applyServerFieldErrors(err, Object.keys(baseSchema.shape), setError);
      if (serverMessages) {
        setFormError(serverMessages.join("; "));
      } else {
        toast.error(err instanceof ApiError ? err.message : "Something went wrong");
      }
    }
  };

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title={isEditing ? workOrder!.number : "New Work Order"}
      subtitle={isEditing ? "The number is assigned by the system." : "A number will be assigned automatically."}
      width="460px"
      dirty={formState.isDirty}
      footer={({ requestClose }) => (
        <>
          <Button variant="ghost" onClick={requestClose} disabled={isPending}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleSubmit(onSubmit)} disabled={isPending}>
            {isPending ? "Saving…" : isEditing ? "Save" : "Create"}
          </Button>
        </>
      )}
    >
      <form className="space-y-5" onSubmit={handleSubmit(onSubmit)}>
        <FormAlert message={formError} />
        <Field label="Title" required error={formState.errors.title?.message}>
          <Input autoFocus {...register("title")} />
        </Field>

        <Field label="Work Type">
          <Controller
            control={control}
            name="workTypeId"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange} placeholder="None">
                <SelectOption value={NO_TYPE}>None</SelectOption>
                {(workTypes ?? []).map((wt) => (
                  <SelectOption key={wt.id} value={wt.id}>
                    {wt.name}
                  </SelectOption>
                ))}
              </Select>
            )}
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Priority">
            <Controller
              control={control}
              name="priority"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  {WORK_ORDER_PRIORITIES.map((p) => (
                    <SelectOption key={p} value={p}>
                      {p}
                    </SelectOption>
                  ))}
                </Select>
              )}
            />
          </Field>
          <Field label="Status">
            <Controller
              control={control}
              name="status"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  {WORK_ORDER_STATUSES.map((s) => (
                    <SelectOption key={s} value={s}>
                      {s.replace(/_/g, " ")}
                    </SelectOption>
                  ))}
                </Select>
              )}
            />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Schedule Start" required error={formState.errors.scheduleStart?.message}>
            <Input type="date" {...register("scheduleStart")} />
          </Field>
          <Field label="Schedule End" required error={formState.errors.scheduleEnd?.message}>
            <Input type="date" {...register("scheduleEnd")} />
          </Field>
        </div>

        <Controller
          control={control}
          name="billable"
          render={({ field }) => (
            <label className="flex items-center gap-2.5 text-sm font-medium text-ink">
              <Checkbox checked={field.value} onCheckedChange={field.onChange} />
              Billable
            </label>
          )}
        />

        <Field label="Notes">
          <Textarea rows={2} {...register("notes")} />
        </Field>

        <Field label="Technicians">
          <Controller control={control} name="technicianIds" render={({ field }) => <TechnicianPicker value={field.value} onChange={field.onChange} />} />
        </Field>
      </form>
    </Drawer>
  );
}
