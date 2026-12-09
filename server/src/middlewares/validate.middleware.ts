import { Request, Response, NextFunction } from 'express';
import { ZodSchema, ZodError, ZodTypeAny } from 'zod';

// Flatten Zod's nested issue array into `{ field, message }` pairs so the React forms
// can highlight the exact offending input without parsing Zod internals on the client.
function formatZodErrors(error: ZodError) {
  return error.issues.map((issue) => ({
    field: issue.path.join('.') || 'body',
    message: issue.message,
  }));
}

/*!
* @brief Express middleware factory that validates and sanitizes `req.body` against a Zod schema
* @param schema Zod schema describing the expected JSON request body
*/
export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({
        error: 'Validation failed',
        details: formatZodErrors(result.error),
      });
      return;
    }

    // Replace `req.body` with Zod's parsed output so trimmed/lowercased/defaulted values reach the controller
    req.body = result.data;
    next();
  };
}

/*!
* @brief Express middleware factory that validates and coerces `req.query` against a Zod schema
* @param schema Zod schema describing the expected URL query parameters
*/
// Typed on the schema itself (not ZodSchema<T>) so schemas whose input and output
// differ, e.g. a comma list transformed into an array, are accepted.
export function validateQuery<S extends ZodTypeAny>(schema: S) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      res.status(400).json({
        error: 'Invalid query parameters',
        details: formatZodErrors(result.error),
      });
      return;
    }

    // NOTE: Store coerced values on `res.locals.validatedQuery` instead of mutating `req.query`,
    // because Express types `req.query` as `ParsedQs` (strings) and newer Express versions make it read-only.
    res.locals.validatedQuery = result.data;
    next();
  };
}
