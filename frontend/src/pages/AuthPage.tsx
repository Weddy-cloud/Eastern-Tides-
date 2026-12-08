import { SignIn, SignUp } from "@clerk/react";
import Logo from "../components/layout/Logo";
import ThemeToggle from "../components/layout/ThemeToggle";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

export default function AuthPage({ mode }: { mode: "sign-in" | "sign-up" }) {
  useDocumentTitle(mode === "sign-in" ? "Sign in" : "Create account");
  return (
    <div className="flex min-h-screen flex-col items-center bg-paper px-4 py-10">
      <div className="mb-10 flex w-full max-w-md items-center justify-between">
        <Logo />
        <ThemeToggle />
      </div>
      {mode === "sign-in" ? (
        <SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" fallbackRedirectUrl="/home" />
      ) : (
        <SignUp routing="path" path="/sign-up" signInUrl="/sign-in" fallbackRedirectUrl="/home" />
      )}
    </div>
  );
}
