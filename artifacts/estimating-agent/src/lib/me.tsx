import { createContext, useContext } from "react";
import type { Me } from "@workspace/api-client-react";

const MeContext = createContext<Me>({ email: "", name: "", role: "viewer" });
export const MeProvider = MeContext.Provider;
/** The signed-in user. The server records this name, whatever a form submits. */
export const useMe = () => useContext(MeContext);
