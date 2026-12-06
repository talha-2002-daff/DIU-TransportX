const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware");
const roleMiddleware = require("../middleware/roleMiddleware");

const {
    getAllStudents,
    updateStudentEligibility
} = require("../controllers/studentEligibilityController");

const {
    getStudentRecords,
    getBoardingRecords,
    exportBoardingRecords,
    getFacultyReservationRecords,
    exportFacultyReservationRecords,
    getBoardingSummary,
    exportStudentRecords,
    exportMonitoringReport
} = require("../controllers/boardingRecordController");

router.get(
    "/students",
    authMiddleware,
    roleMiddleware("admin"),
    getAllStudents
);

router.patch(
    "/students/:id/transport-eligibility",
    authMiddleware,
    roleMiddleware("admin"),
    updateStudentEligibility
);

router.get(
    "/student-records",
    authMiddleware,
    roleMiddleware("admin"),
    getStudentRecords
);

router.get(
    "/student-records/export",
    authMiddleware,
    roleMiddleware("admin"),
    exportStudentRecords
);

router.get(
    "/boarding-records",
    authMiddleware,
    roleMiddleware("admin"),
    getBoardingRecords
);

router.get(
    "/boarding-records/export",
    authMiddleware,
    roleMiddleware("admin"),
    exportBoardingRecords
);

router.get(
    "/faculty-reservations",
    authMiddleware,
    roleMiddleware("admin"),
    getFacultyReservationRecords
);

router.get(
    "/faculty-reservations/export",
    authMiddleware,
    roleMiddleware("admin"),
    exportFacultyReservationRecords
);

router.get(
    "/monitoring/boarding-summary",
    authMiddleware,
    roleMiddleware("admin"),
    getBoardingSummary
);

router.get(
    "/monitoring/export",
    authMiddleware,
    roleMiddleware("admin"),
    exportMonitoringReport
);

module.exports = router;