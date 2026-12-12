import {
  loginStaff,
  selectActiveBranch,
  listEmployees,
  createEmployee,
  updateEmployee,
  changeOwnOrEmployeePassword,
  adminResetUserPassword,
  deleteEmployee,
} from "./services/authService";
import {
  registerBusiness,
  listBusinesses,
  getBusiness,
  getBusinessPublic,
  updateBusiness,
  updateBusinessAIConfig,
  toggleBusiness,
  deleteBusiness,
  uploadBusinessLogo,
  getBusinessHours,
  saveBusinessHours,
  listHolidays,
  addHoliday,
  updateHoliday,
  deleteHoliday,
  listBranches,
  getBranch,
  createBranch,
  updateBranch,
  toggleBranch,
  deleteBranch,
  getBranchConfig,
  updateBranchConfig,
  getBranchScanConfig,
  updateBranchScanConfig,
  getBranchFolio,
  updateBranchFolio,
  listAgencies,
  getAgency,
  createAgency,
  updateAgency,
  deleteAgency,
  createAgencyAdmin,
  assignBusinessToAgency,
  listAgencyBusinesses,
} from "./services/tenantService";
import {
  listRoles,
  listServices,
  getService,
  createService,
  updateService,
  deleteService,
  listCategories,
  getCategory,
  createCategory,
  updateCategory,
  deleteCategory,
  listItems,
  getItem,
  createItem,
  updateItem,
  deleteItem,
  listDetailCollection,
  createDetailItem,
  updateDetailItem,
  deleteDetailItem,
} from "./services/catalogService";
import {
  listClientTypes,
  createClientType,
  deleteClientType,
  listClients,
  getClient,
  createClient,
  updateClient,
  deleteClient,
  resendClientWelcomeEmail,
  listClientDiscounts,
  addClientDiscount,
  deleteClientDiscount,
  loginClientPortal,
  getClientPortalMe,
  getClientPortalOrders,
  getClientPortalDiscounts,
  getClientPortalMessages,
  markClientMessageRead,
  changeClientPortalPassword,
} from "./services/clientService";
import {
  createOrder,
  listOrders,
  getOrderStats,
  getOrder,
  getOrderByFolio,
  updateOrderStatus,
  moveOrderToAssemblyByFolio,
  scanGarmentTicket,
  assignOrderCarousel,
  addOrderPayment,
  deliverOrder,
} from "./services/orderService";
import {
  listCashRegisters,
  createCashRegister,
  getActiveShift,
  openCashShift,
  getCashCutPreview,
  closeShiftAndCreateCashCut,
  listCashCuts,
} from "./services/cashShiftService";
import {
  listExpenses,
  createExpense,
  updateExpense,
  deleteExpense,
  getExpensesSummary,
  listPromotions,
  createPromotion,
  updatePromotion,
  deletePromotion,
  listScopedCollection,
  upsertScopedDoc,
  getTriggerChannelConfig,
  saveTriggerChannelConfig,
  sendPushCampaign,
  reportProfitability,
  reportSummary,
  reportDailyTrend,
  reportTopItems,
  reportByBranch,
  reportAlerts,
  reportOverview,
  reportReceivable,
  reportClientsDetail,
  reportDiscounts,
  reportClientBehavior,
} from "./services/financeService";
import {
  getBusinessAIBriefing,
  sendStuckOrdersReminders,
  askBusinessAICopilot,
  draftPromotionWithAI,
  askClientPortalAI,
} from "./services/aiService";
import { removeDoc } from "./helpers";

const API_BASES = [
  import.meta.env.VITE_API_URL || "http://127.0.0.1:5000",
  "http://127.0.0.1:5000",
  "http://localhost:5000",
  "http://127.0.0.1:8000",
  "http://localhost:8000",
  "undefined",
];

const RELATIVE_API_PREFIXES = [
  "/api/v1/",
  "/api/v2/",
  "/auth/",
  "/admins/",
  "/register_business",
  "/businesses",
  "/branches",
  "/agencies",
  "/roles",
  "/employees",
  "/services",
  "/categories",
  "/items",
  "/colors",
  "/prints",
  "/defects",
  "/clients",
  "/client-types",
  "/client-auth/",
  "/client-portal/",
  "/orders",
  "/cash-",
  "/expenses",
  "/promotions",
  "/whatsapp-templates",
  "/email-templates",
  "/trigger-channel-config",
  "/date-campaigns",
  "/reports/",
  "/ai/",
];

