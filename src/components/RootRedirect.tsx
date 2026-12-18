import { Navigate, useLocation } from "react-router-dom";

/** Root goes to /management but keeps ?fbclid, utm tags and #hash, so Meta ad attribution survives. */
export const RootRedirect = () => {
  const { search, hash } = useLocation();
  return <Navigate to={{ pathname: "/management", search, hash }} replace />;
};
