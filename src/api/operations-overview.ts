import { useMemo } from "react";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { ApiError, apiClient } from "./client.ts";
import { useVessels, type Vessel } from "./vessels.ts";
import { type VesselProject } from "./vessel-projects.ts";
import { normalizeProjectWorkOrder, type ProjectWorkOrder } from "./project-work-orders.ts";
import { useAllDispatches } from "./technician-dispatches.ts";
import { useTeamMembers } from "./team-members.ts";
import {
  findSessionForReport,
  mergeReportAndSessionPhotos,
  useAllWorkSessions,
  type WorkSession,
} from "./work-sessions.ts";
import {
  useProjectTechnicianReports,
  parseTechnicianReportDescription,
  type TechnicianReport,
} from "./project-qc.ts";
import { useCurrentUser } from "@/contexts/current-user.tsx";
import { hasAnyPermission, PERMISSIONS } from "@/lib/permissions.ts";

export type OverviewProject = VesselProject & {
  vesselName: string;
};

export type OverviewWorkOrder = ProjectWorkOrder & {
  vesselId: string;
  vesselName: string;
  projectName: string;
  berthDepartureDate: string | null;
  clientId: string | null;
  clientName: string | null;
};

export type OverviewReport = TechnicianReport & {
  resolvedTechnicianName: string;
  parsed: ReturnType<typeof parseTechnicianReportDescription>;
  matchedWorkOrder?: OverviewWorkOrder;
  matchedSession?: WorkSession;
  jobStatusAtCheckout: string | null;
  currentJobStatus: string | null;
};

