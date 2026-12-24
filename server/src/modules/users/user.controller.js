import ApiResponse from "../../common/utils/apiResponse.js";
import * as userService from "./user.service.js";

const noStore = (res) => res.setHeader("Cache-Control", "no-store");

export const getProfile = async (req, res) => {
  noStore(res);
  const user = await userService.getProfile(req.user._id);
  return ApiResponse.ok(res, "Profile retrieved", { user });
};

export const updateProfile = async (req, res) => {
  noStore(res);
  const user = await userService.updateProfile(req.user._id, req.body);
  return ApiResponse.ok(res, "Profile updated", { user });
};

export const exportJson = async (req, res) => {
  noStore(res);
  const data = await userService.getUserExport(req.user._id);
  return res
    .status(200)
    .type("application/json")
    .set("Content-Disposition", 'attachment; filename="atomictask-export.json"')
    .json(data);
};

export const exportCsv = async (req, res) => {
  noStore(res);
  const data = await userService.getUserExport(req.user._id);
  return res
    .status(200)
    .type("text/csv")
    .set("Content-Disposition", 'attachment; filename="atomictask-export.csv"')
    .send(userService.userExportToCsv(data));
};

export const deleteAccount = async (req, res) => {
  noStore(res);
  await userService.deleteAccount(req.user._id);
  return ApiResponse.ok(res, "Account and associated data deleted", {
    deleted: true,
  });
};
