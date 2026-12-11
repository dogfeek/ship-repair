import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, ApiError } from "./client.ts";
import { useCurrentUser } from "@/contexts/current-user.tsx";

function isEndpointNotMounted(err: unknown): boolean {
  return err instanceof ApiError && (err.statusCode === 404 || err.statusCode === 405);
}

export type TechnicianSkill = {
  name: string;
  level: "expert" | "advanced" | "intermediate";
};

export type TechnicianProfile = {
  employeeCode?: string;
  roleTitle?: { th?: string; en?: string };
  specialization?: { th?: string; en?: string };
  skills?: string[];
  phone?: string;
  email?: string;
  yearsOfExperience?: number;
  certifications?: string[];
  workingHours?: string;
};

export type TeamMember = {
  id: string;
  name: string;
  nickname?: string | null;
  fullName?: string | null;
  employeeCode?: string | number | null;
  phone?: string | null;
  email?: string | null;
  photoUrl?: string | null;
  isActive: boolean;
  isTechnician: boolean;
  profile?: TechnicianProfile;
};

const TEAM_MEMBERS_KEY = ["team-members"] as const;

function normalizeProfile(value: unknown, member: Record<string, unknown>): TechnicianProfile | undefined {
  const profile = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const read = (...keys: string[]) => {
    for (const key of keys) {
      const candidate = profile[key] ?? member[key];
      if ((typeof candidate === "string" && candidate.trim()) || typeof candidate === "number") {
        return String(candidate).trim();
      }
    }
    return undefined;
  };
  const readLocalized = (field: string, thKeys: string[], enKeys: string[]) => {
    const nested = profile[field] && typeof profile[field] === "object"
      ? (profile[field] as Record<string, unknown>)
      : {};
    const th = [nested.th, ...thKeys.map((key) => member[key])].find(
      (item): item is string => typeof item === "string" && item.trim().length > 0,
    );
    const en = [nested.en, ...enKeys.map((key) => member[key])].find(
      (item): item is string => typeof item === "string" && item.trim().length > 0,
    );
    return th || en ? { ...(th && { th: th.trim() }), ...(en && { en: en.trim() }) } : undefined;
  };
  const skillsValue = profile.skills ?? member.skills;
  const certificationsValue = profile.certifications ?? member.certifications;
  const yearsValue = profile.yearsOfExperience ?? member.yearsOfExperience ?? member.years_of_experience;
  const years = Number(yearsValue);
  const skills = Array.isArray(skillsValue)
    ? skillsValue.filter((item): item is string => typeof item === "string" && item.trim().length > 0).map((item) => item.trim())
    : undefined;
  const certifications = Array.isArray(certificationsValue)
    ? certificationsValue
        .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
        .map((item) => item.trim())
    : undefined;
  const result: TechnicianProfile = {
    employeeCode: read("employeeCode", "employee_code"),
    roleTitle: readLocalized("roleTitle", ["roleTitleTh", "role_title_th"], ["roleTitleEn", "role_title_en"]),
    specialization: readLocalized(
      "specialization",
      ["specializationTh", "specialization_th"],
      ["specializationEn", "specialization_en"],
    ),
    ...(skills?.length && { skills }),
    phone: read("phone"),
    email: read("email"),
    ...(Number.isFinite(years) && yearsValue !== null && yearsValue !== undefined && String(yearsValue).trim() !== "" && {
      yearsOfExperience: years,
    }),
    ...(certifications?.length && { certifications }),
    workingHours: read("workingHours", "working_hours"),
  };
  return Object.values(result).some((item) => item !== undefined) ? result : undefined;
}

function getNestedProfileSources(raw: Record<string, unknown>): Record<string, unknown>[] {
  const sources: Record<string, unknown>[] = [raw];
  for (const nestedKey of [
    "userProfile",
    "user_profile",
    "employee",
    "profile",
    "technicianProfile",
    "technician_profile",
  ]) {
    const nested = raw[nestedKey];
    if (nested && typeof nested === "object") {
      sources.push(nested as Record<string, unknown>);
    }
  }
  return sources;
}

function readFirstNonEmpty(sources: Record<string, unknown>[], keys: string[]): string {
  for (const src of sources) {
    for (const key of keys) {
      const candidate = src[key];
      if (typeof candidate === "string" && candidate.trim()) {
        return candidate.trim();
      }
    }
  }
  return "";
}

