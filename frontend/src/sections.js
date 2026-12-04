import { lazy } from 'react';

// One line per section. Add lines only under your pipeline's marker. Display order comes from `order`.
// Each component gets the parent record as a prop ({ employee } or { client }) and handles its own data and four states.
// Example: { id: 'salary', order: 10, Component: lazy(() => import('./components/salary/EmployeeSalarySection.jsx')) },
export const EMPLOYEE_DETAIL_SECTIONS = [
    // P-05
    { id: 'salary', order: 10, Component: lazy(() => import('./components/salary/EmployeeSalarySection.jsx')) },
    // P-06
    { id: 'placements', order: 20, Component: lazy(() => import('./components/placements/EmployeePlacementsSection.jsx')) },
];

export const CLIENT_DETAIL_SECTIONS = [
    // P-06
    { id: 'contracts', order: 10, Component: lazy(() => import('./components/contracts/ClientContractsSection.jsx')) },
    // P-08
    { id: 'invoices', order: 20, Component: lazy(() => import('./components/invoices/ClientInvoicesSection.jsx')) },
];
