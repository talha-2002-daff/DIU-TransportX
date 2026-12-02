
const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware");
const roleMiddleware = require("../middleware/roleMiddleware");

const {
    generateDailyTrips,
    getAllTrips,
    updateTripStatus
} = require("../controllers/tripController");

router.use(authMiddleware);

router.post(
    "/generate",
    roleMiddleware("admin"),
    generateDailyTrips
);

router.get(
    "/",
    roleMiddleware("admin"),
    getAllTrips
);

router.patch(
    "/:id/status",
    roleMiddleware("admin"),
    updateTripStatus
);

module.exports = router;
