import { http } from "./http";

export const getRoles = async () => {
  const { data } = await http.get("/roles");
  return Array.isArray(data) ? data : data?.roles || [];
};

export const getBranches = async (businessId) => {
  if (!businessId) {
    throw new Error("ID de negocio es requerido para obtener las sucursales.");
  }
  const { data } = await http.get(`/businesses/${businessId}/branches`);
  return Array.isArray(data) ? data : data?.branches || [];
};

export const createEmployee = async (employeeData) => {
  const { data } = await http.post("/employees", employeeData);
  return data;
};

export default http;
