import { SignIn, SignUp } from "@clerk/react";
import Logo from "../components/layout/Logo";

export default function AuthPage({ mode }: { mode: "sign-in" | "sign-up" }) {
  return (
    <div className="flex min-h-screen flex-col items-center bg-paper px-4 py-10">
      <Logo className="mb-10" />
      {mode === "sign-in" ? (
        <SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" fallbackRedirectUrl="/dashboard" />
      ) : (
        <SignUp routing="path" path="/sign-up" signInUrl="/sign-in" fallbackRedirectUrl="/dashboard" />
      )}
    </div>
  );
}
