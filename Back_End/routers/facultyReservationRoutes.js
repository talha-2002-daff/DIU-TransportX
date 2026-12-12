
const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware");
const roleMiddleware = require("../middleware/roleMiddleware");

const {
    createReservation,
    getMyReservations,
    getAvailableSeats,
    cancelReservation,
    getFacultyTodayTrips
} = require("../controllers/facultyReservationController");

router.post(
    "/",
    authMiddleware,
    roleMiddleware("faculty"),
    createReservation
);

router.get(
    "/my-reservations",
    authMiddleware,
    roleMiddleware("faculty"),
    getMyReservations
);

router.get(
    "/trips/today",
    authMiddleware,
    roleMiddleware("faculty"),
    getFacultyTodayTrips
);

router.get(
    "/available-seats/:scheduleId/:date",
    authMiddleware,
    roleMiddleware("faculty"),
    getAvailableSeats
);

router.patch(
    "/:id/cancel",
    authMiddleware,
    roleMiddleware("faculty"),
    cancelReservation
);

module.exports = router;