function normalizeTeamMember(value: unknown): TeamMember | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const id = String(raw.id ?? "").trim();
  if (!id) return null;

  const sources = getNestedProfileSources(raw);
  const nickname = readFirstNonEmpty(sources, ["nickname", "nickName", "nick_name"]);
  const firstName = readFirstNonEmpty(sources, ["firstName", "first_name"]);
  const lastName = readFirstNonEmpty(sources, ["lastName", "last_name"]);
  const firstLast = [firstName, lastName].filter(Boolean).join(" ");

  const username = String(raw.username ?? "").trim();
  const rawName = String(raw.name ?? raw.fullName ?? raw.full_name ?? "").trim();
  const isRawNameSameAsUsername =
    Boolean(rawName) && Boolean(username) && rawName.toLowerCase() === username.toLowerCase();

  const distinctRawName = !isRawNameSameAsUsername ? rawName : "";
  const fullName = firstLast || distinctRawName || rawName || "";

  const name =
    nickname ||
    distinctRawName ||
    firstLast ||
    rawName ||
    username ||
    String(raw.email ?? "").trim() ||
    `#${String(raw.employeeCode ?? raw.employee_code ?? id.slice(0, 6))}`;
  return {
    ...(raw as unknown as TeamMember),
    id,
    name,
    nickname: nickname || null,
    fullName: fullName || null,
    employeeCode: (raw.employeeCode ?? raw.employee_code ?? null) as string | number | null,
    phone: typeof raw.phone === "string" ? raw.phone : null,
    email: typeof raw.email === "string" ? raw.email : null,
    photoUrl: typeof raw.profile === "string" && raw.profile.trim() ? raw.profile.trim() : null,
    isActive: typeof raw.isActive === "boolean" ? raw.isActive : typeof raw.is_active === "boolean" ? raw.is_active : true,
    isTechnician:
      typeof raw.isTechnician === "boolean"
        ? raw.isTechnician
        : typeof raw.is_technician === "boolean"
          ? raw.is_technician
          : true,
    profile: normalizeProfile(raw.profile ?? raw.technicianProfile ?? raw.technician_profile, raw),
  };
}

export type CreateTechnicianInput = {
  name: string;
  username: string;
  password: string;
  employeeCode?: number;
  department?: string;
  phone?: string;
  email?: string;
  roleId?: string;
};

export function useTeamMembers(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: TEAM_MEMBERS_KEY,
    queryFn: async () => {
      const response = await apiClient.get<unknown>("/team-members");
      const body = response && typeof response === "object" ? (response as Record<string, unknown>) : {};
      const serverList = Array.isArray(response)
        ? response
        : [body.data, body.items, body.teamMembers, body.team_members].find(Array.isArray);
      if (!Array.isArray(serverList)) throw new Error("Team members API returned an invalid response.");
      return serverList
        .map(normalizeTeamMember)
        .filter((m): m is TeamMember => m !== null);
    },
    enabled: options?.enabled ?? true,
  });
}

export function useTechnicians(options?: { enabled?: boolean }) {
  const query = useTeamMembers(options);
  const technicians = (query.data ?? []).filter((m) => m.isTechnician);
  return {
    ...query,
    data: technicians,
  };
}

export function useCreateTechnician() {
  const queryClient = useQueryClient();
  const { currentUserId } = useCurrentUser();
  return useMutation({
    mutationFn: async (input: CreateTechnicianInput) => {
      if (!currentUserId) {
        throw new Error("ไม่พบรหัสผู้ใช้งาน (createdBy) กรุณาเข้าสู่ระบบใหม่");
      }

      let resolvedRoleId = input.roleId;
      if (!resolvedRoleId) {
        const rolesRes = await apiClient.get<unknown>("/settings/roles").catch(() => null);
        const rawData =
          rolesRes && typeof rolesRes === "object"
            ? (rolesRes as Record<string, unknown>).data
            : undefined;
        const roleList = Array.isArray(rolesRes)
          ? rolesRes
          : Array.isArray(rawData)
            ? rawData
            : [];
        const techRole = roleList.find(
          (r): r is Record<string, unknown> =>
            Boolean(r && typeof r === "object" && String((r as Record<string, unknown>).name ?? "").toLowerCase() === "technician"),
        );
        if (techRole?.id) {
          resolvedRoleId = String(techRole.id);
        }
      }

      const corePayload = {
        name: input.name,
        username: input.username,
        password: input.password,
        createdBy: currentUserId,
        ...(input.employeeCode !== undefined ? { employeeCode: input.employeeCode } : {}),
        ...(input.department ? { department: input.department } : {}),
        ...(input.phone ? { phone: input.phone } : {}),
        ...(input.email ? { email: input.email } : {}),
        ...(resolvedRoleId ? { roleId: resolvedRoleId } : {}),
      };
      let createdResponse: unknown;
      try {
        createdResponse = await apiClient.post<unknown>("/team-members", corePayload);
      } catch (err) {
        if (isEndpointNotMounted(err)) {
          throw new Error(
            "ระบบยังไม่รองรับการสร้างช่างใหม่บนเซิร์ฟเวอร์ (POST /team-members 404/405) กรุณาเพิ่มช่างผ่านระบบหลักหรืออัปเดต Backend",
          );
        }
        throw err;
      }

      const body = createdResponse && typeof createdResponse === "object"
        ? (createdResponse as Record<string, unknown>)
        : {};
      const createdRecord = body.data ?? body.teamMember ?? body.team_member ?? createdResponse;
      if (!createdRecord || typeof createdRecord !== "object") return null;
      try {
        return normalizeTeamMember(createdRecord);
      } catch {
        // The POST itself succeeded; invalidate and reload the server list instead of inviting a duplicate retry.
        return null;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TEAM_MEMBERS_KEY });
    },
  });
}
