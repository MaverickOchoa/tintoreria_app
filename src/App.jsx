import { Routes, Route, Navigate } from "react-router-dom";
import ProtectedRoute from "./ProtectedRoute.jsx";
import CssBaseline from "@mui/material/CssBaseline";
import { CustomThemeProvider } from "./components/Theme";
import GlobalStyles from "@mui/material/GlobalStyles";
import Box from "@mui/material/Box";
import InstallPWA from "./components/InstallPWA";

// Public
import Login from "./components/Login.jsx";

// Super Admin & Agencies
import SuperAdminDashboard from "./components/SuperAdminDashboard.jsx";
import ManageAgencies from "./components/ManageAgencies.jsx";
import AgencyAdminDashboard from "./components/AgencyAdminDashboard.jsx";
import ManageBusinesses from "./components/ManageBusinesses.jsx";
import CreateBusiness from "./components/CreateBusiness.jsx";
import EditBusiness from "./components/EditBusiness.jsx";
import ManageServices from "./components/ManageServices";
import CreateService from "./components/CreateService";
import EditService from "./components/EditService";
import ManageCategories from "./components/ManageCategories.jsx";
import ManageDetails from "./components/ManageDetails.jsx";
import CreateCategory from "./components/CreateCategory.jsx";
import EditCategory from "./components/EditCategory.jsx";
import ManageItems from "./components/ManageItems.jsx";
import CreateItem from "./components/CreateItem.jsx";
import EditItem from "./components/EditItem.jsx";
import EditBranchForm from "./components/EditBranchForm";

// Business Admin / Branch Manager / Employee
import BusinessAdminDashboard from "./components/BusinessAdminDashboard.jsx";
import BranchSelector from "./components/BranchSelector";

// Ops pages + Layout
import BusinessAdminLayout from "./components/BusinessAdminLayout";
import ClientsPage from "./components/ClientsPage";
import CreateClient from "./components/CreateClient.jsx";
import EditClient from "./components/EditClient.jsx";
import OrdersPage from "./components/OrdersPage.jsx";
import CreateOrder from "./components/CreateOrder.jsx";
import OrderDetail from "./components/OrderDetail.jsx";

// Catalog BA/BM
import ManageServicesBusiness from "./components/ManageServicesBusiness.jsx";
import ManageCategoriesBusiness from "./components/ManageCategoriesBusiness.jsx";
import ManageItemsBusiness from "./components/ManageItemsBusiness.jsx";
import CreateItemBusiness from "./components/CreateItemBusiness.jsx";
import EditItemBusiness from "./components/EditItemBusiness.jsx";

// Users & Config
import EmployeeForm from "./components/EmployeeForm.jsx";
import EmployeesPage from "./components/EmployeesPage.jsx";
import BusinessInfo from "./components/BusinessInfo.jsx";
import BusinessSchedulePage from "./components/BusinessSchedulePage.jsx";
import ClientPortalLogin from "./components/ClientPortalLogin.jsx";
import ClientPortal from "./components/ClientPortal.jsx";
import ManageClientConfig from "./components/ManageClientConfig.jsx";
import ManagePromotions from "./components/ManagePromotions.jsx";
import ProductionView from "./components/ProductionView.jsx";
import ClientProfile from "./components/ClientProfile.jsx";
import OperationalPanel from "./components/OperationalPanel.jsx";
import CashCut from "./components/CashCut.jsx";
import Reports from "./components/Reports.jsx";
import Expenses from "./components/Expenses.jsx";
import ClientBehaviorReport from "./components/ClientBehaviorReport.jsx";
import ProfitabilityReport from "./components/ProfitabilityReport.jsx";

const inputGlobalStyles = (
  <GlobalStyles
    styles={{
      "html, body, #root": {
        margin: 0,
        padding: 0,
        height: "100%",
        boxSizing: "border-box",
        overflowX: "hidden",
      },
      body: { overflowY: "hidden" },
    }}
  />
);

