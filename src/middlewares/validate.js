import { badRequest } from '../utils/AppError.js';

export const validate = (schemas = {}) => (req, _res, next) => {
  const errors = [];

  for (const target of ['params', 'query', 'body']) {
    if (!schemas[target]) continue;

    const result = schemas[target].safeParse(req[target]);
    if (!result.success) {
      for (const issue of result.error.issues) {
        errors.push({
          field: `${target}.${issue.path.join('.')}`,
          message: issue.message,
        });
      }
    } else {
      req[target] = result.data;
    }
  }

  if (errors.length > 0) {
    return next(badRequest('Validation failed.', errors, 'VALIDATION_ERROR'));
  }

  return next();
};
