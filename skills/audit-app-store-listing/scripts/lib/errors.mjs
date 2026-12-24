export class SkillError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "SkillError";
    this.code = code;
  }
}

export const usageError = (message) => new SkillError("usage", message);
