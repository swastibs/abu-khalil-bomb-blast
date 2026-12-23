import ApiError from "../utils/apiError.js";

const notFound = (req, res, next) => {
  next(ApiError.notFound(`Route ${req.method} ${req.path} not found`));
};

export default notFound;