function shouldInterceptUrl(rawUrl) {
  const str = String(rawUrl || "");
  if (
    str.startsWith("/api/send-welcome-email") ||
    str.includes("/api/send-welcome-email") ||
    str.startsWith("/api/ai-assistant") ||
    str.includes("/api/ai-assistant") ||
    str.includes("googleapis.com") ||
    str.includes("firebaseio.com") ||
    str.includes("gstatic.com") ||
    str.includes("google.com")
  ) {
    return false;
  }
  for (const base of API_BASES) {
    if (base && str.startsWith(base)) return true;
  }
  for (const pref of RELATIVE_API_PREFIXES) {
    if (str.startsWith(pref)) return true;
  }
  return false;
}

function parseRoute(rawUrl) {
  let str = String(rawUrl || "");
  for (const base of API_BASES) {
    if (base && str.startsWith(base)) {
      str = str.slice(base.length);
      break;
    }
  }
  if (!str.startsWith("/")) str = `/${str}`;
  const [pathnameRaw, qsRaw = ""] = str.split("?");
  let path = pathnameRaw.replace(/^\/api\/v[12]/, "");
  if (path.length > 1 && path.endsWith("/")) {
    path = path.slice(0, -1);
  }
  const query = Object.fromEntries(new URLSearchParams(qsRaw).entries());
  return { path, query };
}

