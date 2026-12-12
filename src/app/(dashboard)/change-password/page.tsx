import React from "react";
import { redirect } from "next/navigation";
import { ChangePasswordForm } from "../../../components/module/core/profile/ChangePasswordForm";
import { SIGNIN_ROUTE, mustForcePasswordChange } from "../../../lib/auth-utils";
import { getSessionUser } from "../../../services/core/auth.service";

export default async function ChangePasswordPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect(SIGNIN_ROUTE);
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          Security & Password
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Keep your account secure by using a unique password.
        </p>
      </div>

      <ChangePasswordForm
        userRole={user.role}
        isForcedChange={mustForcePasswordChange(user)}
      />
    </div>
  );
}
