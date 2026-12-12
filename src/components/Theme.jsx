import React, { createContext, useState } from "react";
import { createTheme, ThemeProvider as MuiThemeProvider } from "@mui/material/styles";

export const createCustomTheme = (primaryColor = "#0F172A", bgColor = "#F8FAFC") => {
  const cleanPrimary =
    !primaryColor || String(primaryColor).toLowerCase() === "#0096c7"
      ? "#0F172A"
      : primaryColor;
  const cleanBg =
    !bgColor || String(bgColor).toUpperCase() === "#ECECEC"
      ? "#F8FAFC"
      : bgColor;

  return createTheme({
    palette: {
      primary: { main: cleanPrimary },
      secondary: { main: "#4F46E5" },
      success: { main: "#15803D", contrastText: "#ffffff" },
      background: { default: cleanBg, paper: "#ffffff" },
    },
    typography: {
      fontFamily: ["Crimson Pro", "Roboto", '"Helvetica Neue"', "Arial", "sans-serif"].join(","),
      h4: { fontWeight: 700, color: "#0F172A" },
      subtitle1: { fontWeight: 600, color: "#0F172A" },
      body1: { fontSize: "0.95rem", color: "#334155" },
    },
    components: {
      MuiButton: {
        styleOverrides: {
          root: { textTransform: "none", borderRadius: 8, boxShadow: "none", fontWeight: 600 },
          containedPrimary: { boxShadow: "0 4px 10px rgba(15, 23, 42, 0.18)" },
        },
      },
      MuiPaper: { styleOverrides: { root: { borderRadius: 12 } } },
      MuiTextField: { styleOverrides: { root: { borderRadius: 8 } } },
    },
  });
};

export const CustomThemeContext = createContext();

export function CustomThemeProvider({ children }) {
  const [themeConfig, setThemeConfig] = useState({ primary: "#0F172A", bg: "#F8FAFC" });

  const theme = createCustomTheme(themeConfig.primary, themeConfig.bg);

  return (
    <CustomThemeContext.Provider value={{ themeConfig, setThemeConfig }}>
      <MuiThemeProvider theme={theme}>
        {children}
      </MuiThemeProvider>
    </CustomThemeContext.Provider>
  );
}

export default createCustomTheme();