export async function dispatchApiRequest(methodRaw, rawUrl, bodyPayload = null) {
  const method = String(methodRaw || "GET").toUpperCase();
  const { path, query } = parseRoute(rawUrl);
  let body = bodyPayload;
  if (typeof body === "string" && body.trim().length > 0) {
    try {
      body = JSON.parse(body);
    } catch {
      // keep raw
    }
  }

  let m;

  // --- AUTH ---
  if (path === "/auth/login" && method === "POST") return loginStaff(body || {});
  if (path === "/auth/select-branch" && method === "POST") return selectActiveBranch(body || {});
  if (path === "/roles" && method === "GET") return listRoles();

  // --- EMPLOYEES ---
  if (path === "/employees" && method === "GET") {
    return listEmployees({
      include_inactive: query.include_inactive === "true" || query.include_inactive === "1",
      branch_id: query.branch_id,
    });
  }
  if (path === "/employees" && method === "POST") return createEmployee(body || {});
  if (path === "/employees/change-password" && (method === "PUT" || method === "POST")) {
    return changeOwnOrEmployeePassword(body || {});
  }
  if ((m = path.match(/^\/admins\/([^/]+)\/password$/)) && (method === "PUT" || method === "PATCH" || method === "POST")) {
    return adminResetUserPassword(m[1], body || {});
  }
  if ((m = path.match(/^\/employees\/([^/]+)\/password$/)) && (method === "PUT" || method === "PATCH")) {
    return adminResetUserPassword(m[1], body || {});
  }
  if ((m = path.match(/^\/employees\/([^/]+)\/resend-credentials$/)) && method === "POST") {
    return { message: "Credenciales verificadas." };
  }
  if ((m = path.match(/^\/employees\/([^/]+)$/)) && (method === "PUT" || method === "PATCH")) {
    return updateEmployee(m[1], body || {});
  }
  if ((m = path.match(/^\/employees\/([^/]+)$/)) && method === "DELETE") {
    return deleteEmployee(m[1]);
  }

  // --- AGENCIES ---
  if (path === "/agencies" && method === "GET") return listAgencies();
  if (path === "/agencies" && method === "POST") return createAgency(body || {});
  if ((m = path.match(/^\/agencies\/([^/]+)\/create-admin$/)) && method === "POST") {
    return createAgencyAdmin(m[1], body || {});
  }
  if ((m = path.match(/^\/agencies\/([^/]+)\/assign-business$/)) && method === "POST") {
    return assignBusinessToAgency(m[1], body || {});
  }
  if ((m = path.match(/^\/agencies\/([^/]+)\/businesses$/)) && method === "GET") {
    return listAgencyBusinesses(m[1]);
  }
  if ((m = path.match(/^\/agencies\/([^/]+)$/)) && method === "GET") return getAgency(m[1]);
  if ((m = path.match(/^\/agencies\/([^/]+)$/)) && (method === "PUT" || method === "PATCH")) {
    return updateAgency(m[1], body || {});
  }
  if ((m = path.match(/^\/agencies\/([^/]+)$/)) && method === "DELETE") return deleteAgency(m[1]);

  // --- BUSINESSES & BRANCHES ---
  if ((path === "/register_business" || (path === "/businesses" && method === "POST")) && method === "POST") {
    return registerBusiness(body || {});
  }
  if (path === "/businesses" && method === "GET") return listBusinesses();
  if ((m = path.match(/^\/businesses\/([^/]+)\/public$/)) && method === "GET") return getBusinessPublic(m[1]);
  if ((m = path.match(/^\/businesses\/([^/]+)\/manifest\.json$/)) && method === "GET") {
    const pub = await getBusinessPublic(m[1]);
    return {
      name: pub.name,
      short_name: pub.name,
      start_url: `/#/client-portal?c=${pub.id}`,
      display: "standalone",
      theme_color: pub.portal_primary_color || "#0096c7",
      background_color: pub.portal_bg_color || "#ffffff",
    };
  }
  if ((m = path.match(/^\/businesses\/([^/]+)\/logo$/)) && method === "POST") {
    return uploadBusinessLogo(m[1], body);
  }
  if ((m = path.match(/^\/businesses\/([^/]+)\/toggle$/)) && (method === "PUT" || method === "PATCH")) {
    return toggleBusiness(m[1]);
  }
  if ((m = path.match(/^\/businesses\/([^/]+)\/ai-config$/)) && (method === "PUT" || method === "PATCH" || method === "POST")) {
    return updateBusinessAIConfig(m[1], body || {});
  }
  if ((m = path.match(/^\/businesses\/([^/]+)\/config$/))) {
    if (method === "GET") return getBusiness(m[1]);
    return updateBusiness(m[1], body || {});
  }
  if ((m = path.match(/^\/businesses\/([^/]+)\/branches$/))) {
    if (method === "GET") return listBranches(m[1]);
    if (method === "POST") return createBranch(m[1], body || {});
  }
  if ((m = path.match(/^\/businesses\/([^/]+)\/hours$/))) {
    if (method === "GET") return getBusinessHours(m[1]);
    return saveBusinessHours(m[1], body || {});
  }
  if ((m = path.match(/^\/businesses\/([^/]+)\/holidays$/))) {
    if (method === "GET") return listHolidays(m[1]);
    if (method === "POST") return addHoliday(m[1], body || {});
  }
  if ((m = path.match(/^\/businesses\/([^/]+)\/holidays\/([^/]+)$/))) {
    if (method === "PUT" || method === "PATCH") return updateHoliday(m[1], m[2], body || {});
    if (method === "DELETE") return deleteHoliday(m[1], m[2]);
  }
  if ((m = path.match(/^\/businesses\/([^/]+)\/clients$/)) && method === "GET") {
    return listClients({ businessId: m[1] });
  }
  if ((m = path.match(/^\/businesses\/([^/]+)\/push-campaign$/)) && method === "POST") {
    return sendPushCampaign(m[1], body || {});
  }
  if ((m = path.match(/^\/businesses\/([^/]+)$/))) {
    if (method === "GET") return getBusiness(m[1]);
    if (method === "PUT" || method === "PATCH") return updateBusiness(m[1], body || {});
    if (method === "DELETE") return deleteBusiness(m[1]);
  }

  if (path === "/branches" && method === "POST") return createBranch(body || {});
  if ((m = path.match(/^\/branches\/business\/([^/]+)$/)) && method === "POST") {
    return createBranch(m[1], body || {});
  }
  if ((m = path.match(/^\/branches\/([^/]+)\/config$/))) {
    if (method === "GET") return getBranchConfig(m[1]);
    return updateBranchConfig(m[1], body || {});
  }
  if ((m = path.match(/^\/branches\/([^/]+)\/scan-config$/))) {
    if (method === "GET") return getBranchScanConfig(m[1]);
    return updateBranchScanConfig(m[1], body || {});
  }
  if ((m = path.match(/^\/branches\/([^/]+)\/folio$/))) {
    if (method === "GET") return getBranchFolio(m[1]);
    return updateBranchFolio(m[1], body || {});
  }
  if ((m = path.match(/^\/branches\/([^/]+)\/toggle$/))) return toggleBranch(m[1]);
  if ((m = path.match(/^\/branches\/([^/]+)$/))) {
    if (method === "GET") return getBranch(m[1]);
    if (method === "PUT" || method === "PATCH") return updateBranch(m[1], body || {});
    if (method === "DELETE") return deleteBranch(m[1]);
  }

  // --- CATALOG ---
  if (path === "/services") {
    if (method === "GET") return listServices();
    if (method === "POST") return createService(body || {});
  }
  if ((m = path.match(/^\/services\/([^/]+)\/categories$/))) {
    if (method === "GET") return listCategories(m[1]);
    if (method === "POST") return createCategory(m[1], body || {});
  }
  if ((m = path.match(/^\/services\/([^/]+)$/))) {
    if (method === "GET") return getService(m[1]);
    if (method === "PUT" || method === "PATCH") return updateService(m[1], body || {});
    if (method === "DELETE") return deleteService(m[1]);
  }

  if (path === "/categories") {
    if (method === "GET") return listCategories(query.service_id);
    if (method === "POST") return createCategory(body?.service_id, body || {});
  }
  if ((m = path.match(/^\/categories\/([^/]+)\/items$/))) {
    if (method === "GET") return listItems({ categoryId: m[1], branchId: query.branch_id });
    if (method === "POST") return createItem(m[1], body || {});
  }
  if ((m = path.match(/^\/categories\/([^/]+)$/))) {
    if (method === "GET") return getCategory(m[1]);
    if (method === "PUT" || method === "PATCH") return updateCategory(m[1], body || {});
    if (method === "DELETE") return deleteCategory(m[1]);
  }

  if (path === "/items") {
    if (method === "GET") return listItems({ categoryId: query.category_id, branchId: query.branch_id });
    if (method === "POST") return createItem(body?.category_id, body || {});
  }
  if ((m = path.match(/^\/items\/([^/]+)$/))) {
    if (method === "GET") return getItem(m[1]);
    if (method === "PUT" || method === "PATCH") return updateItem(m[1], body || {});
    if (method === "DELETE") return deleteItem(m[1]);
  }

  for (const col of ["colors", "prints", "defects"]) {
    if (path === `/${col}`) {
      if (method === "GET") return listDetailCollection(col);
      if (method === "POST") return createDetailItem(col, body || {});
    }
    const re = new RegExp(`^/${col}/([^/]+)$`);
    if ((m = path.match(re))) {
      if (method === "PUT" || method === "PATCH") return updateDetailItem(col, m[1], body || {});
      if (method === "DELETE") return deleteDetailItem(col, m[1]);
    }
  }

  // --- CLIENTS & PORTAL ---
  if (path === "/client-types") {
    if (method === "GET") return listClientTypes();
    if (method === "POST") return createClientType(body || {});
  }
  if ((m = path.match(/^\/client-types\/([^/]+)$/)) && method === "DELETE") {
    return deleteClientType(m[1]);
  }
  if (path === "/clients") {
    if (method === "GET") return listClients({ search: query.search });
    if (method === "POST") return createClient(body || {});
  }
  if ((m = path.match(/^\/clients\/([^/]+)\/resend-welcome$/)) && method === "POST") {
    return resendClientWelcomeEmail(m[1]);
  }
  if ((m = path.match(/^\/clients\/([^/]+)\/discounts$/))) {
    if (method === "GET") return listClientDiscounts(m[1]);
    if (method === "POST") return addClientDiscount(m[1], body || {});
  }
  if ((m = path.match(/^\/clients\/([^/]+)\/discounts\/([^/]+)$/)) && method === "DELETE") {
    return deleteClientDiscount(m[1], m[2]);
  }
  if ((m = path.match(/^\/clients\/([^/]+)$/))) {
    if (method === "GET") return getClient(m[1]);
    if (method === "PUT" || method === "PATCH") return updateClient(m[1], body || {});
    if (method === "DELETE") return deleteClient(m[1]);
  }

  if (path === "/client-auth/login" && method === "POST") return loginClientPortal(body || {});
  if (path === "/client-portal/me" && method === "GET") return getClientPortalMe();
  if (path === "/client-portal/orders" && method === "GET") return getClientPortalOrders();
  if (path === "/client-portal/discounts" && method === "GET") return getClientPortalDiscounts();
  if (path === "/client-portal/messages" && method === "GET") return getClientPortalMessages();
  if ((m = path.match(/^\/client-portal\/messages\/([^/]+)\/read$/))) return markClientMessageRead(m[1]);
  if (path === "/client-portal/change-password") return changeClientPortalPassword(body || {});
  if (path === "/client-portal/notifications/public-key") return { public_key: "" };
  if (path === "/client-portal/notifications/subscribe") return { ok: true };

  // --- ORDERS & PRODUCTION ---
  if (path === "/orders" && method === "POST") return createOrder(body || {});
  if (path === "/orders" && method === "GET") {
    return listOrders({
      branch_id: query.branch_id,
      client_id: query.client_id,
      status: query.status,
    });
  }
  if (path === "/orders/stats" && method === "GET") {
    return getOrderStats({ branch_id: query.branch_id });
  }
  if (path === "/orders/to-assembly" && method === "POST") {
    return moveOrderToAssemblyByFolio(body || {});
  }
  if ((m = path.match(/^\/orders\/by-folio\/(.+)$/)) && method === "GET") {
    return getOrderByFolio(m[1]);
  }
  if ((m = path.match(/^\/orders\/([^/]+)\/status$/))) {
    return updateOrderStatus(m[1], body || {});
  }
  if ((m = path.match(/^\/orders\/([^/]+)\/payments$/)) && method === "POST") {
    return addOrderPayment(m[1], body || {});
  }
  if ((m = path.match(/^\/orders\/([^/]+)\/scan-garment$/)) && method === "POST") {
    return scanGarmentTicket(m[1], body || {});
  }
  if ((m = path.match(/^\/orders\/([^/]+)\/assign-carousel$/)) && method === "POST") {
    return assignOrderCarousel(m[1], body || {});
  }
  if ((m = path.match(/^\/orders\/([^/]+)\/deliver$/)) && method === "POST") {
    return deliverOrder(m[1], body || {});
  }
  if ((m = path.match(/^\/orders\/([^/]+)$/))) {
    if (method === "GET") return getOrder(m[1]);
    if (method === "PATCH" || method === "PUT") return updateOrderStatus(m[1], body || {});
    if (method === "DELETE") return updateOrderStatus(m[1], { status: "Cancelado" });
  }

  // --- CASH REGISTERS, SHIFTS & CUTS ---
  if (path === "/cash-registers") {
    if (method === "GET") return listCashRegisters(query.branch_id);
    if (method === "POST") return createCashRegister(body || {});
  }
  if (path === "/cash-shifts/active" && method === "GET") {
    return getActiveShift(query.branch_id);
  }
  if (path === "/cash-shifts/open" && method === "POST") {
    return openCashShift(body || {});
  }
  if (path === "/cash-cuts/preview" && method === "GET") {
    return getCashCutPreview({ branch_id: query.branch_id, shift_id: query.shift_id });
  }
  if (path === "/cash-cuts") {
    if (method === "GET") {
      return listCashCuts({ branch_id: query.branch_id, limit: query.limit, offset: query.offset });
    }
    if (method === "POST") {
      return closeShiftAndCreateCashCut(body || {});
    }
  }

  // --- EXPENSES ---
  if (path === "/expenses") {
    if (method === "GET") return listExpenses(query);
    if (method === "POST") return createExpense(body || {});
  }
  if ((m = path.match(/^\/expenses\/([^/]+)$/))) {
    if (method === "PUT" || method === "PATCH") return updateExpense(m[1], body || {});
    if (method === "DELETE") return deleteExpense(m[1]);
  }

  // --- PROMOTIONS & MARKETING TEMPLATES ---
  if (path === "/promotions") {
    if (method === "GET") return listPromotions({ active_only: query.active_only === "1" || query.active_only === "true" });
    if (method === "POST") return createPromotion(body || {});
  }
  if ((m = path.match(/^\/promotions\/([^/]+)$/))) {
    if (method === "PUT" || method === "PATCH") return updatePromotion(m[1], body || {});
    if (method === "DELETE") return deletePromotion(m[1]);
  }

  if (path === "/trigger-channel-config") {
    if (method === "GET") return getTriggerChannelConfig();
    if (method === "POST" || method === "PUT") return saveTriggerChannelConfig(body || {});
  }

  for (const [routeBase, colName] of [
    ["whatsapp-templates", "whatsapp_templates"],
    ["email-templates", "email_templates"],
    ["date-campaigns", "date_campaigns"],
  ]) {
    if (path === `/${routeBase}`) {
      if (method === "GET") return listScopedCollection(colName);
      if (method === "POST" || method === "PUT") return upsertScopedDoc(colName, null, body || {});
    }
    const re = new RegExp(`^/${routeBase}/([^/]+)$`);
    if ((m = path.match(re))) {
      if (method === "PUT" || method === "PATCH") return upsertScopedDoc(colName, m[1], body || {});
      if (method === "DELETE") {
        await removeDoc(colName, m[1]);
        return { ok: true };
      }
    }
  }

  // --- REPORTS ---
  if (path === "/reports/expenses-summary") return getExpensesSummary(query);
  if (path === "/reports/profitability") return reportProfitability(query);
  if (path === "/reports/summary") return reportSummary(query);
  if (path === "/reports/daily-trend") return reportDailyTrend(query);
  if (path === "/reports/top-items") return reportTopItems(query);
  if (path === "/reports/by-branch") return reportByBranch(query);
  if (path === "/reports/alerts") return reportAlerts(query);
  if (path === "/reports/overview") return reportOverview(query);
  if (path === "/reports/receivable") return reportReceivable(query);
  if (path === "/reports/clients-detail") return reportClientsDetail(query);
  if (path === "/reports/discounts") return reportDiscounts(query);
  if (path === "/reports/client-behavior") return reportClientBehavior();

  // --- ZENTRO AI ---
  if (path === "/ai/business-briefing" && method === "GET") return getBusinessAIBriefing(query);
  if (path === "/ai/remind-stuck-orders" && method === "POST") return sendStuckOrdersReminders(body || {});
  if (path === "/ai/business-chat" && method === "POST") return askBusinessAICopilot(body || {});
  if (path === "/ai/draft-promo" && method === "POST") return draftPromotionWithAI(body || {});
  if (path === "/client-portal/ai-chat" && method === "POST") return askClientPortalAI(body || {});

  throw new Error(`Ruta no implementada en Firebase Bridge: ${method} ${path}`);
}