function App() {
  return (
    <CustomThemeProvider>
      {inputGlobalStyles}
      <CssBaseline />
      <Box sx={{ display: "flex", flexDirection: "column", height: "100vh", overflowY: "auto" }}>
        <Routes>
          {/* PUBLIC */}
          <Route path="/" element={<Login />} />
          <Route path="/login" element={<Login />} />

          {/* PORTAL DEL CLIENTE (público) */}
          <Route path="/client-portal" element={<ClientPortalLogin />} />
          <Route path="/client-portal/dashboard" element={<ClientPortal />} />

          {/* SUPER ADMIN */}
          <Route element={<ProtectedRoute allowedRoles={["super_admin"]} />}>
            <Route path="/super-admin-dashboard" element={<SuperAdminDashboard />} />
            <Route path="/manage-agencies" element={<ManageAgencies />} />
            <Route path="/manage-businesses" element={<ManageBusinesses />} />
            <Route path="/create-business" element={<CreateBusiness />} />
            <Route path="/edit-business/:businessId" element={<EditBusiness />} />
            <Route path="/edit-branch/:branchId" element={<EditBranchForm />} />

            <Route path="/manage-services" element={<ManageServices />} />
            <Route path="/create-service" element={<CreateService />} />
            <Route path="/edit-service/:serviceId" element={<EditService />} />

            <Route path="/manage-categories/:serviceId" element={<ManageCategories />} />
            <Route path="/manage-details" element={<ManageDetails />} />
            <Route path="/create-category/:serviceId" element={<CreateCategory />} />
            <Route path="/edit-category/:categoryId" element={<EditCategory />} />

            <Route path="/manage-items/:categoryId" element={<ManageItems />} />
            <Route path="/create-item/:categoryId" element={<CreateItem />} />
            <Route path="/edit-item/:itemId" element={<EditItem />} />
          </Route>

          {/* AGENCY ADMIN */}
          <Route element={<ProtectedRoute allowedRoles={["agency_admin"]} />}>
            <Route path="/agency-admin-dashboard" element={<AgencyAdminDashboard />} />
          </Route>

          {/* BUSINESS ADMIN: select branch */}
          <Route element={<ProtectedRoute allowedRoles={["business_admin"]} />}>
            <Route path="/select-branch" element={<BranchSelector />} />
          </Route>

          {/* BUSINESS ADMIN + BRANCH MANAGER */}
          <Route element={<ProtectedRoute allowedRoles={["business_admin", "branch_manager"]} />}>
            <Route path="/business-admin-dashboard" element={<BusinessAdminDashboard />} />
            <Route path="/branch-manager-dashboard" element={<Navigate to="/business-admin-dashboard" replace />} />
            <Route path="/business-info" element={<BusinessInfo />} />
            <Route path="/business-schedule" element={<BusinessSchedulePage />} />
            <Route path="/manage-client-config" element={<ManageClientConfig />} />
            <Route path="/manage-promotions" element={<ManagePromotions />} />
            <Route path="/create-employee" element={<EmployeeForm />} />
            <Route path="/create-user" element={<Navigate to="/create-employee" replace />} />
          </Route>

          {/* OPERATIONS (BA + BM + EMPLOYEE) */}
          <Route
            element={
              <ProtectedRoute
                allowedRoles={["business_admin", "branch_manager", "employee"]}
              />
            }
          >
            <Route element={<BusinessAdminLayout />}>
              <Route path="/manager-panel" element={<Navigate to="/panel-operativo" replace />} />
              <Route path="/panel-operativo" element={<OperationalPanel />} />

              <Route path="/clients" element={<ClientsPage />} />
              <Route path="/clients/:clientId" element={<ClientProfile />} />
              <Route path="/create-client" element={<CreateClient />} />
              <Route path="/edit-client/:clientId" element={<EditClient />} />

              <Route path="/orders" element={<OrdersPage />} />
              <Route path="/orders/:orderId" element={<OrderDetail />} />
              <Route path="/produccion" element={<ProductionView />} />
              <Route path="/create-order/:clientId" element={<CreateOrder />} />
              <Route path="/corte-de-caja" element={<CashCut />} />
              <Route path="/reportes" element={<Reports />} />
              <Route path="/gastos" element={<Expenses />} />
              <Route path="/reportes/clientes" element={<ClientBehaviorReport />} />
              <Route path="/reportes/rentabilidad" element={<ProfitabilityReport />} />

              <Route path="/employees" element={<EmployeesPage />} />

              {/* Catalog (BA + BM) */}
              <Route path="/manage-services-business" element={<ManageServicesBusiness />} />
              <Route path="/manage-categories-business/:serviceId" element={<ManageCategoriesBusiness />} />
              <Route path="/manage-items-business/:categoryId" element={<ManageItemsBusiness />} />
              <Route path="/create-item-business/:categoryId" element={<CreateItemBusiness />} />
              <Route path="/edit-item-business/:itemId" element={<EditItemBusiness />} />
            </Route>
          </Route>

          {/* fallback */}
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
        <InstallPWA />
      </Box>
    </CustomThemeProvider>
  );
}

export default App;
