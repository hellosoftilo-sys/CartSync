import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { ProfileForm } from "../../../components/module/core/profile/ProfileForm";
import { SIGNIN_ROUTE } from "../../../lib/auth-utils";
import { getSessionUser } from "../../../services/core/auth.service";
import { getMyProfile } from "../../../services/core/user.service";

function ProfileFormSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="max-w-2xl animate-pulse space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="space-y-2">
        <div className="h-5 w-40 rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-4 w-72 rounded bg-slate-100 dark:bg-slate-800/70" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="h-16 rounded-lg bg-slate-100 dark:bg-slate-800/70" />
        <div className="h-16 rounded-lg bg-slate-100 dark:bg-slate-800/70" />
        <div className="h-16 rounded-lg bg-slate-100 dark:bg-slate-800/70" />
        <div className="h-16 rounded-lg bg-slate-100 dark:bg-slate-800/70" />
      </div>
      <div className="h-16 rounded-lg bg-slate-100 dark:bg-slate-800/70" />
      <div className="flex justify-end pt-2">
        <div className="h-10 w-32 rounded-lg bg-slate-200 dark:bg-slate-800" />
      </div>
    </div>
  );
}

async function ProfileContent() {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    redirect(SIGNIN_ROUTE);
  }

  const profileRes = await getMyProfile();
  const profileUser =
    profileRes.success && profileRes.data ? profileRes.data : sessionUser;

  return <ProfileForm initialUser={profileUser} />;
}

export default function MyProfilePage() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          My Profile
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Manage your personal account details.
        </p>
      </div>

      <Suspense fallback={<ProfileFormSkeleton />}>
        <ProfileContent />
      </Suspense>
    </div>
  );
}
