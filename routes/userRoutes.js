import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import {
  getUserSheets,
  getUserCategories,
  getUserPayers,
  getUserTemplates,
  getUserRecurringExpenses,
  getUserFixedExpenses,
  getUserVariableExpenses,
  getUserCashExpenses,
  getUserIncomes,
  getUserSheetDownload,
} from "../controllers/userController.js";

const router = express.Router();

router.route("/:user/sheets").get(authMiddleware, getUserSheets);
router.route("/:user/categories").get(authMiddleware, getUserCategories);
router.route("/:user/payers").get(authMiddleware, getUserPayers);
router.route("/:user/templates").get(authMiddleware, getUserTemplates);
router.route("/:user/recurring-expenses").get(authMiddleware, getUserRecurringExpenses);
router
  .route("/:user/:sheetId/fixed-expenses")
  .get(authMiddleware, getUserFixedExpenses);
router
  .route("/:user/:sheetId/variable-expenses")
  .get(authMiddleware, getUserVariableExpenses);
router
  .route("/:user/:sheetId/cash-expenses")
  .get(authMiddleware, getUserCashExpenses);
router.route("/:user/:sheetId/incomes").get(authMiddleware, getUserIncomes);
router.route("/:user/:sheetId/download").get(authMiddleware, getUserSheetDownload);

export default router;
