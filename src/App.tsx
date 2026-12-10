import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "@/components/AppShell.tsx";
import { ErrorBoundary } from "@/components/ErrorBoundary.tsx";
import { RequireAuth } from "@/components/auth/RequireAuth.tsx";
import { RequirePermission } from "@/components/auth/RequirePermission.tsx";
import { PERMISSIONS } from "@/lib/permissions.ts";

const LoginPage = lazy(() => import("@/pages/LoginPage.tsx"));
const DashboardPage = lazy(() => import("@/pages/DashboardPage.tsx"));
const VesselsPage = lazy(() => import("@/pages/VesselsPage.tsx"));
const RequisitionsPage = lazy(() => import("@/pages/RequisitionsPage.tsx"));
const WorkOrderRequisitionsPage = lazy(() => import("@/pages/WorkOrderRequisitionsPage.tsx"));
const VesselDetailPage = lazy(() => import("@/pages/VesselDetailPage.tsx"));
const ProjectDetailPage = lazy(() => import("@/pages/ProjectDetailPage.tsx"));
const WorkOrderDetailPage = lazy(() => import("@/pages/WorkOrderDetailPage.tsx"));
const ClientsPage = lazy(() => import("@/pages/ClientsPage.tsx"));
const TechniciansPage = lazy(() => import("@/pages/TechniciansPage.tsx"));
const FieldReportsPage = lazy(() => import("@/pages/FieldReportsPage.tsx"));
const FieldReportDetailPage = lazy(() => import("@/pages/FieldReportDetailPage.tsx"));
const WorkTypesPage = lazy(() => import("@/pages/WorkTypesPage.tsx"));
const NotFoundPage = lazy(() => import("@/pages/NotFoundPage.tsx"));

function PageLoader() {
  return (
    <div className="flex min-h-[45vh] items-center justify-center p-8">
      <div className="h-7 w-7 animate-spin rounded-full border-2 border-accent border-t-transparent" />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/login" element={<LoginPage />} />

            <Route
              element={
                <RequireAuth>
                  <AppShell />
                </RequireAuth>
              }
            >
              <Route
                path="dashboard"
                element={
                  <RequirePermission anyOf={[]} hideFromTechnicianOnly>
                    <DashboardPage />
                  </RequirePermission>
                }
              />
              <Route
                path="vessels"
                element={
                  <RequirePermission anyOf={[PERMISSIONS.PROJECTS_READ, PERMISSIONS.WORK_ORDERS_READ]} hideFromTechnicianOnly>
                    <VesselsPage />
                  </RequirePermission>
                }
              />
              <Route
                path="vessels/:vesselId"
                element={
                  <RequirePermission anyOf={[PERMISSIONS.PROJECTS_READ, PERMISSIONS.WORK_ORDERS_READ]} hideFromTechnicianOnly>
                    <VesselDetailPage />
                  </RequirePermission>
                }
              />
              <Route
                path="vessels/:vesselId/projects/:projectId"
                element={
                  <RequirePermission anyOf={[PERMISSIONS.PROJECTS_READ, PERMISSIONS.WORK_ORDERS_READ]} hideFromTechnicianOnly>
                    <ProjectDetailPage />
                  </RequirePermission>
                }
              />
              <Route
                path="vessels/:vesselId/projects/:projectId/work-orders/:workOrderId"
                element={
                  <RequirePermission anyOf={[PERMISSIONS.WORK_ORDERS_READ, PERMISSIONS.PROJECTS_READ]} hideFromTechnicianOnly>
                    <WorkOrderDetailPage />
                  </RequirePermission>
                }
              />
              <Route
                path="requisitions"
                element={
                  <RequirePermission
                    anyOf={[PERMISSIONS.REQUISITIONS_READ, PERMISSIONS.INVENTORY_READ, PERMISSIONS.WORK_ORDERS_READ]}
                    hideFromTechnicianOnly
                  >
                    <RequisitionsPage />
                  </RequirePermission>
                }
              />
              <Route
                path="requisitions/:workOrderId"
                element={
                  <RequirePermission
                    anyOf={[PERMISSIONS.REQUISITIONS_READ, PERMISSIONS.INVENTORY_READ, PERMISSIONS.WORK_ORDERS_READ]}
                    hideFromTechnicianOnly
                  >
                    <WorkOrderRequisitionsPage />
                  </RequirePermission>
                }
              />
              <Route
                path="clients"
                element={
                  <RequirePermission anyOf={[PERMISSIONS.CRM_READ]} hideFromTechnicianOnly>
                    <ClientsPage />
                  </RequirePermission>
                }
              />
              <Route
                path="technicians"
                element={
                  <RequirePermission anyOf={[PERMISSIONS.TEAM_MEMBERS_READ]}>
                    <TechniciansPage />
                  </RequirePermission>
                }
              />
              <Route
                path="reports"
                element={
                  <RequirePermission anyOf={[PERMISSIONS.TECHNICIAN_REPORTS_READ]}>
                    <FieldReportsPage />
                  </RequirePermission>
                }
              />
              <Route
                path="reports/:reportId"
                element={
                  <RequirePermission anyOf={[PERMISSIONS.TECHNICIAN_REPORTS_READ]}>
                    <FieldReportDetailPage />
                  </RequirePermission>
                }
              />
              <Route
                path="settings"
                element={
                  <RequirePermission anyOf={[PERMISSIONS.WORK_ORDERS_UPDATE, PERMISSIONS.PROJECTS_UPDATE]}>
                    <WorkTypesPage />
                  </RequirePermission>
                }
              />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
