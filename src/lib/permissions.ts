// Central RBAC permission constants matching ems-backend @RequirePermission codes.
// Keeping permission codes centralized makes adding future office departments
// straightforward without scattering magic strings across components.

export const PERMISSIONS = {
  PROJECTS_READ: "projects.read",
  PROJECTS_CREATE: "projects.create",
  PROJECTS_UPDATE: "projects.update",
  PROJECTS_DELETE: "projects.delete",

  WORK_ORDERS_READ: "work_orders.read",
  WORK_ORDERS_CREATE: "work_orders.create",
  WORK_ORDERS_UPDATE: "work_orders.update",
  WORK_ORDERS_DELETE: "work_orders.delete",

  WORK_ASSIGNMENTS_READ: "work_assignments.read",
  WORK_ASSIGNMENTS_CREATE: "work_assignments.create",
  WORK_ASSIGNMENTS_UPDATE: "work_assignments.update",
  WORK_ASSIGNMENTS_DELETE: "work_assignments.delete",

  CRM_READ: "crm.read",
  CRM_CREATE: "crm.create",
  CRM_UPDATE: "crm.update",
  CRM_DELETE: "crm.delete",

  INVENTORY_READ: "inventory.read",
  INVENTORY_CREATE: "inventory.create",
  INVENTORY_UPDATE: "inventory.update",
  INVENTORY_DELETE: "inventory.delete",
  REQUISITIONS_READ: "requisitions.read",
  REQUISITIONS_CREATE: "requisitions.create",

  TEAM_MEMBERS_READ: "team_members.read",
  TEAM_MEMBERS_CREATE: "team_members.create",
  TEAM_MEMBERS_UPDATE: "team_members.update",
  TEAM_MEMBERS_DELETE: "team_members.delete",

  TECHNICIAN_REPORTS_READ: "technician_reports.read",
  TECHNICIAN_REPORTS_CREATE: "technician_reports.create",
  TECHNICIAN_REPORTS_UPDATE: "technician_reports.update",
  TECHNICIAN_REPORTS_APPROVE: "technician_reports.approve",
  TECHNICIAN_REPORTS_DELETE: "technician_reports.delete",

  LEAVE_READ: "leave.read",
  SALES_READ: "sales.read",

  USER_ACCESS_READ: "user_access.read",
} as const;

// Any user holding at least one of these grants is considered an Office /
// Supervisory user allowed into the Ship Repair Office Portal. Field-only
// technicians (who only hold read + self-service report create/check-in) are
// directed to the Technician Mobile App instead.
export const OFFICE_PORTAL_PERMISSIONS: readonly string[] = [
  PERMISSIONS.PROJECTS_CREATE,
  PERMISSIONS.PROJECTS_UPDATE,
  PERMISSIONS.WORK_ORDERS_CREATE,
  PERMISSIONS.WORK_ORDERS_UPDATE,
  PERMISSIONS.WORK_ASSIGNMENTS_CREATE,
  PERMISSIONS.WORK_ASSIGNMENTS_UPDATE,
  PERMISSIONS.CRM_READ,
  PERMISSIONS.INVENTORY_CREATE,
  PERMISSIONS.TECHNICIAN_REPORTS_UPDATE,
  PERMISSIONS.TEAM_MEMBERS_CREATE,
  PERMISSIONS.USER_ACCESS_READ,
];

export function hasAnyPermission(userPerms: readonly string[], required: readonly string[]): boolean {
  if (required.length === 0) return true;
  return required.some((code) => userPerms.includes(code));
}

export function canAccessOfficePortal(userPerms: readonly string[], roles: readonly string[]): boolean {
  const isOwnerOrAdmin = roles.some((r) => {
    const lower = r.toLowerCase();
    return lower === "owner" || lower === "admin";
  });
  if (isOwnerOrAdmin) return true;
  return hasAnyPermission(userPerms, OFFICE_PORTAL_PERMISSIONS);
}

const TECH_ALLOWED_OFFICE_WRITE_PERMS: readonly string[] = [
  PERMISSIONS.PROJECTS_CREATE,
  PERMISSIONS.PROJECTS_UPDATE,
  PERMISSIONS.WORK_ORDERS_CREATE,
  PERMISSIONS.WORK_ORDERS_UPDATE,
  PERMISSIONS.WORK_ASSIGNMENTS_CREATE,
  PERMISSIONS.WORK_ASSIGNMENTS_UPDATE,
  PERMISSIONS.TECHNICIAN_REPORTS_UPDATE,
  PERMISSIONS.TECHNICIAN_REPORTS_APPROVE,
  PERMISSIONS.TEAM_MEMBERS_CREATE,
  PERMISSIONS.TEAM_MEMBERS_UPDATE,
];

/**
 * True when the signed-in user holds only the Technician role without any office
 * create/update/approve privileges. These users may still view their own schedule
 * (/technicians) and field reports (/reports), while office-only pages stay hidden.
 */
export function isTechnicianOnlyUser(userPerms: readonly string[], roles: readonly string[]): boolean {
  const normalizedRoles = roles.map((r) => r.trim().toLowerCase()).filter(Boolean);
  if (normalizedRoles.length === 0) return false;
  const hasTechnicianRole = normalizedRoles.includes("technician");
  const hasNonTechnicianRole = normalizedRoles.some((r) => r !== "technician");
  if (!hasTechnicianRole || hasNonTechnicianRole) return false;
  return !hasAnyPermission(userPerms, TECH_ALLOWED_OFFICE_WRITE_PERMS);
}