export function useOperationsOverview() {
  const queryClient = useQueryClient();
  const { permissions } = useCurrentUser();

  const canReadVessels = hasAnyPermission(permissions, [
    PERMISSIONS.PROJECTS_READ,
    PERMISSIONS.WORK_ORDERS_READ,
  ]);
  const canReadWorkOrders = hasAnyPermission(permissions, [PERMISSIONS.WORK_ORDERS_READ]);
  const canReadDispatches = hasAnyPermission(permissions, [
    PERMISSIONS.WORK_ASSIGNMENTS_READ,
  ]);
  const canReadTechs = hasAnyPermission(permissions, [
    PERMISSIONS.TEAM_MEMBERS_READ,
  ]);
  const canReadReports = hasAnyPermission(permissions, [
    PERMISSIONS.TECHNICIAN_REPORTS_READ,
  ]);
  const canReadWorkSessions = hasAnyPermission(permissions, [
    PERMISSIONS.WORK_ORDERS_READ,
  ]);

  const vesselsQuery = useVessels({ enabled: canReadVessels });
  const vessels: Vessel[] = useMemo(() => vesselsQuery.data ?? [], [vesselsQuery.data]);

  const projectQueries = useQueries({
    queries: vessels.map((v) => ({
      queryKey: ["vessels", v.id, "projects"],
      queryFn: () => apiClient.get<VesselProject[]>(`/vessels/${v.id}/projects`),
      enabled: canReadVessels && !!v.id,
    })),
  });

  const projectDataSig = projectQueries.map((q) => `${q.dataUpdatedAt}:${q.data?.length ?? -1}`).join("|");
  const projects: OverviewProject[] = useMemo(() => {
    const out: OverviewProject[] = [];
    vessels.forEach((v, idx) => {
      const list = projectQueries[idx]?.data;
      if (Array.isArray(list)) {
        for (const p of list) {
          out.push({ ...p, vesselName: v.name });
        }
      }
    });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vessels, projectDataSig]);

  const workOrderQueries = useQueries({
    queries: projects.map((p) => ({
      queryKey: ["projects", p.id, "work-orders"],
      queryFn: async () => {
        const list = await apiClient.get<ProjectWorkOrder[]>(`/projects/${p.id}/work-orders`);
        return Array.isArray(list) ? list.map(normalizeProjectWorkOrder) : [];
      },
      enabled: canReadWorkOrders && !!p.id,
    })),
  });

  const workOrderDataSig = workOrderQueries.map((q) => `${q.dataUpdatedAt}:${q.data?.length ?? -1}`).join("|");
  const workOrders: OverviewWorkOrder[] = useMemo(() => {
    const out: OverviewWorkOrder[] = [];
    projects.forEach((p, idx) => {
      const list = workOrderQueries[idx]?.data;
      if (Array.isArray(list)) {
        for (const wo of list) {
          out.push({
            ...wo,
            technicians: Array.isArray(wo.technicians) ? wo.technicians : [],
            vesselId: p.vesselId,
            vesselName: p.vesselName,
            projectName: p.name,
            berthDepartureDate: p.berthDepartureDate,
            clientId: p.clientId,
            clientName: p.ownerName,
          });
        }
      }
    });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projects, workOrderDataSig]);

  const dispatchesQuery = useAllDispatches({ enabled: canReadDispatches });
  const teamQuery = useTeamMembers({ enabled: canReadTechs });
  const reportsQuery = useProjectTechnicianReports(undefined, undefined, undefined, { enabled: canReadReports });
  const workSessionsQuery = useAllWorkSessions({ enabled: canReadWorkSessions });

  const dispatches = useMemo(() => dispatchesQuery.data ?? [], [dispatchesQuery.data]);
  const teamMembers = useMemo(() => teamQuery.data ?? [], [teamQuery.data]);
  const workSessions = useMemo(() => workSessionsQuery.data ?? [], [workSessionsQuery.data]);

  const reports: OverviewReport[] = useMemo(() => {
    const rawReports = reportsQuery.data ?? [];
    const memberMap = new Map(teamMembers.map((m) => [m.id, m.name]));
    const woById = new Map(workOrders.map((wo) => [wo.id, wo]));
    const woByNumber = new Map(
      workOrders
        .filter((wo) => Boolean(wo.number))
        .map((wo) => [wo.number.toLowerCase(), wo]),
    );
    const woByScheduledJobId = new Map<string, OverviewWorkOrder>();
    const dispatchByScheduledJobId = new Map<string, (typeof dispatches)[number]>();
    for (const d of dispatches) {
      if (d.scheduledJobId) {
        dispatchByScheduledJobId.set(d.scheduledJobId.toLowerCase(), d);
        if (d.workOrderId) {
          const wo = woById.get(d.workOrderId);
          if (wo) woByScheduledJobId.set(d.scheduledJobId.toLowerCase(), wo);
        }
      }
    }
    const sessionById = new Map(workSessions.map((s) => [s.id.toLowerCase(), s]));

    return [...rawReports]
      .sort((a, b) => {
        const tB = new Date(b.createdAt || 0).getTime();
        const tA = new Date(a.createdAt || 0).getTime();
        return (Number.isFinite(tB) ? tB : 0) - (Number.isFinite(tA) ? tA : 0);
      })
      .map((r) => {
        const parsed = parseTechnicianReportDescription(r.workDescription || "");
        const memberName = r.technicianId ? memberMap.get(r.technicianId) : undefined;
        const resolvedTechnicianName =
          memberName ||
          (r.technicianName && r.technicianName !== "ช่างเทคนิค" ? r.technicianName : "Technician");

        const matchedSession =
          (r.workSessionId ? sessionById.get(r.workSessionId.toLowerCase()) : undefined) ??
          findSessionForReport(r, workSessions);
        const effectiveSjId = r.scheduledJobId || matchedSession?.scheduledJobId || undefined;
        const matchedDispatch = effectiveSjId ? dispatchByScheduledJobId.get(effectiveSjId.toLowerCase()) : undefined;

        const jCode = r.jobCode ? r.jobCode.trim().toLowerCase() : "";
        const jCodeWoPrefix = jCode.includes("-") ? jCode.split("-").slice(0, 2).join("-") : jCode;

        const matchedWorkOrder =
          (r.workOrderId ? woById.get(r.workOrderId) : undefined) ||
          (matchedSession?.workOrderId ? woById.get(matchedSession.workOrderId) : undefined) ||
          (r.workOrderId ? woByNumber.get(r.workOrderId.toLowerCase()) : undefined) ||
          (r.workOrderId ? woByScheduledJobId.get(r.workOrderId.toLowerCase()) : undefined) ||
          (effectiveSjId ? woByScheduledJobId.get(effectiveSjId.toLowerCase()) : undefined) ||
          (jCode ? woByNumber.get(jCode) : undefined) ||
          (jCodeWoPrefix ? woByNumber.get(jCodeWoPrefix) : undefined);

        const jobStatusAtCheckout = r.jobStatusAtCheckout || matchedSession?.jobStatusAtCheckout || null;
        const currentJobStatus = matchedDispatch?.status ?? null;

        return {
          ...r,
          photoUrls: mergeReportAndSessionPhotos(r.photoUrls, matchedSession),
          resolvedTechnicianName,
          parsed,
          matchedWorkOrder,
          matchedSession,
          jobStatusAtCheckout,
          currentJobStatus,
        };
      });
  }, [reportsQuery.data, teamMembers, workOrders, dispatches, workSessions]);

  const isLoading =
    vesselsQuery.isLoading ||
    projectQueries.some((q) => q.isLoading) ||
    workOrderQueries.some((q) => q.isLoading) ||
    dispatchesQuery.isLoading ||
    teamQuery.isLoading ||
    workSessionsQuery.isLoading ||
    reportsQuery.isLoading;

  const isFetching =
    vesselsQuery.isFetching ||
    projectQueries.some((q) => q.isFetching) ||
    workOrderQueries.some((q) => q.isFetching) ||
    dispatchesQuery.isFetching ||
    teamQuery.isFetching ||
    workSessionsQuery.isFetching ||
    reportsQuery.isFetching;

  const isNonAuthError = (q: { isError: boolean; error: unknown }) =>
    q.isError && !(q.error instanceof ApiError && q.error.statusCode === 403);

  const isError =
    isNonAuthError(vesselsQuery) ||
    projectQueries.some((q) => isNonAuthError(q)) ||
    workOrderQueries.some((q) => isNonAuthError(q)) ||
    isNonAuthError(dispatchesQuery) ||
    isNonAuthError(teamQuery) ||
    isNonAuthError(workSessionsQuery) ||
    isNonAuthError(reportsQuery);

  const refetchAll = () => {
    void queryClient.invalidateQueries({ queryKey: ["vessels"] });
    void queryClient.invalidateQueries({ queryKey: ["projects"] });
    void queryClient.invalidateQueries({ queryKey: ["technician-dispatches"] });
    void queryClient.invalidateQueries({ queryKey: ["technician-reports"] });
    void queryClient.invalidateQueries({ queryKey: ["work-sessions"] });
    void queryClient.invalidateQueries({ queryKey: ["team-members"] });
  };

  return {
    vessels,
    projects,
    workOrders,
    dispatches,
    teamMembers,
    workSessions,
    reports,
    isLoading,
    isFetching,
    isError,
    isReportsLoading: reportsQuery.isLoading,
    isReportsFetching: reportsQuery.isFetching,
    isReportsError: reportsQuery.isError,
    refetchReports: reportsQuery.refetch,
    refetchAll,
  };
}
