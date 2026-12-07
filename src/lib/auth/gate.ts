export interface GateCheckInput {
  is_active: boolean;
  deleted_at: string | null;
  must_change_password: boolean;
}

export type GateResult =
  | { ok: true }
  | { ok: false; code: string; status: number; message: string };

const PASSWORD_CHANGE_EXEMPT_PATHS = [
  "/profile",
  "/api/profile/password",
  "/api/auth/me",
  "/api/auth/logout",
];

const PASSWORD_CHANGE_EXEMPT_PREFIXES = ["/api/avatars/"];

export function evaluateUserGate(
  user: GateCheckInput,
  options?: { pathname?: string; allowForcePasswordChange?: boolean },
): GateResult {
  if (!user.is_active || user.deleted_at !== null) {
    return {
      ok: false,
      code: "ACCOUNT_SUSPENDED",
      status: 403,
      message: "บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อ Super Admin",
    };
  }

  if (user.must_change_password) {
    const pathname = options?.pathname ?? "";
    const exempt =
      options?.allowForcePasswordChange === true ||
      PASSWORD_CHANGE_EXEMPT_PATHS.some(
        (prefix) => pathname === prefix || pathname.startsWith(`${prefix}?`),
      ) ||
      PASSWORD_CHANGE_EXEMPT_PREFIXES.some((prefix) =>
        pathname.startsWith(prefix),
      );
    if (!exempt) {
      return {
        ok: false,
        code: "PASSWORD_CHANGE_REQUIRED",
        status: 403,
        message: "กรุณาเปลี่ยนรหัสผ่านชั่วคราวก่อนใช้งานระบบ",
      };
    }
  }

  return { ok: true };
}
