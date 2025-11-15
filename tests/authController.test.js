// tests/authController.test.js
const authController = require("../controllers/authController");
const pool = require("../db");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

// 1. МОКАЄМО ЗАЛЕЖНОСТІ
jest.mock("../db", () => ({
  query: jest.fn(),
}));
jest.mock("bcryptjs", () => ({
  compare: jest.fn(),
}));
jest.mock("jsonwebtoken", () => ({
  sign: jest.fn(),
  verify: jest.fn(), // + Додаємо мок для verify
}));

// + Імітуємо ОБИДВА секретних ключі
process.env.JWT_SECRET_KEY = "my_test_secret_key";
process.env.JWT_REFRESH_SECRET_KEY = "my_test_refresh_secret_key"; // + НОВИЙ

// 2. СТВОРЮЄМО "ФЕЙКОВІ" ОБ'ЄКТИ REQ ТА RES
const mockRequest = (body) => ({
  body,
});

const mockResponse = () => {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
};

// Очищуємо всі моки перед кожним тестом
beforeEach(() => {
  jest.clearAllMocks();
});

// 3. ОПИСУЄМО ТЕСТИ ДЛЯ LOGIN
describe("authController.loginUser", () => {
  // --- УСПІШНИЙ СЦЕНАРІЙ (з вашими даними) ---
  it("повинен повернути accessToken та refreshToken при успішному логіні", async () => {
    const req = mockRequest({
      email: "ivan@example.com",
      password: "1234",
    });
    const res = mockResponse();

    const mockUser = {
      id: 1,
      role: "user",
      email: "ivan@example.com",
      name: "Ivan",
      password_hash: "hashedpassword_for_ivan",
    };

    // Налаштовуємо моки
    pool.query.mockResolvedValue({ rows: [mockUser] });
    bcrypt.compare.mockResolvedValue(true);

    // * ЗМІНЕНО: Імітуємо, що jwt.sign повертає різні токени
    // (Проста імітація, можна зробити складнішу, але ця працює)
    jwt.sign
      .mockReturnValueOnce("fake.access.token") // Перший виклик (Access)
      .mockReturnValueOnce("fake.refresh.token"); // Другий виклик (Refresh)

    await authController.loginUser(req, res);

    // Перевіряємо, що логіка відпрацювала
    expect(pool.query).toHaveBeenCalledWith(
      "SELECT * FROM users WHERE email = $1",
      ["ivan@example.com"]
    );
    expect(bcrypt.compare).toHaveBeenCalledWith("1234", mockUser.password_hash);

    // * ЗМІНЕНО: Перевіряємо, що sign викликався двічі
    expect(jwt.sign).toHaveBeenCalledTimes(2);

    // * ЗМІНЕНО: Перевіряємо, що повернули обидва токени
    expect(res.json).toHaveBeenCalledWith({
      accessToken: "fake.access.token",
      refreshToken: "fake.refresh.token",
    });
  });

  // --- СЦЕНАРІЙ: НЕВІРНИЙ ПАРОЛЬ ---
  it("повинен повернути 401, якщо пароль невірний", async () => {
    const req = mockRequest({
      email: "ivan@example.com",
      password: "wrongpassword",
    });
    const res = mockResponse();
    const mockUser = { id: 1, password_hash: "hashedpassword_for_ivan" };

    pool.query.mockResolvedValue({ rows: [mockUser] });
    bcrypt.compare.mockResolvedValue(false); // Паролі не збігаються

    await authController.loginUser(req, res);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ message: "Невірний пароль" });
    expect(jwt.sign).not.toHaveBeenCalled(); // Токени не мають генеруватись
  });

  // ... (інші тести для loginUser, як "не знайдено", "немає email" і "помилка сервера" залишаються без змін) ...
});

// + НОВИЙ БЛОК: Тести для оновлення токену
describe("authController.refreshToken", () => {
  // --- УСПІШНИЙ СЦЕНАРІЙ ---
  it("повинен повернути нову пару токенів при валідному refreshToken", () => {
    const req = mockRequest({ refreshToken: "valid.refresh.token" });
    const res = mockResponse();

    // 1. jwt.verify успішно перевіряє токен
    jwt.verify.mockReturnValue({ userId: 1 });

    // 2. jwt.sign генерує нові токени
    jwt.sign
      .mockReturnValueOnce("new.access.token")
      .mockReturnValueOnce("new.refresh.token");

    authController.refreshToken(req, res);

    // Перевіряємо, що verify викликався з ПРАВИЛЬНИМ ключем
    expect(jwt.verify).toHaveBeenCalledWith(
      "valid.refresh.token",
      process.env.JWT_REFRESH_SECRET_KEY
    );

    // Перевіряємо, що повернули нову пару
    expect(res.json).toHaveBeenCalledWith({
      accessToken: "new.access.token",
      refreshToken: "new.refresh.token",
    });
  });

  // --- СЦЕНАРІЙ: ТОКЕН НЕ НАДАНО ---
  it("повинен повернути 401, якщо refreshToken не надано", () => {
    const req = mockRequest({}); // Тіло запиту порожнє
    const res = mockResponse();

    authController.refreshToken(req, res);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      message: "Refresh токен не надано",
    });
  });

  // --- СЦЕНАРІЙ: ТОКЕН НЕ ДІЙСНИЙ ---
  it("повинен повернути 403, якщо refreshToken недійсний (помилка verify)", () => {
    const req = mockRequest({ refreshToken: "invalid.or.expired.token" });
    const res = mockResponse();

    // 1. jwt.verify кидає помилку
    jwt.verify.mockImplementation(() => {
      throw new Error("Invalid token");
    });

    authController.refreshToken(req, res);

    // Перевіряємо, що verify викликався
    expect(jwt.verify).toHaveBeenCalledWith(
      "invalid.or.expired.token",
      process.env.JWT_REFRESH_SECRET_KEY
    );

    // Перевіряємо, що повернули помилку
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({
      message: "Refresh токен недійсний",
    });
  });
});
