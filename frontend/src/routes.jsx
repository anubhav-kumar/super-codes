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
    // P-03
    { path: '/employees/new', Page: lazy(() => import('./pages/EmployeeNewPage.jsx')) },
    { path: '/employees', Page: lazy(() => import('./pages/EmployeesPage.jsx')) },
    { path: '/employees/:employeeId', Page: lazy(() => import('./pages/EmployeeDetailsPage.jsx')) },
    { path: '/employees/:employeeId/edit', Page: lazy(() => import('./pages/EmployeeEditPage.jsx')) },
    // P-04
    // P-05
    // P-06
    // P-07
    // P-08
];
