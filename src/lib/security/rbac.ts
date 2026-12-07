import type { IdeaStatus, RoleSlug } from "@/types/database";

export function canViewIdea(
  role: RoleSlug,
  userId: string,
  ideaCreatedBy: string,
  adminsCanViewAll: boolean,
): boolean {
  if (role === "developer" || role === "super_admin") return true;
  if (role === "admin") {
    return adminsCanViewAll || userId === ideaCreatedBy;
  }
  return false;
}

export function canEditIdea(
  role: RoleSlug,
  userId: string,
  ideaCreatedBy: string,
  currentStatus: IdeaStatus,
): boolean {
  if (role === "super_admin") return true;
  return userId === ideaCreatedBy && currentStatus === "submitted";
}

export function canDeleteIdea(
  role: RoleSlug,
  userId: string,
  ideaCreatedBy: string,
  currentStatus: IdeaStatus,
): boolean {
  if (role === "super_admin") return true;
  return userId === ideaCreatedBy && currentStatus === "submitted";
}

export function canManageWorkflow(role: RoleSlug): boolean {
  return role === "developer" || role === "super_admin";
}

export function canDeleteMessage(
  role: RoleSlug,
  userId: string,
  senderId: string,
): boolean {
  if (role === "super_admin") return true;
  return userId === senderId;
}

export function canManageAdmin(role: RoleSlug): boolean {
  return role === "super_admin";
}
