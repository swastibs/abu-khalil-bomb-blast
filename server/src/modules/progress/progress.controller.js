import ApiResponse from "../../common/utils/apiResponse.js";
import { getProgress } from "./progress.service.js";

export const getSummary = async (req, res) => {
  const progress = await getProgress(req.user._id, req.user.timezone);
  return ApiResponse.ok(res, "Progress retrieved", progress);
};
