// routes/authRoutes.js
const express = require("express");
const router = express.Router();
const authController = require("../controllers/authController");
const { authenticateToken } = require("../middleware/authMiddleware");

// Маршрут для логіну
router.post("/login", authController.loginUser);

// + НОВЕ: Маршрут для оновлення токену
router.post("/refresh", authController.refreshToken);

// Маршрут для захищених даних
router.get("/protected", authenticateToken, authController.getProtectedData);

module.exports = router;
