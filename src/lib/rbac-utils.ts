import type { ICustomRole, IPermission } from "../types/rbac.types";

/**
 * Extracts normalized permission IDs from a role regardless of whether the
 * backend returns `{ permission }[]`, `IPermission[]`, `{ permissionId }[]`,
 * or `string[]` (keys or IDs).
 */
export const extractRolePermissionIds = (
  role: ICustomRole | null | undefined,
  allPermissions: IPermission[] = []
): Set<string> => {
  const result = new Set<string>();
  if (!role?.permissions || !Array.isArray(role.permissions)) {
    return result;
  }

  const keyToId = new Map<string, string>();
  const validIds = new Set<string>();
  for (const perm of allPermissions) {
    validIds.add(perm.id);
    keyToId.set(perm.key, perm.id);
  }

  const addValue = (value: string | undefined | null) => {
    if (!value) return;
    if (validIds.has(value)) {
      result.add(value);
    } else if (keyToId.has(value)) {
      result.add(keyToId.get(value)!);
    } else {
      result.add(value);
    }
  };

  for (const entry of role.permissions) {
    if (!entry) continue;

    if (typeof entry === "string") {
      addValue(entry);
      continue;
    }

    if (typeof entry === "object") {
      const record = entry as {
        id?: string;
        key?: string;
        permissionId?: string;
        permissionKey?: string;
        permission?: { id?: string; key?: string } | null;
      };

      if (record.permission) {
        if (record.permission.id) {
          addValue(record.permission.id);
        } else if (record.permission.key) {
          addValue(record.permission.key);
        }
        continue;
      }

      if (record.permissionId) {
        addValue(record.permissionId);
      } else if (record.id) {
        addValue(record.id);
      } else if (record.permissionKey) {
        addValue(record.permissionKey);
      } else if (record.key) {
        addValue(record.key);
      }
    }
  }

  return result;
};
