// tests/authMiddleware.test.js
const { authenticateToken } = require("../middleware/authMiddleware");
const jwt = require("jsonwebtoken");

// 1. МОКАЄМО ЗАЛЕЖНОСТІ
jest.mock("jsonwebtoken", () => ({
  verify: jest.fn(),
}));

process.env.JWT_SECRET_KEY = "my_test_secret_key";

// 2. СТВОРЮЄМО "ФЕЙКОВІ" ОБ'ЄКТИ REQ, RES ТА NEXT
const mockRequest = (authHeader) => ({
  header: jest.fn().mockImplementation((headerName) => {
    if (headerName === "Authorization") {
      return authHeader;
    }
  }),
});

const mockResponse = () => {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
};

const mockNext = jest.fn();

// 3. ОПИСУЄМО ТЕСТИ
describe("authMiddleware.authenticateToken", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // --- УСПІШНИЙ СЦЕНАРІЙ (з вашими даними) ---
  it('повинен передати запит далі і додати "user" до "req" при валідному токені', () => {
    const req = mockRequest("Bearer fake.valid.token");
    const res = mockResponse();

    // Створюємо payload, який поверне jwt.verify
    const userPayload = {
      userId: 6,
      role: "admin",
      email: "ivan@example.com",
      name: "Іван Петренко",
      iat: 1763209059,
      exp: 1763295459,
    };

    // 1. jwt.verify успішно перевіряє токен і повертає payload
    jwt.verify.mockReturnValue(userPayload);

    // Викликаємо наш middleware
    authenticateToken(req, res, mockNext);

    // Перевіряємо
    expect(jwt.verify).toHaveBeenCalledWith(
      "fake.valid.token",
      process.env.JWT_SECRET_KEY
    );
    // Перевіряємо, що в req.user знаходиться саме той об'єкт, який ми очікували
    expect(req.user).toBe(userPayload);
    expect(req.user.email).toBe("ivan@example.com"); // Можна додати точкові перевірки
    expect(req.user.role).toBe("admin");
    // Перевіряємо, що next() було викликано
    expect(mockNext).toHaveBeenCalledTimes(1);
    // res.status не має викликатись
    expect(res.status).not.toHaveBeenCalled();
  });

  // --- СЦЕНАРІЙ: ТОКЕН ВІДСУТНІЙ ---
  it("повинен повернути 401, якщо токен не надано", () => {
    const req = mockRequest(undefined); // Немає заголовка Authorization
    const res = mockResponse();

    authenticateToken(req, res, mockNext);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ message: "Токен не знайдено" });
    expect(mockNext).not.toHaveBeenCalled(); // next() не має викликатись
  });

  // --- СЦЕНАРІЙ: ТОКЕН НЕ ДІЙСНИЙ (ПОМИЛКА ВЕРИФІКАЦІЇ) ---
  it("повинен повернути 403, якщо токен недійсний (помилка verify)", () => {
    const req = mockRequest("Bearer fake.invalid.token");
    const res = mockResponse();

    // 1. jwt.verify кидає помилку
    jwt.verify.mockImplementation(() => {
      throw new Error("Invalid token");
    });

    authenticateToken(req, res, mockNext);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({ message: "Токен недійсний" });
    expect(mockNext).not.toHaveBeenCalled();
  });
});
