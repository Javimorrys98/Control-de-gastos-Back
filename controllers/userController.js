import Hojas from "../models/Hojas.js";
import Categorias from "../models/Categorias.js";
import Pagadores from "../models/Pagadores.js";
import Plantillas from "../models/Plantillas.js"
import Gasto from "../models/Gasto.js";
import GastoRecurrente from "../models/GastoRecurrente.js";
import Ingreso from "../models/Ingreso.js";
import JSZip from "jszip";
import { generateSheetPdf } from "../utils/sheetPdfGenerator.js";

const getUserSheets = async (req, res) => {
  const { user } = req.params;

  if (user !== req.user._id.toString()) {
    const error = new Error("Acceso denegado");
    return res.status(400).json({ msg: error.message });
  }

  try {
    const query = { user };
    const sheets = await Hojas.find(query).sort({ date: "asc" });

    res.json(sheets);
  } catch (error) {
    console.log(error);
  }
};

const getUserCategories = async (req, res) => {
  const { user } = req.params;

  if (user !== req.user._id.toString()) {
    const error = new Error("Acceso denegado");
    return res.status(400).json({ msg: error.message });
  }

  try {
    const query = { user, isActive: true };
    const categories = await Categorias.find(query);

    res.json(categories);
  } catch (error) {
    console.log(error);
  }
};

const getUserPayers = async (req, res) => {
  const { user } = req.params;

  if (user !== req.user._id.toString()) {
    const error = new Error("Acceso denegado");
    return res.status(400).json({ msg: error.message });
  }

  try {
    const query = { user, isActive: true };
    const payers = await Pagadores.find(query);

    res.json(payers);
  } catch (error) {
    console.log(error);
  }
};

const getUserTemplates = async (req, res) => {
  const { user } = req.params;

  if (user !== req.user._id.toString()) {
    const error = new Error("Acceso denegado");
    return res.status(400).json({ msg: error.message });
  }

  try {
    const query = { user, isActive: true };
    const templates = await Plantillas.find(query)
      .populate({
          path: "category",
          select: "name",
        });

    res.json(templates);
  } catch (error) {
    console.log(error);
  }
};

const getUserRecurringExpenses = async (req, res) => {
  const { user } = req.params;

  if (user !== req.user._id.toString()) {
    const error = new Error("Acceso denegado");
    return res.status(400).json({ msg: error.message });
  }

  try {
    const query = { user, isActive: true };
    const recurringExpenses = await GastoRecurrente.find(query)
      .populate({
        path: "category",
        select: "name",
      })
      .populate({
        path: "payer",
        select: "name",
      });

    res.json(recurringExpenses);
  } catch (error) {
    console.log(error);
  }
};

const getUserFixedExpenses = async (req, res) => {
  const { user, sheetId } = req.params;

  if (user !== req.user._id.toString()) {
    const error = new Error("Acceso denegado");
    return res.status(400).json({ msg: error.message });
  }

  try {
    const query = { sheetId, type: "fixed" };
    const fixedEspenses = await Gasto.find(query)
      .populate({
        path: "category",
        select: "name",
      })
      .populate({
        path: "payer",
        select: "name",
      });

    res.json(fixedEspenses);
  } catch (error) {
    console.log(error);
  }
};

const getUserVariableExpenses = async (req, res) => {
  const { user, sheetId } = req.params;

  if (user !== req.user._id.toString()) {
    const error = new Error("Acceso denegado");
    return res.status(400).json({ msg: error.message });
  }

  try {
    const query = { sheetId, type: "variable" };
    const fixedEspenses = await Gasto.find(query)
      .populate({
        path: "category",
        select: "name",
      })
      .populate({
        path: "payer",
        select: "name",
      });

    res.json(fixedEspenses);
  } catch (error) {
    console.log(error);
  }
};

const getUserCashExpenses = async (req, res) => {
  const { user, sheetId } = req.params;

  if (user !== req.user._id.toString()) {
    const error = new Error("Acceso denegado");
    return res.status(400).json({ msg: error.message });
  }

  try {
    const query = { sheetId, type: "cash" };
    const fixedEspenses = await Gasto.find(query)
      .populate({
        path: "category",
        select: "name",
      })
      .populate({
        path: "payer",
        select: "name",
      });

    res.json(fixedEspenses);
  } catch (error) {
    console.log(error);
  }
};

