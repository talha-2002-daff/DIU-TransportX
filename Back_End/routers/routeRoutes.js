
const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware");
const roleMiddleware = require("../middleware/roleMiddleware");

const {
    createRoute,
    getAllRoutes,
    getRouteById,
    updateRoute,
    deactivateRoute
} = require("../controllers/routeController");

router.post(
    "/",
    authMiddleware,
    roleMiddleware("admin"),
    createRoute
);

router.get(
    "/",
    authMiddleware,
    getAllRoutes
);

router.get(
    "/:id",
    authMiddleware,
    getRouteById
);

router.patch(
    "/:id",
    authMiddleware,
    roleMiddleware("admin"),
    updateRoute
);

router.patch(
    "/:id/deactivate",
    authMiddleware,
    roleMiddleware("admin"),
    deactivateRoute
);

module.exports = router;
