import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "@/components/AppShell.tsx";
import { ErrorBoundary } from "@/components/ErrorBoundary.tsx";
import { RequireAuth } from "@/components/auth/RequireAuth.tsx";
import { RequirePermission } from "@/components/auth/RequirePermission.tsx";
import { PERMISSIONS } from "@/lib/permissions.ts";
import LoginPage from "@/pages/LoginPage.tsx";
import DashboardPage from "@/pages/DashboardPage.tsx";
import VesselsPage from "@/pages/VesselsPage.tsx";
import VesselDetailPage from "@/pages/VesselDetailPage.tsx";
import ProjectDetailPage from "@/pages/ProjectDetailPage.tsx";
import WorkOrderDetailPage from "@/pages/WorkOrderDetailPage.tsx";
import ClientsPage from "@/pages/ClientsPage.tsx";
import TechniciansPage from "@/pages/TechniciansPage.tsx";
import FieldReportsPage from "@/pages/FieldReportsPage.tsx";
import FieldReportDetailPage from "@/pages/FieldReportDetailPage.tsx";
import WorkTypesPage from "@/pages/WorkTypesPage.tsx";
import NotFoundPage from "@/pages/NotFoundPage.tsx";

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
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
            <Route path="dashboard" element={<DashboardPage />} />
            <Route
              path="vessels"
              element={
                <RequirePermission anyOf={[PERMISSIONS.PROJECTS_READ, PERMISSIONS.WORK_ORDERS_READ]}>
                  <VesselsPage />
                </RequirePermission>
              }
            />
            <Route
              path="vessels/:vesselId"
              element={
                <RequirePermission anyOf={[PERMISSIONS.PROJECTS_READ, PERMISSIONS.WORK_ORDERS_READ]}>
                  <VesselDetailPage />
                </RequirePermission>
              }
            />
            <Route
              path="vessels/:vesselId/projects/:projectId"
              element={
                <RequirePermission anyOf={[PERMISSIONS.PROJECTS_READ, PERMISSIONS.WORK_ORDERS_READ]}>
                  <ProjectDetailPage />
                </RequirePermission>
              }
            />
            <Route
              path="vessels/:vesselId/projects/:projectId/work-orders/:workOrderId"
              element={
                <RequirePermission anyOf={[PERMISSIONS.WORK_ORDERS_READ, PERMISSIONS.PROJECTS_READ]}>
                  <WorkOrderDetailPage />
                </RequirePermission>
              }
            />
            <Route
              path="clients"
              element={
                <RequirePermission anyOf={[PERMISSIONS.CRM_READ]}>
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
      </BrowserRouter>
    </ErrorBoundary>
  );
}