const getUserIncomes = async (req, res) => {
  const { user, sheetId } = req.params;

  if (user !== req.user._id.toString()) {
    const error = new Error("Acceso denegado");
    return res.status(400).json({ msg: error.message });
  }

  try {
    const query = { sheetId };
    const incomes = await Ingreso.find(query);

    res.json(incomes);
  } catch (error) {
    console.log(error);
  }
};

const getUserSheetDownload = async (req, res) => {
  const { user } = req.params;

  if (user !== req.user._id.toString()) {
    const error = new Error("Acceso denegado");
    return res.status(400).json({ msg: error.message });
  }

  try {
    const requestedSheetIds = req.body?.sheetIds;
    if (
      !Array.isArray(requestedSheetIds) ||
      requestedSheetIds.length === 0 ||
      !requestedSheetIds.every((sheetId) => typeof sheetId === "string" && /^[a-f\d]{24}$/i.test(sheetId))
    ) {
      return res.status(400).json({ msg: "Debes proporcionar una lista válida de IDs de hojas." });
    }

    const sheetIds = [...new Set(requestedSheetIds)];
    const sheets = await Hojas.find({ _id: { $in: sheetIds }, user }).lean();
    if (sheets.length !== sheetIds.length) {
      return res.status(404).json({ msg: "Una o más hojas no existen." });
    }

    const sheetsById = new Map(sheets.map((sheet) => [sheet._id.toString(), sheet]));
    const [expenses, incomes] = await Promise.all([
      Gasto.find({ sheetId: { $in: sheetIds }, type: { $in: ["fixed", "variable", "cash"] } })
        .populate("category", "name")
        .populate("payer", "name")
        .lean(),
      Ingreso.find({ sheetId: { $in: sheetIds } }).lean(),
    ]);
    const generateForSheet = async (sheetId) => {
      const sheet = sheetsById.get(sheetId);
      const sheetExpenses = expenses.filter((expense) => expense.sheetId.toString() === sheetId);
      const sheetIncomes = incomes.filter((income) => income.sheetId.toString() === sheetId);

      return generateSheetPdf({
        sheet,
        expenses: sheetExpenses,
        incomes: sheetIncomes,
      });
    };

    if (sheetIds.length === 1) {
      const { buffer, filename } = await generateForSheet(sheetIds[0]);

      res.set({
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": buffer.length,
      });
      return res.send(buffer);
    }

    const zip = new JSZip();
    for (const sheetId of sheetIds) {
      const { buffer, filename } = await generateForSheet(sheetId);

      zip.file(filename.replace(/\.pdf$/i, `-${sheetId}.pdf`), buffer);
    }

    const buffer = await zip.generateAsync({
      type: "nodebuffer",
      compression: "DEFLATE",
      compressionOptions: { level: 6 },
    });
    const filename = `hojas-de-gastos-${new Date().toISOString().slice(0, 10)}.zip`;

    res.set({
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Content-Length": buffer.length,
    });
    return res.send(buffer);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ msg: "No se pudo generar la descarga de las hojas." });
  }
};

const createPayer = async (req, res) => {
  const payer = req.body;
  payer.user = req.user._id.toString();

  try {
    const newPayer = new Pagadores(sheet);
    const result = await newPayer.save();

    res.json({
      msg: "Pagador creada correctamente.",
    });
  } catch (error) {
    console.log(error);
  }
};

const createCategory = async (req, res) => {
  const category = req.body;
  category.user = req.user._id.toString();

  try {
    const newCategory = new Categorias(sheet);
    const result = await newCategory.save();

    res.json({
      msg: "Categoría creada correctamente.",
    });
  } catch (error) {
    console.log(error);
  }
};

export {
  getUserSheets,
  getUserCategories,
  getUserPayers,
  getUserTemplates,
  getUserRecurringExpenses,
  createPayer,
  createCategory,
  getUserFixedExpenses,
  getUserVariableExpenses,
  getUserCashExpenses,
  getUserIncomes,
  getUserSheetDownload,
};
