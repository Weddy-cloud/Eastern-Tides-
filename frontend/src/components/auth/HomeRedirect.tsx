import { Navigate } from "react-router-dom";
import { STAFF_HOME, isStaff, useRole } from "../../hooks/useCurrentUser";
import { PageSpinner } from "../ui/Spinner";

/** Post-sign-in landing: lecturers and admins go to the lecturer portal, students to their dashboard. */
export default function HomeRedirect() {
  const { role, settled } = useRole();
  if (!role && !settled) return <PageSpinner />;
  return <Navigate to={isStaff({ role }) ? STAFF_HOME : "/dashboard"} replace />;
}
