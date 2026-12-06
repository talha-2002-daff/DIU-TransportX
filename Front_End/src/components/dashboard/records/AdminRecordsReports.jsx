import { useState } from "react";
import MonitoringReportsPanel from "./MonitoringReportsPanel.jsx";
import StudentRecordsPanel from "./StudentRecordsPanel.jsx";
import BoardingRecordsPanel from "./BoardingRecordsPanel.jsx";
import FacultyReservationsPanel from "./FacultyReservationsPanel.jsx";
import "../../../styles/records-reports.css";

const recordTabs = [
    {
        id: "monitoring",
        label: "Monitoring & Reports"
    },
    {
        id: "students",
        label: "Student Records"
    },
    {
        id: "boardings",
        label: "Boarding Records"
    },
    {
        id: "reservations",
        label: "Faculty Reservations"
    }
];

function AdminRecordsReports() {
    const [activeTab, setActiveTab] = useState("monitoring");

    return (
        <section className="panel rr-panel">
            <div className="section-heading">
                <div>
                    <h2>Records & Reports</h2>
                    <p>
                        Read-only records for transport administrators.
                    </p>
                </div>
            </div>

            <div
                className="rr-tabs"
                role="tablist"
                aria-label="Records and reports"
            >
                {recordTabs.map(function (tab) {
                    const selected = activeTab === tab.id;

                    return (
                        <button
                            key={tab.id}
                            id={"rr-tab-" + tab.id}
                            type="button"
                            role="tab"
                            aria-selected={selected}
                            aria-controls={"rr-tabpanel-" + tab.id}
                            className={
                                selected ? "rr-tab rr-tab-active" : "rr-tab"
                            }
                            onClick={function () {
                                setActiveTab(tab.id);
                            }}
                        >
                            {tab.label}
                        </button>
                    );
                })}
            </div>

            {activeTab === "monitoring" && (
                <div
                    id="rr-tabpanel-monitoring"
                    role="tabpanel"
                    aria-labelledby="rr-tab-monitoring"
                    className="rr-tabpanel"
                >
                    <MonitoringReportsPanel />
                </div>
            )}

            {activeTab === "students" && (
                <div
                    id="rr-tabpanel-students"
                    role="tabpanel"
                    aria-labelledby="rr-tab-students"
                    className="rr-tabpanel"
                >
                    <StudentRecordsPanel />
                </div>
            )}

            {activeTab === "boardings" && (
                <div
                    id="rr-tabpanel-boardings"
                    role="tabpanel"
                    aria-labelledby="rr-tab-boardings"
                    className="rr-tabpanel"
                >
                    <BoardingRecordsPanel />
                </div>
            )}

            {activeTab === "reservations" && (
                <div
                    id="rr-tabpanel-reservations"
                    role="tabpanel"
                    aria-labelledby="rr-tab-reservations"
                    className="rr-tabpanel"
                >
                    <FacultyReservationsPanel />
                </div>
            )}
        </section>
    );
}

export default AdminRecordsReports;