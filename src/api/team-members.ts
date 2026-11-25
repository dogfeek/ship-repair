import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "./client.ts";

export type TechnicianSkill = {
  name: string;
  level: "expert" | "advanced" | "intermediate";
};

export type TechnicianProfile = {
  employeeCode: string;
  roleTitle: { th: string; en: string };
  specialization: { th: string; en: string };
  skills: string[];
  phone: string;
  email: string;
  yearsOfExperience: number;
  certifications: string[];
  workingHours: string; // "08:00 - 17:00"
};

export type TeamMember = {
  id: string;
  name: string;
  isActive: boolean;
  isTechnician: boolean;
  profile?: TechnicianProfile;
};

// Known technicians from core.users / hr.team_members
export const TECHNICIAN_METADATA: Record<string, TechnicianProfile> = {
  // M
  "80882333-58a6-492c-8b04-e26d4e8ad3be": {
    employeeCode: "2609261",
    roleTitle: { th: "หัวหน้าช่างเครื่องกลเรือ", en: "Lead Marine Mechanical" },
    specialization: { th: "ระบบขับเคลื่อน & เครื่องยนต์เรือ (Propulsion & Engines)", en: "Propulsion & Marine Engines" },
    skills: ["Shaft Alignment", "Engine Overhaul", "Propeller Seal", "Stern Tube Inspection"],
    phone: "+66 81 445 2819",
    email: "m.technician@cirrus.local",
    yearsOfExperience: 12,
    certifications: ["Marine Engine Class 1", "SKF Shaft Alignment", "Confined Space Entry"],
    workingHours: "08:00 - 17:00",
  },
  // Yu
  "6b08aadd-86ab-42f4-84af-c8c76f382b0f": {
    employeeCode: "2610101",
    roleTitle: { th: "ช่างระบบไฮดรอลิก & หางเสือ", en: "Hydraulics & Steering Specialist" },
    specialization: { th: "ระบบไฮดรอลิกเรือ, หางเสือ และกว้านสมอ", en: "Hydraulics, Steering & Winch Systems" },
    skills: ["Hydraulic Pump Rebuild", "Valve Calibration", "Hose Fabrication", "Cylinder Reseal"],
    phone: "+66 89 223 8810",
    email: "yu.technician@cirrus.local",
    yearsOfExperience: 6,
    certifications: ["Parker Hydraulics Certified", "High Pressure Systems Safety"],
    workingHours: "08:00 - 17:00",
  },
  // Bom V.2
  "1becbc4e-3577-4c25-994d-65be2f6ad328": {
    employeeCode: "26061601",
    roleTitle: { th: "ช่างไฟฟ้า & อิเล็กทรอนิกส์เรือ", en: "Marine Electrical & Automation" },
    specialization: { th: "ระบบไฟกำลัง, สวิตช์บอร์ด & เจนเนอเรเตอร์", en: "Switchboards, Power & Generators" },
    skills: ["Generator Sync", "Insulation Meggering", "PLC Automation", "Navigation Power"],
    phone: "+66 86 554 9912",
    email: "bom.technician@cirrus.local",
    yearsOfExperience: 9,
    certifications: ["Marine Electrical Engineer 2nd Class", "Kohler Marine Generators"],
    workingHours: "08:00 - 17:00",
  },
  // Nii
  "a2dcc816-647a-4192-9f85-1573c559e408": {
    employeeCode: "2610161",
    roleTitle: { th: "ช่างระบบปรับอากาศ & ท่อและวาล์ว", en: "Marine HVAC & Piping Specialist" },
    specialization: { th: "ระบบ Chiller, แอร์เรือ, ระบบท่อน้ำทะเล & ปั๊มสูบถ่าย", en: "Marine HVAC, Cooling & Bilge Pumps" },
    skills: ["Marine Chiller Service", "Pipe Fitting", "Centrifugal Pump Overhaul", "Sea Chest Valves"],
    phone: "+66 84 771 3340",
    email: "nii.technician@cirrus.local",
    yearsOfExperience: 7,
    certifications: ["Refrigerant Handling Certified", "Marine Piping Level 2"],
    workingHours: "08:00 - 17:00",
  },
  // Touch
  "95bed314-8681-40aa-ac53-d37134d2567f": {
    employeeCode: "26060601",
    roleTitle: { th: "ช่างเชื่อมโครงสร้าง & ตัวเรือ", en: "Marine Hull & Coded Welder" },
    specialization: { th: "งานเชื่อมเหล็กและอะลูมิเนียมเรือ (Steel & Aluminum)", en: "Steel & Aluminum Hull Fabrication" },
    skills: ["SMAW/TIG Welding", "Plate Renewal", "Zinc Anode Fitting", "Ultrasonic Prep"],
    phone: "+66 82 334 1188",
    email: "touch@cirrus.local",
    yearsOfExperience: 10,
    certifications: ["AWS Coded Welder", "Hull Thickness Inspection"],
    workingHours: "08:00 - 17:00",
  },
};

