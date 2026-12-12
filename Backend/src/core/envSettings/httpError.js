/** An error the shared errorHandler turns into `{ success: false, message }` with this status. */
export const httpError = (statusCode, message) => Object.assign(new Error(message), { statusCode });
