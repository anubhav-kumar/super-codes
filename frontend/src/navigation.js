import { Home, CalendarCheck, Receipt, Users, Building2, FileText, UserCog, Landmark, KeyRound, LogOut } from 'lucide-react';

// One line per item. Add lines only under your pipeline's marker. Display order comes from `order`, not line position.
// mobile: 'bar' (bottom bar), 'more' (More sheet), 'hidden' (not on the phone bar or sheet)
// Example: { to: '/employees', label: 'Employees', icon: Users, order: 40, mobile: 'bar' },
export const NAV_ITEMS = [
    // P-01
    { to: '/', label: 'Home', icon: Home, order: 10, mobile: 'hidden' },
    { to: '/sign-out', label: 'Sign out', icon: LogOut, order: 99, mobile: 'more' },
    { to: '/team', label: 'Team', icon: UserCog, order: 80, mobile: 'more' },
    { to: '/account/password', label: 'Change password', icon: KeyRound, order: 90, mobile: 'more' },
    // P-02
    { to: '/settings/agency', label: 'Agency profile', icon: Landmark, order: 85, mobile: 'more' },
    // P-03
    { to: '/employees', label: 'Employees', icon: Users, order: 40, mobile: 'bar' },
    // P-04
    { to: '/clients', label: 'Clients', icon: Building2, order: 50, mobile: 'bar' },
    // P-06
    { to: '/contracts', label: 'Contracts', icon: FileText, order: 60, mobile: 'more' },
    // P-07
    { to: '/attendance', label: 'Attendance', icon: CalendarCheck, order: 20, mobile: 'bar' },
    // P-08
    { to: '/invoices', label: 'Invoices', icon: Receipt, order: 30, mobile: 'bar' },
];
