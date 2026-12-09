import { errorCode, passwordResetOutcome, signInErrorMessage, validateEmail, validateSignIn } from "./policy";

describe("sign-in form", () => {
  it("normalises the email and accepts any non-empty password", () => {
    expect(validateSignIn({ email: "  Agent@Example.TEST ", password: "x" })).toEqual({ ok: true, data: { email: "agent@example.test", password: "x" } });
  });

  it("explains each missing or wrong field once", () => {
    expect(validateSignIn({ email: "", password: "" })).toEqual({ ok: false, errors: { email: "Enter a valid email address.", password: "Enter your password." } });
    expect(validateSignIn({ email: "not-an-email", password: "secret" })).toEqual({ ok: false, errors: { email: "Enter a valid email address." } });
  });

  it("validates the reset email the same way", () => {
    expect(validateEmail(" A@B.CO ")).toEqual({ ok: true, email: "a@b.co" });
    expect(validateEmail("nope")).toMatchObject({ ok: false });
  });
});

describe("sign-in errors", () => {
  it("never tells whether an account exists", () => {
    const wrong = signInErrorMessage("auth/wrong-password");
    expect(signInErrorMessage("auth/user-not-found")).toBe(wrong);
    expect(signInErrorMessage("auth/invalid-credential")).toBe(wrong);
  });

  it("explains lockouts, disabled accounts and lost connections", () => {
    expect(signInErrorMessage("auth/too-many-requests")).toMatch(/Too many attempts/);
    expect(signInErrorMessage("auth/user-disabled")).toMatch(/turned off/);
    expect(signInErrorMessage("auth/network-request-failed")).toMatch(/offline/);
    expect(signInErrorMessage("something/else")).toBe("Sign-in did not work. Try again.");
    expect(signInErrorMessage(undefined)).toBe("Sign-in did not work. Try again.");
  });
});

describe("password reset", () => {
  it("looks sent whether or not the account exists", () => {
    expect(passwordResetOutcome(undefined)).toEqual({ sent: true });
    expect(passwordResetOutcome("auth/user-not-found")).toEqual({ sent: true });
  });

  it("reports problems the person can fix", () => {
    expect(passwordResetOutcome("auth/invalid-email")).toMatchObject({ sent: false });
    expect(passwordResetOutcome("auth/network-request-failed")).toMatchObject({ sent: false, message: expect.stringMatching(/offline/) });
  });
});

it("reads the code from Firebase errors only", () => {
  expect(errorCode(Object.assign(new Error("x"), { code: "auth/user-disabled" }))).toBe("auth/user-disabled");
  expect(errorCode(new Error("x"))).toBeUndefined();
  expect(errorCode("auth/x")).toBeUndefined();
});
