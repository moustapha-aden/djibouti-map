import type { Metadata } from "next";

import { LoginForm } from "@/components/auth/LoginForm";
import { APP_NAME } from "@/config/app";

export const metadata: Metadata = {
  title: `Connexion · ${APP_NAME}`,
  // Staff page: not meant to be indexed by search engines.
  robots: { index: false, follow: false },
};

export default function LoginPage() {
  return <LoginForm />;
}
