export const sendSuccess = (res, { statusCode = 200, message = 'OK', data = null, meta = undefined } = {}) => {
  const payload = {
    success: true,
    message,
    data,
    ...(meta !== undefined ? { meta } : {}),
  };
  return res.status(statusCode).json(payload);
};

export const sendCreated = (res, { message = 'Created successfully', data = null, meta = undefined } = {}) =>
  sendSuccess(res, { statusCode: 201, message, data, meta });

export const buildPaginationMeta = ({ page, limit, total }) => {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return {
    page,
    limit,
    total,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1,
  };
};
