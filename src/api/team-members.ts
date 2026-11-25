// Maps to /team-members -- hr.team_members, the real existing route for
// finding people with the Technician role: GET /team-members returns
// every person with a server-computed `isTechnician` boolean (true iff
// they hold the role named "Technician" -- ems-backend's
// TeamMemberService.attachIsTechnician()). No dedicated "list
// Technicians" endpoint exists beyond this, and none is needed.
//
// claude_prompt.txt ("Technician picker: investigate first") -- root
// cause of "GET /team-members returned 0 active technicians" found by
// reading the real backend entity (team-member.entity.ts): the live
// field is `isActive: boolean` (toJSON() emits exactly that), not
// `status: "active"|"inactive"` -- the `status` field doesn't exist on
// the real response at all, and never has since the "Adapt ems-backend
// to the new core.users schema" round dropped it. ems-frontend's own
// TechnicianMultiSelect filters on `m.status === "active"`, which is
// always false against the real response -- a pre-existing bug in that
// app, inherited here when the picker was first ported, now fixed by
// reading the actual field instead of assuming the old one. Confirmed
// read-only against the live database: of the 5 users holding the
// Technician role, 4 have is_active = true, 1 (Touch) does not --
// GET /team-members, filtered on isTechnician && isActive, now returns
// exactly those 4. No backend change was needed or made.
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "./client.ts";

export type TeamMember = {
  id: string;
  name: string;
  isActive: boolean;
  isTechnician: boolean;
};

const TEAM_MEMBERS_KEY = ["team-members"] as const;

export function useTeamMembers() {
  return useQuery({
    queryKey: TEAM_MEMBERS_KEY,
    queryFn: () => apiClient.get<TeamMember[]>("/team-members"),
  });
}
