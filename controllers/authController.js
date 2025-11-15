// controllers/authController.js
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const pool = require("../db");

// * ЗМІНЕНО: Це тепер Access Token з коротким терміном дії
const generateAccessToken = (userId, role, email, name) => {
  return jwt.sign(
    { userId, role, email, name },
    process.env.JWT_SECRET_KEY,
    { expiresIn: "15m" } // * ЗМІНЕНО: Термін дії - 15 хвилин
  );
};

// + НОВЕ: Функція для генерації Refresh Token
const generateRefreshToken = (userId) => {
  return jwt.sign(
    { userId }, // Refresh токен зазвичай містить лише ID
    process.env.JWT_REFRESH_SECRET_KEY, // + ПОТРІБЕН НОВИЙ СЕКРЕТНИЙ КЛЮЧ!
    { expiresIn: "7d" } // + НОВЕ: Термін дії - 7 днів
  );
};

exports.loginUser = async (req, res) => {
  const { email, password } = req.body;

  try {
    if (!email || !password) {
      return res.status(400).json({ message: "Email і пароль обов’язкові" });
    }

    const result = await pool.query("SELECT * FROM users WHERE email = $1", [
      email,
    ]);
    const user = result.rows[0];

    if (!user) {
      return res.status(404).json({ message: "Користувач не знайдений" });
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({ message: "Невірний пароль" });
    }

    // * ЗМІНЕНО: Генеруємо обидва токени
    const accessToken = generateAccessToken(
      user.id,
      user.role,
      user.email,
      user.name
    );
    const refreshToken = generateRefreshToken(user.id);

    // + НОВЕ: (Рекомендовано) Зберегти refreshToken в базі,
    // щоб можна було його відкликати. Але для простоти ми поки це пропустимо.

    // * ЗМІНЕНО: Повертаємо обидва токени
    res.json({ accessToken, refreshToken });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Помилка сервера" });
  }
};

// + НОВЕ: Контролер для оновлення токену
exports.refreshToken = (req, res) => {
  const { refreshToken } = req.body;

  if (!refreshToken) {
    return res.status(401).json({ message: "Refresh токен не надано" });
  }

  try {
    // Перевіряємо refresh токен
    const decoded = jwt.verify(
      refreshToken,
      process.env.JWT_REFRESH_SECRET_KEY
    );

    // Ми не можемо отримати повні дані користувача з refresh токену (там лише userId).
    // Для простоти ми створимо новий access токен лише з userId.
    // **ВАЖЛИВО**: В ідеальній системі, ви б тут зробили запит в БД по decoded.userId
    // щоб отримати 'role', 'email', 'name' і створити повноцінний access токен.

    // Поки що, для цілей ЛР, створимо "обмежений" access токен:
    const newAccessToken = jwt.sign(
      { userId: decoded.userId }, // Створюємо токен лише з ID
      process.env.JWT_SECRET_KEY,
      { expiresIn: "15m" }
    );

    // (Опціонально) Ви також можете генерувати новий refresh токен
    const newRefreshToken = generateRefreshToken(decoded.userId);

    res.json({ accessToken: newAccessToken, refreshToken: newRefreshToken });
  } catch (error) {
    // Якщо токен недійсний або протермінований
    console.error(error);
    return res.status(403).json({ message: "Refresh токен недійсний" });
  }
};

exports.getProtectedData = (req, res) => {
  res.json({ message: "Це захищена інформація", user: req.user });
};
