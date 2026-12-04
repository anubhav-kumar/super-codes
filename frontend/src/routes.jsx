import { lazy } from 'react';

// One line per route. Add lines only under your pipeline's marker.
// public: true = reachable signed out (AuthLayout). Everything else is inside RequireAuth + AppShell.
export const ROUTES = [
    // P-00
    { path: '/', Page: lazy(() => import('./pages/HomePage.jsx')) },
    // P-01
    { path: '/setup', public: true, Page: lazy(() => import('./pages/FirstSetupPage.jsx')) },
    { path: '/sign-in', public: true, Page: lazy(() => import('./pages/SignInPage.jsx')) },
    { path: '/sign-out', Page: lazy(() => import('./pages/SignOutPage.jsx')) },
    { path: '/team/new', Page: lazy(() => import('./pages/TeamMemberNewPage.jsx')) },
    { path: '/team', Page: lazy(() => import('./pages/TeamPage.jsx')) },
    { path: '/account/password', Page: lazy(() => import('./pages/ChangePasswordPage.jsx')) },
    // P-02
    { path: '/settings/agency', Page: lazy(() => import('./pages/AgencyProfilePage.jsx')) },
    // P-03
    { path: '/employees/new', Page: lazy(() => import('./pages/EmployeeNewPage.jsx')) },
    { path: '/employees', Page: lazy(() => import('./pages/EmployeesPage.jsx')) },
    { path: '/employees/:employeeId', Page: lazy(() => import('./pages/EmployeeDetailsPage.jsx')) },
    { path: '/employees/:employeeId/edit', Page: lazy(() => import('./pages/EmployeeEditPage.jsx')) },
    // P-04
    { path: '/clients/new', Page: lazy(() => import('./pages/ClientNewPage.jsx')) },
    { path: '/clients', Page: lazy(() => import('./pages/ClientsPage.jsx')) },
    { path: '/clients/:clientId', Page: lazy(() => import('./pages/ClientDetailsPage.jsx')) },
    { path: '/clients/:clientId/edit', Page: lazy(() => import('./pages/ClientEditPage.jsx')) },
    // P-05
    { path: '/employees/:employeeId/salaries/new', Page: lazy(() => import('./pages/SalaryNewPage.jsx')) },
    { path: '/employees/:employeeId/salaries/:salaryId/edit', Page: lazy(() => import('./pages/SalaryEditPage.jsx')) },
    // P-06
    { path: '/contracts/new', Page: lazy(() => import('./pages/ContractNewPage.jsx')) },
    { path: '/contracts', Page: lazy(() => import('./pages/ContractsPage.jsx')) },
    { path: '/contracts/:contractId', Page: lazy(() => import('./pages/ContractDetailsPage.jsx')) },
    { path: '/contracts/:contractId/edit', Page: lazy(() => import('./pages/ContractEditPage.jsx')) },
    { path: '/contracts/:contractId/placements/new', Page: lazy(() => import('./pages/PlacementNewPage.jsx')) },
    { path: '/contracts/:contractId/placements/:placementId/edit', Page: lazy(() => import('./pages/PlacementEditPage.jsx')) },
    // P-07
    { path: '/attendance', Page: lazy(() => import('./pages/AttendancePage.jsx')) },
    { path: '/attendance/:clientId/:month', Page: lazy(() => import('./pages/AttendanceSheetPage.jsx')) },
    // P-08
    { path: '/invoices/new', Page: lazy(() => import('./pages/InvoiceNewPage.jsx')) },
    { path: '/invoices', Page: lazy(() => import('./pages/InvoicesPage.jsx')) },
    { path: '/invoices/:invoiceId', Page: lazy(() => import('./pages/InvoiceDetailsPage.jsx')) },
];
