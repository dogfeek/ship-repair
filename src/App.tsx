import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "@/components/AppShell.tsx";
import { RequireAuth } from "@/components/auth/RequireAuth.tsx";
import LoginPage from "@/pages/LoginPage.tsx";
import VesselsPage from "@/pages/VesselsPage.tsx";
import VesselDetailPage from "@/pages/VesselDetailPage.tsx";
import ProjectDetailPage from "@/pages/ProjectDetailPage.tsx";
import WorkOrderDetailPage from "@/pages/WorkOrderDetailPage.tsx";
import ClientsPage from "@/pages/ClientsPage.tsx";
import TechniciansPage from "@/pages/TechniciansPage.tsx";
import WorkTypesPage from "@/pages/WorkTypesPage.tsx";
import NotFoundPage from "@/pages/NotFoundPage.tsx";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/vessels" replace />} />
        <Route path="/login" element={<LoginPage />} />

        <Route
          element={
            <RequireAuth>
              <AppShell />
            </RequireAuth>
          }
        >
          <Route path="vessels" element={<VesselsPage />} />
          <Route path="vessels/:vesselId" element={<VesselDetailPage />} />
          <Route path="vessels/:vesselId/projects/:projectId" element={<ProjectDetailPage />} />
          <Route
            path="vessels/:vesselId/projects/:projectId/work-orders/:workOrderId"
            element={<WorkOrderDetailPage />}
          />
          <Route path="clients" element={<ClientsPage />} />
          <Route path="technicians" element={<TechniciansPage />} />
          <Route path="settings" element={<WorkTypesPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
