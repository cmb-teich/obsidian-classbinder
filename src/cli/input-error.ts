/** Wrong or missing input; the run stops with exit code 1. The message is already German. */
export class InputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InputError";
  }
}
