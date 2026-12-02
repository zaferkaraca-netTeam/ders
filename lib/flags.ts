export function studentSignupEnabled(): boolean {
  return process.env.STUDENT_SIGNUP_ENABLED === "true";
}
