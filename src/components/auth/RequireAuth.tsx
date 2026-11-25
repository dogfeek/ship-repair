import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { Ship } from "lucide-react";
import { useCurrentUser } from "@/contexts/current-user.tsx";

export function RequireAuth({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading } = useCurrentUser();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Ship className="w-8 h-8 text-accent animate-pulse" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}
