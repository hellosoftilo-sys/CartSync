import { redirect } from "next/navigation";
import { SIGNIN_ROUTE } from "../../../lib/auth-utils";

export default function LoginAliasPage() {
  redirect(SIGNIN_ROUTE);
}
