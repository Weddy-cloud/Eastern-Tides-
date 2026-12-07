import { RedirectToSignIn, useAuth } from "@clerk/react";
import { Outlet } from "react-router-dom";
import { PageSpinner } from "../ui/Spinner";

export default function ProtectedRoute() {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) return <PageSpinner />;
  if (!isSignedIn) return <RedirectToSignIn />;
  return <Outlet />;
}
