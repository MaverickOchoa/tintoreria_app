export const BRAND = {
  name: "Zentro Cleaner",
  tagline: "Tintorería & Lavandería Profesional",
  color: "#0096c7",
  colorDark: "#007ba6",
  verticals: {
    laundry: {
      name: "Zentro Cleaner",
      tagline: "Tintorería & Lavandería Profesional",
      color: "#0096c7",
      colorDark: "#007ba6",
    },
  },
  footer: "Powered by Zentro Cleaner",
  year: new Date().getFullYear(),
};

export function getVerticalBrand() {
  return BRAND.verticals.laundry;
}
