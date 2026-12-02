
const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware");
const roleMiddleware = require("../middleware/roleMiddleware");

const {
    getAllStudents,
    updateStudentEligibility
} = require("../controllers/studentEligibilityController");

const {
    getBoardingRecords,
    getBusOccupancy,
    getAdminStatistics
} = require("../controllers/boardingReportController");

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
    "/boarding-records",
    authMiddleware,
    roleMiddleware("admin"),
    getBoardingRecords
);

router.get(
    "/bus-occupancy",
    authMiddleware,
    roleMiddleware("admin"),
    getBusOccupancy
);

router.get(
    "/statistics",
    authMiddleware,
    roleMiddleware("admin"),
    getAdminStatistics
);

module.exports = router;
