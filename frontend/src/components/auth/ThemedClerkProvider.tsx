import { ClerkProvider } from "@clerk/react";
import { useMemo, type ReactNode } from "react";
import { useTheme } from "../../hooks/useTheme";

// Clerk derives hover and border shades from these, so they must be concrete colours, not CSS variables.
const PALETTES = {
  light: {
    colorPrimary: "#0e4d4a",
    colorPrimaryForeground: "#ffffff",
    colorBackground: "#ffffff",
    colorForeground: "#16181d",
    colorMutedForeground: "#6b707a",
    colorInput: "#ffffff",
    colorInputForeground: "#16181d",
    colorNeutral: "#16181d",
    colorDanger: "#b3261e",
  },
  dark: {
    colorPrimary: "#5cbfb4",
    colorPrimaryForeground: "#0c1413",
    colorBackground: "#181b1e",
    colorForeground: "#ecebe6",
    colorMutedForeground: "#9197a0",
    colorInput: "#111315",
    colorInputForeground: "#ecebe6",
    colorNeutral: "#ecebe6",
    colorDanger: "#f2837a",
  },
} as const;

export default function ThemedClerkProvider({ publishableKey, children }: { publishableKey: string; children: ReactNode }) {
  const { resolved } = useTheme();
  const appearance = useMemo(
    () => ({
      variables: { ...PALETTES[resolved], fontFamily: '"IBM Plex Sans", ui-sans-serif, system-ui, sans-serif', borderRadius: "5px" },
    }),
    [resolved],
  );
  return (
    <ClerkProvider publishableKey={publishableKey} afterSignOutUrl="/" appearance={appearance}>
      {children}
    </ClerkProvider>
  );
}
