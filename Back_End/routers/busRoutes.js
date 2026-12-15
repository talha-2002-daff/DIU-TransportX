
const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware");
const roleMiddleware = require("../middleware/roleMiddleware");

const {
    createBus,
    getAllBuses,
    getBusById,
    getBusQrCode,
    verifyBusQrToken,
    updateBus,
    deactivateBus
} = require("../controllers/busController");

const {
    assignDriver,
    updateBusLocation,
    getAssignedBus,
    getDriverTrips,
    updateDriverTripStatus,
    getDriverBoardings
} = require("../controllers/driverController");

const {
    getStudentBusInformation,
    getStudentTodayTrips
} = require("../controllers/studentController");

function allowStudentOrFaculty(req, res, next) {
    if (req.user.role !== "student" && req.user.role !== "faculty") {
        return res.status(403).json({
            success: false,
            message: "Access denied. Student or faculty access is required."
        });
    }

    return next();
}

router.post(
    "/",
    authMiddleware,
    roleMiddleware("admin"),
    createBus
);

router.get(
    "/",
    authMiddleware,
    roleMiddleware("admin"),
    getAllBuses
);

router.get(
    "/:id/qr",
    authMiddleware,
    roleMiddleware("admin"),
    getBusQrCode
);

router.patch(
    "/:id/assign-driver",
    authMiddleware,
    roleMiddleware("admin"),
    assignDriver
);

router.patch(
    "/:id/location",
    authMiddleware,
    roleMiddleware("driver"),
    updateBusLocation
);

router.get(
    "/driver/assigned-bus",
    authMiddleware,
    roleMiddleware("driver"),
    getAssignedBus
);

router.get(
    "/driver/trips",
    authMiddleware,
    roleMiddleware("driver"),
    getDriverTrips
);

router.patch(
    "/driver/trips/:id/status",
    authMiddleware,
    roleMiddleware("driver"),
    updateDriverTripStatus
);

router.get(
    "/driver/boardings",
    authMiddleware,
    roleMiddleware("driver"),
    getDriverBoardings
);

router.get(
    "/student/information",
    authMiddleware,
    allowStudentOrFaculty,
    getStudentBusInformation
);

router.get(
    "/student/trips/today",
    authMiddleware,
    roleMiddleware("student"),
    getStudentTodayTrips
);

router.post(
    "/student/verify-qr",
    authMiddleware,
    roleMiddleware("student"),
    verifyBusQrToken
);

router.patch(
    "/:id",
    authMiddleware,
    roleMiddleware("admin"),
    updateBus
);

router.patch(
    "/:id/deactivate",
    authMiddleware,
    roleMiddleware("admin"),
    deactivateBus
);

router.get(
    "/:id",
    authMiddleware,
    roleMiddleware("admin"),
    getBusById
);

module.exports = router;
