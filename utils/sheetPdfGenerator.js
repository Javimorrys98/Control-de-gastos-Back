import { readFile } from "node:fs/promises";

const logoBuffer = await readFile(new URL("../assets/logo.png", import.meta.url));
const logoDataUri = `data:image/png;base64,${logoBuffer.toString("base64")}`;

const palette = {
  ink: "#302B35",
  muted: "#746E79",
  purple: "#9B83B5",
  deepPurple: "#665477",
  palePurple: "#F3EFF7",
  income: "#397D69",
  border: "#E6E1E9",
};

export const generateSheetPdf = async ({ sheet, expenses, incomes }) => {
  const pdfmakeModule = await import("pdfmake/build/pdfmake.js");
  const fontsModule = await import("pdfmake/build/vfs_fonts.js");
  const pdfmake = pdfmakeModule.default;

  pdfmake.addVirtualFileSystem(fontsModule.default);

  const hasMultiplePayers =
    new Set(expenses.map((expense) => expense.payer?._id?.toString()).filter(Boolean)).size > 1;
  const expensesByType = {
    fixed: expenses.filter((expense) => expense.type === "fixed"),
    variable: expenses.filter((expense) => expense.type === "variable"),
    cash: expenses.filter((expense) => expense.type === "cash"),
  };
  const totalByType = (type) =>
    expensesByType[type].reduce((total, expense) => total + (Number(expense.amount) || 0), 0);
  const totalIncomes = incomes.reduce(
    (total, income) => total + (Number(income.amount) || 0),
    0,
  );
  const totalExpenses = totalByType("fixed") + totalByType("variable") + totalByType("cash");
  const savings = totalIncomes - totalExpenses;

  const formatCurrency = (amount) =>
    new Intl.NumberFormat("es-ES", {
      style: "currency",
      currency: "EUR",
      useGrouping: "always",
    })
      .format(amount)
      .replace(/\u00a0/g, "");
  const formatDate = (date) => {
    if (!date) return "-";
    const parsedDate = new Date(date);
    return Number.isNaN(parsedDate.getTime())
      ? String(date)
      : new Intl.DateTimeFormat("es-ES", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        }).format(parsedDate);
  };
  const escapeXml = (value) =>
    String(value).replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&apos;",
    })[character]);
  const reportTableLayout = {
    hLineWidth: (index) => (index === 0 ? 0 : 0.5),
    hLineColor: () => palette.border,
    vLineWidth: () => 0,
    paddingLeft: () => 7,
    paddingRight: () => 7,
    paddingTop: () => 6,
    paddingBottom: () => 6,
  };
  const sectionHeading = (title, total, accent, background = palette.palePurple) => ({
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="511" height="46" viewBox="0 0 511 46">
      <rect x="0.5" y="0.5" width="510" height="45" rx="8" fill="${background}"/>
      <circle cx="19" cy="23" r="5" fill="${accent}"/>
      <text x="33" y="28" font-family="Roboto" font-size="12" font-weight="700" fill="${palette.ink}">${escapeXml(title)}</text>
      <text x="495" y="28" text-anchor="end" font-family="Roboto" font-size="10" font-weight="700" fill="${palette.deepPurple}">${escapeXml(formatCurrency(total))}</text>
    </svg>`,
    width: 511,
    margin: [0, 17, 0, 8],
  });
  const roundedLabel = (title, width) => ({
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="28" viewBox="0 0 ${width} 28">
      <rect x="0.5" y="0.5" width="${width - 1}" height="27" rx="7" fill="${palette.palePurple}"/>
      <text x="12" y="18" font-family="Roboto" font-size="9" font-weight="700" fill="${palette.deepPurple}">${escapeXml(title)}</text>
    </svg>`,
    width,
  });
  const expenseTable = (rows) =>
    rows.length
      ? rows.map((expense) => {
          const row = [
            formatDate(expense.date),
            expense.description || "-",
            expense.category?.name || "-",
          ];
          if (hasMultiplePayers) row.push(expense.payer?.name || "-");
          row.push({ text: formatCurrency(Number(expense.amount) || 0), alignment: "right" });
          return row;
        })
      : [[
          { text: "Sin movimientos registrados.", colSpan: hasMultiplePayers ? 5 : 4, italics: true },
          {},
          {},
          {},
          ...(hasMultiplePayers ? [{}] : []),
        ]];
  const expenseBreakdown = (rows) => {
    const summarize = (field) => {
      const totals = new Map();
      rows.forEach((expense) => {
        const name = expense[field]?.name || "Sin asignar";
        totals.set(name, (totals.get(name) || 0) + (Number(expense.amount) || 0));
      });
      return [...totals.entries()].sort(([nameA], [nameB]) => nameA.localeCompare(nameB, "es"));
    };
    const categoryTotals = summarize("category");
    const payerTotals = hasMultiplePayers ? summarize("payer") : [];
    const summaryTable = (title, totals, emptyMessage) => ({
      width: "*",
      stack: [
        { ...roundedLabel(title, hasMultiplePayers ? 247 : 511), margin: [0, 0, 0, 5] },
        {
          table: {
            widths: ["*", "auto"],
            body: [
              [
                { text: "Concepto", style: "summaryTableHeader" },
                { text: "Total", style: "summaryTableHeader", alignment: "right" },
              ],
              ...(totals.length
                ? totals.map(([name, total]) => [
                    name,
                    { text: formatCurrency(total), alignment: "right" },
                  ])
                : [[{ text: emptyMessage, colSpan: 2, italics: true, color: palette.muted }, {}]]),
            ],
          },
          layout: reportTableLayout,
        },
      ],
    });

    return {
      columns: [
        summaryTable("Por categoría", categoryTotals, "Sin categorías"),
        ...(hasMultiplePayers
          ? [summaryTable("Por pagador", payerTotals, "Sin pagadores")]
          : []),
      ],
      columnGap: 16,
      margin: [0, 12, 0, 0],
    };
  };
  const incomeRows = incomes.length
    ? incomes.map((income) => [
        formatDate(income.date),
        income.description || "-",
        { text: formatCurrency(Number(income.amount) || 0), alignment: "right" },
      ])
    : [[{ text: "Sin movimientos registrados.", colSpan: 3, italics: true }, {}, {}]];
  const expenseSection = (title, rows, total, accent) => [
    sectionHeading(title, total, accent),
    {
      table: {
        headerRows: 1,
        widths: hasMultiplePayers ? [65, "*", 85, 75, 75] : [65, "*", 85, 75],
        body: [
          [
            { text: "Fecha", style: "tableHeader" },
            { text: "Concepto", style: "tableHeader" },
            { text: "Categoría", style: "tableHeader" },
            ...(hasMultiplePayers ? [{ text: "Pagador", style: "tableHeader" }] : []),
            { text: "Importe", style: "tableHeader", alignment: "right" },
          ],
          ...expenseTable(rows),
        ],
      },
      layout: reportTableLayout,
    },
    expenseBreakdown(rows),
  ];

  const reportDate = new Intl.DateTimeFormat("es-ES", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date());
  const balanceCard = (x, y, width, height, label, amount, background, accent, valueSize = 16) => `
    <g>
      <rect x="${x}" y="${y}" width="${width}" height="${height}" rx="8" fill="${background}"/>
      <rect x="${x + 1}" y="${y + 10}" width="4" height="${height - 20}" rx="2" fill="${accent}"/>
      <text x="${x + 15}" y="${y + height / 2 + 4}" font-family="Roboto" font-size="10" font-weight="700" fill="${palette.ink}">${escapeXml(label.toUpperCase())}</text>
      <text x="${x + width - 15}" y="${y + height / 2 + 4}" text-anchor="end" font-family="Roboto" font-size="${valueSize}" font-weight="700" fill="${accent}">${escapeXml(formatCurrency(amount))}</text>
    </g>`;
  const metricCardsSvg = [
    balanceCard(0, 0, 511, 56, "Ingresos", totalIncomes, "#EFF6F2", palette.income),
    `<text x="0" y="81" font-family="Roboto" font-size="8" font-weight="700" letter-spacing="0.5" fill="${palette.muted}">GASTOS POR TIPO</text>`,
    balanceCard(0, 92, 163, 58, "Fijos", totalByType("fixed"), palette.palePurple, palette.purple, 14),
    balanceCard(174, 92, 163, 58, "Variables", totalByType("variable"), palette.palePurple, palette.purple, 14),
    balanceCard(348, 92, 163, 58, "Efectivo", totalByType("cash"), palette.palePurple, palette.purple, 14),
    balanceCard(0, 163, 511, 50, "Total gastos", totalExpenses, "#F3EFF7", palette.deepPurple),
    balanceCard(
      0,
      226,
      511,
      64,
      "Ahorro del período",
      savings,
      savings >= 0 ? "#EFF6F2" : "#F9EEEE",
      savings >= 0 ? palette.income : "#A34F58",
      20,
    ),
  ].join("");
  const reportHeaderSvg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="511" height="72" viewBox="0 0 511 72">
    <rect x="0.5" y="0.5" width="510" height="71" rx="8" fill="${palette.palePurple}"/>
    <text x="20" y="29" font-family="Roboto" font-size="14" font-weight="700" fill="${palette.ink}">INFORME DE GASTOS</text>
    <text x="20" y="51" font-family="Roboto" font-size="9" fill="${palette.muted}">Fecha de generación del informe: ${escapeXml(reportDate)}</text>
    <image x="378" y="11" width="117" height="50" preserveAspectRatio="xMidYMid meet" xlink:href="${logoDataUri}"/>
  </svg>`;
  const safeSheetName = sheet.name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || sheet._id.toString();
  const pdf = pdfmake.createPdf({
    pageSize: "A4",
    pageMargins: [42, 48, 42, 48],
    defaultStyle: { font: "Roboto", fontSize: 9, color: palette.ink },
    info: {
      title: `Informe de gastos - ${sheet.name}`,
      subject: "Resumen de ingresos y gastos",
    },
    styles: {
      reportTitle: { fontSize: 22, bold: true, color: palette.ink, margin: [0, 3, 0, 0] },
      sectionHeading: { fontSize: 11, bold: true, color: palette.ink },
      tableHeader: { fontSize: 8, bold: true, color: palette.deepPurple },
      summaryTableHeader: { fontSize: 8, bold: true, color: palette.deepPurple },
      footer: { fontSize: 8, color: palette.muted },
    },
    content: [
      { svg: reportHeaderSvg, width: 511, margin: [0, 0, 0, 14] },
      { text: sheet.name, style: "reportTitle", margin: [0, 0, 0, 12] },
      { text: "Balance del período", style: "sectionHeading", margin: [0, 0, 0, 7] },
      {
        svg: `<svg xmlns="http://www.w3.org/2000/svg" width="511" height="290" viewBox="0 0 511 290">${metricCardsSvg}</svg>`,
        width: 511,
        margin: [0, 0, 0, 14],
      },
      sectionHeading("Ingresos", totalIncomes, palette.income, "#E4F1EA"),
      {
        table: {
          headerRows: 1,
          widths: [75, "*", 90],
          body: [[
            { text: "Fecha", style: "tableHeader" },
            { text: "Concepto", style: "tableHeader" },
            { text: "Importe", style: "tableHeader", alignment: "right" },
          ], ...incomeRows],
        },
        layout: reportTableLayout,
      },
      ...expenseSection("Gastos fijos", expensesByType.fixed, totalByType("fixed"), palette.purple),
      ...expenseSection("Gastos variables", expensesByType.variable, totalByType("variable"), palette.purple),
      ...expenseSection("Gastos en efectivo", expensesByType.cash, totalByType("cash"), palette.purple),
    ],
    footer: (currentPage, pageCount) => ({
      columns: [
        { text: sheet.name, style: "footer" },
        { text: `Página ${currentPage} de ${pageCount}`, style: "footer", alignment: "right" },
      ],
      margin: [42, 18, 42, 0],
    }),
  });
  const buffer = await new Promise((resolve, reject) => {
    pdf.getBuffer((result) => {
      if (result instanceof Error) {
        reject(result);
      } else {
        resolve(result);
      }
    });
  });

  return {
    buffer,
    filename: `hoja-${safeSheetName}.pdf`,
  };
};