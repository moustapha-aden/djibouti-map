import type { Metadata } from "next";

import { LoginLayout } from "@/components/contest/LoginLayout";
import { PhoneLoginForm } from "@/components/contest/PhoneLoginForm";

export const metadata: Metadata = { title: "Connexion" };

export default function ContestLoginPage() {
  return (
    <LoginLayout title="Je m'inscris ou je me connecte" subtitle="Avec ton numéro de téléphone et un code reçu par SMS.">
      <PhoneLoginForm />
    </LoginLayout>
  );
}
