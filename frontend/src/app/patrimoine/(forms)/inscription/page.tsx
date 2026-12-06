import type { Metadata } from "next";

import { LoginLayout } from "@/components/contest/LoginLayout";
import { RegistrationForm } from "@/components/contest/RegistrationForm";

export const metadata: Metadata = { title: "Inscription" };

export default function ContestRegistrationPage() {
  return (
    <LoginLayout wide title="Inscription au concours" subtitle="Quelques informations, puis tu pourras choisir ton secteur.">
      <RegistrationForm />
    </LoginLayout>
  );
}
