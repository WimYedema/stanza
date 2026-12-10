/** The words for an error that was caught: for a message, and for the log. */

/** What went wrong, for a message to the person: the message of an error, or the value thrown. */
export const reasonOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/** What went wrong, for the log: the stack of an error when it has one. */
export const detailOf = (error: unknown): string =>
  error instanceof Error ? (error.stack ?? error.message) : String(error);
