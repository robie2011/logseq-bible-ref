export class BibleServiceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BibleServiceError";
  }
}
