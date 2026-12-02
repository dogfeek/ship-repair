// Minimal subset of ems-backend's /auth/me response shape -- only the
// fields this app actually reads (id, for createdBy/display). The real
// response carries the full core.users row; a narrower type here is safe
// since nothing beyond these fields is ever accessed.
export type User = {
  id: string;
  username?: string;
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  department?: string | null;
  profile?: string | null;
  isActive: boolean;
};