export function installFirebaseApiBridge() {
  if (typeof window === "undefined") return;

  // Always point to the latest dispatcher across Vite HMR reloads
  window.__ZENTRO_DISPATCH__ = dispatchApiRequest;

  if (window.__ZENTRO_BRIDGE_INSTALLED__) return;
  window.__ZENTRO_BRIDGE_INSTALLED__ = true;
  window.__ZENTRO_NATIVE_FETCH__ = window.fetch.bind(window);

  window.fetch = async (input, init = {}) => {
    const rawUrl =
      typeof input === "string"
        ? input
        : input instanceof URL
        ? input.href
        : input?.url || "";
    if (!shouldInterceptUrl(rawUrl)) {
      return window.__ZENTRO_NATIVE_FETCH__(input, init);
    }

    const method = init.method || (typeof input === "object" && input?.method) || "GET";
    const body = init.body ?? null;

    try {
      const dispatcher = window.__ZENTRO_DISPATCH__ || dispatchApiRequest;
      const result = await dispatcher(method, rawUrl, body);
      const status = method.toUpperCase() === "POST" ? 201 : 200;
      return new Response(JSON.stringify(result ?? {}), {
        status,
        headers: { "Content-Type": "application/json" },
      });
    } catch (err) {
      const msg = err?.message || "Error en operación de Firebase";
      return new Response(JSON.stringify({ detail: msg, message: msg, error: msg }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }
  };
}