const DEFAULT_PROFILE: TechnicianProfile = {
  employeeCode: "2600000",
  roleTitle: { th: "ช่างเทคนิคซ่อมบำรุง", en: "Marine Service Technician" },
  specialization: { th: "งานบริการและซ่อมบำรุงเรือทั่วไป", en: "General Marine Repair & Service" },
  skills: ["Marine Repair", "Preventive Maintenance", "Troubleshooting"],
  phone: "+66 80 000 0000",
  email: "technician@cirrus.local",
  yearsOfExperience: 5,
  certifications: ["Basic Safety Training"],
  workingHours: "08:00 - 17:00",
};

const TEAM_MEMBERS_KEY = ["team-members"] as const;
const CUSTOM_TECHNICIANS_STORAGE_KEY = "ems_custom_technicians_store";

export function getCustomTechnicians(): TeamMember[] {
  try {
    const raw = localStorage.getItem(CUSTOM_TECHNICIANS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveCustomTechnicians(list: TeamMember[]) {
  try {
    localStorage.setItem(CUSTOM_TECHNICIANS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // quota
  }
}

export type CreateTechnicianInput = {
  name: string;
  employeeCode?: string;
  roleTitleTh: string;
  roleTitleEn?: string;
  specializationTh: string;
  specializationEn?: string;
  skills?: string[];
  phone?: string;
  email?: string;
  yearsOfExperience?: number;
};

export function useTeamMembers() {
  return useQuery({
    queryKey: TEAM_MEMBERS_KEY,
    queryFn: async () => {
      let serverList: TeamMember[] = [];
      try {
        serverList = await apiClient.get<TeamMember[]>("/team-members");
      } catch {
        // offline or fallback
      }
      const customList = getCustomTechnicians();
      const combined = [...(serverList ?? []), ...customList];

      return combined.map((m) => {
        const profile = m.profile ?? TECHNICIAN_METADATA[m.id] ?? (m.isTechnician ? DEFAULT_PROFILE : undefined);
        return {
          ...m,
          profile,
        };
      });
    },
  });
}

export function useTechnicians() {
  const query = useTeamMembers();
  const technicians = (query.data ?? []).filter((m) => m.isTechnician);
  return {
    ...query,
    data: technicians,
  };
}

export function useCreateTechnician() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateTechnicianInput) => {
      const customList = getCustomTechnicians();
      const newId = `tech-custom-${Date.now()}`;
      const newTech: TeamMember = {
        id: newId,
        name: input.name,
        isActive: true,
        isTechnician: true,
        profile: {
          employeeCode: input.employeeCode || `2611${Math.floor(100 + Math.random() * 900)}`,
          roleTitle: {
            th: input.roleTitleTh || "ช่างเทคนิคซ่อมเรือ",
            en: input.roleTitleEn || "Marine Repair Technician",
          },
          specialization: {
            th: input.specializationTh || "งานซ่อมบำรุงเรือทั่วไป",
            en: input.specializationEn || "General Marine Service",
          },
          skills: input.skills ?? ["Marine Repair", "Preventive Maintenance"],
          phone: input.phone || "+66 80 000 0000",
          email: input.email || `${input.name.toLowerCase().replace(/\s+/g, "")}@cirrus.local`,
          yearsOfExperience: input.yearsOfExperience ?? 3,
          certifications: ["Basic Safety Training"],
          workingHours: "08:00 - 17:00",
        },
      };

      customList.unshift(newTech);
      saveCustomTechnicians(customList);
      return newTech;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TEAM_MEMBERS_KEY });
    },
  });
}
