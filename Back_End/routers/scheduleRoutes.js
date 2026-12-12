
const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware");
const roleMiddleware = require("../middleware/roleMiddleware");

const {
    createSchedule,
    getAllSchedules,
    getScheduleById,
    updateSchedule,
    deactivateSchedule
} = require("../controllers/scheduleController");

router.post(
    "/",
    authMiddleware,
    roleMiddleware("admin"),
    createSchedule
);

router.get(
    "/",
    authMiddleware,
    roleMiddleware("admin"),
    getAllSchedules
);

router.get(
    "/:id",
    authMiddleware,
    roleMiddleware("admin"),
    getScheduleById
);

router.patch(
    "/:id",
    authMiddleware,
    roleMiddleware("admin"),
    updateSchedule
);

router.patch(
    "/:id/deactivate",
    authMiddleware,
    roleMiddleware("admin"),
    deactivateSchedule
);

module.exports = router;
