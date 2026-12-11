// Navigation definitions for the dashboard shell. Labels match the existing portal wording.
export const PORTAL_LABELS = {
    student: "Student Portal",
    driver: "Driver Portal",
    admin: "Transport Administration",
    faculty: "Faculty Portal",
    unknown: "Transport Portal"
};

// Faculty section ids are the existing FacultyDashboard activeSection values.
export const FACULTY_NAV = [
    {
        group: "Faculty services",
        items: [
            { id: "home", label: "Home", icon: "home" },
            { id: "schedules", label: "Transport Schedules", icon: "calendar" },
            { id: "bus", label: "Assigned Bus & Live Map", icon: "bus" },
            { id: "reservation", label: "Seat Reservation", icon: "seat" },
            { id: "my-reservations", label: "My Reservations", icon: "ticket" }
        ]
    }
];

// Student sections. "buses" keeps Find Your Bus, the map, the selected-bus panel
// and Available Buses together because selecting a bus links them.
export const STUDENT_NAV = [
    {
        group: "Student services",
        items: [
            { id: "home", label: "Home", icon: "home" },
            { id: "schedules", label: "Transport Schedules", icon: "calendar" },
            { id: "buses", label: "Find Your Bus", icon: "bus" }
        ]
    }
];

// Admin sections. "buses" keeps the bus form, the QR panel and Bus Management
// together so Edit and Generate QR keep working within one view.
export const ADMIN_NAV = [
    {
        group: "Overview",
        items: [
            { id: "overview", label: "Overview", icon: "grid", description: "Fleet summary for the transport system." }
        ]
    },
    {
        group: "People",
        items: [
            { id: "students", label: "Students", icon: "users", description: "Check payment slips and update student transport eligibility." },
            { id: "drivers", label: "Drivers", icon: "idCard", description: "Create driver accounts and manage existing drivers." },
            { id: "faculty", label: "Faculty", icon: "seat", description: "Create faculty accounts and manage faculty members." }
        ]
    },
    {
        group: "Transport",
        items: [
            { id: "buses", label: "Buses", icon: "bus", description: "Add, edit and deactivate buses, assign drivers and generate bus QR codes." },
            { id: "routes", label: "Routes & Schedules", icon: "route", description: "Manage routes and departure schedules." },
            { id: "destinations", label: "Destinations", icon: "pin", description: "Manage the destinations served by DIU transport." },
            { id: "trips", label: "Daily Trips", icon: "calendar", description: "Generate and monitor the daily trips." }
        ]
    },
    {
        group: "Records",
        items: [
            { id: "records", label: "Records & Reports", icon: "file", description: "Student records, boarding monitoring and reports." }
        ]
    }
];

export function findNavItem(groups, id) {
    for (const group of groups) {
        const item = group.items.find(function (entry) { return entry.id === id; });
        if (item) return item;
    }
    return null;
}

export function prefersReducedMotion() {
    return typeof window !== "undefined"
        && typeof window.matchMedia === "function"
        && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
