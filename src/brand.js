export const BRAND = {
  name: "Zentro Cleaner",
  tagline: "Tintorería & Lavandería Profesional",
  color: "#0F172A",
  colorDark: "#020617",
  accent: "#4F46E5",
  bg: "#F8FAFC",
  verticals: {
    laundry: {
      name: "Zentro Cleaner",
      tagline: "Tintorería & Lavandería Profesional",
      color: "#0F172A",
      colorDark: "#020617",
      accent: "#4F46E5",
      bg: "#F8FAFC",
    },
  },
  footer: "Powered by Zentro Cleaner",
  year: new Date().getFullYear(),
};

export function resolveBrandColor(hex) {
  if (!hex || String(hex).toLowerCase() === "#0096c7") {
    return BRAND.color;
  }
  return hex;
}

export function getVerticalBrand() {
  return BRAND.verticals.laundry;
}
