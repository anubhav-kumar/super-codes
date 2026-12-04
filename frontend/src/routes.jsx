import { lazy } from 'react';

// One line per route. Add lines only under your pipeline's marker.
// public: true = reachable signed out (AuthLayout). Everything else is inside RequireAuth + AppShell.
export const ROUTES = [
    // P-00
    { path: '/', public: true, Page: lazy(() => import('./pages/HomePage.jsx')) }, // coming soon; P-01 makes it protected
    // P-01
    { path: '/setup', public: true, Page: lazy(() => import('./pages/FirstSetupPage.jsx')) },
    // P-02
    // P-03
    // P-04
    // P-05
    // P-06
    // P-07
    // P-08
];
