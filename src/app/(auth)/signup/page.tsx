import React from "react";
import { redirect } from "next/navigation";
import { siteConfig } from "../../../config/site.config";
import { SIGNIN_ROUTE } from "../../../lib/auth-utils";
import { SignUpForm } from "./SignUpForm";

export default function SignUpPage() {
  if (!siteConfig.features.allowPublicSignup) {
    redirect(SIGNIN_ROUTE);
  }

  return <SignUpForm />;
}
