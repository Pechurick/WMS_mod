// middleware/authMiddleware.js
const jwt = require("jsonwebtoken");

// Мідлвер для перевірки (Access) токену
const authenticateToken = (req, res, next) => {
  const token = req.header("Authorization")?.replace("Bearer ", "");

  if (!token) {
    return res.status(401).json({ message: "Токен не знайдено" });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET_KEY);
    req.user = decoded;
    next();
  } catch (err) {
    // * Примітка: Ця помилка тепер очікувана,
    // коли access токен протермінується (через 15 хв).
    res.status(403).json({ message: "Токен недійсний" });
  }
};

module.exports = { authenticateToken };
