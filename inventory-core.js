(function (root) {
  "use strict";

  const SOURCES = ["Trên cấp", "Tăng gia", "Mua ngoài"];
  const MEALS = ["Sáng", "Trưa", "Chiều"];

  function fail(message) {
    throw new Error(message);
  }

  function validateDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) {
      fail("Ngày phải có định dạng YYYY-MM-DD.");
    }
    const [year, month, day] = value.split("-").map(Number);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    if (
      parsed.getUTCFullYear() !== year ||
      parsed.getUTCMonth() !== month - 1 ||
      parsed.getUTCDate() !== day
    ) {
      fail("Ngày không hợp lệ.");
    }
  }

  function asNumber(value, label, allowZero) {
    const number = Number(value);
    if (!Number.isFinite(number) || (allowZero ? number < 0 : number <= 0)) {
      fail(`${label} phải là số ${allowZero ? "không âm" : "lớn hơn 0"}.`);
    }
    return number;
  }

  function makeId(prefix) {
    if (root.crypto && typeof root.crypto.randomUUID === "function") {
      return `${prefix}-${root.crypto.randomUUID()}`;
    }
    return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  function cleanReceiptLines(lines) {
    if (!Array.isArray(lines) || lines.length === 0) {
      fail("Vui lòng nhập ít nhất một mặt hàng.");
    }
    return lines.map((line) => {
      const item = String(line.item || "").trim();
      const unit = String(line.unit || "").trim();
      const source = String(line.source || "").trim();
      if (!item || !unit) fail("Mặt hàng và đơn vị tính không được để trống.");
      if (!SOURCES.includes(source)) fail("Nguồn nhập không hợp lệ.");
      return {
        item,
        code: String(line.code || "").trim(),
        unit,
        documentQuantity:
          line.documentQuantity === "" || line.documentQuantity == null
            ? ""
            : asNumber(line.documentQuantity, "Số lượng chứng từ", true),
        quantity: asNumber(line.quantity, "Số lượng thực nhập", false),
        unitPrice: asNumber(line.unitPrice || 0, "Đơn giá", true),
        source,
        supplier: String(line.supplier || "").trim(),
        supplierAddress: String(line.supplierAddress || "").trim(),
      };
    });
  }

  function createReceipt(input) {
    const voucherNo = String(input.voucherNo || "").trim();
    if (!voucherNo) fail("Số phiếu nhập không được để trống.");
    validateDate(input.date);
    return {
      id: makeId("pnk"),
      voucherNo,
      date: input.date,
      receivedFrom: String(input.receivedFrom || "").trim(),
      accordingTo: String(input.accordingTo || "").trim(),
      deliveredBy: String(input.deliveredBy || "").trim(),
      note: String(input.note || "").trim(),
      items: cleanReceiptLines(input.items),
    };
  }

  function cleanIssueLines(lines) {
    if (!Array.isArray(lines) || lines.length === 0) {
      fail("Mỗi phiếu xuất cần ít nhất một mặt hàng.");
    }
    return lines.map((line) => {
      const item = String(line.item || "").trim();
      const unit = String(line.unit || "").trim();
      if (!item || !unit) fail("Mặt hàng và đơn vị tính không được để trống.");
      return {
        item,
        unit,
        requiredQuantity:
          line.requiredQuantity === "" || line.requiredQuantity == null
            ? ""
            : asNumber(line.requiredQuantity, "Số lượng phải xuất", true),
        quantity: asNumber(line.quantity, "Số lượng thực xuất", false),
        unitPrice: asNumber(line.unitPrice || 0, "Đơn giá", true),
        note: String(line.note || "").trim(),
      };
    });
  }

  function createIssue(input) {
    const voucherNo = String(input.voucherNo || "").trim();
    if (!voucherNo) fail("Số phiếu xuất không được để trống.");
    validateDate(input.date);
    if (!MEALS.includes(input.meal)) fail("Bữa ăn không hợp lệ.");
    return {
      id: makeId("pxk"),
      voucherNo,
      date: input.date,
      meal: input.meal,
      purpose: input.purpose === "other" ? "other" : "meal",
      reason: String(input.reason || "").trim(),
      recipient: String(input.recipient || "").trim(),
      unit: String(input.unit || "").trim(),
      troopCount: String(input.troopCount || "").trim(),
      warehouse: String(input.warehouse || "").trim(),
      items: cleanIssueLines(input.items),
    };
  }

  function itemKey(item, unit) {
    return `${String(item).trim().toLocaleLowerCase()}|${String(unit)
      .trim()
      .toLocaleLowerCase()}`;
  }

  function buildLedger(receipts, issues, selectedDate) {
    validateDate(selectedDate);
    const rows = new Map();
    const ensureRow = (item, unit) => {
      const key = itemKey(item, unit);
      if (!rows.has(key)) {
        rows.set(key, {
          item,
          unit,
          price: 0,
          openingQuantity: 0,
          openingValue: 0,
          incoming: Object.fromEntries(SOURCES.map((source) => [source, 0])),
          incomingValue: 0,
          mealIssues: Object.fromEntries(MEALS.map((meal) => [meal, 0])),
          otherIssues: 0,
          issueValue: 0,
        });
      }
      return rows.get(key);
    };

    const earlierReceipts = receipts
      .filter((record) => record.date < selectedDate)
      .sort((a, b) => a.date.localeCompare(b.date));
    const earlierIssues = issues
      .filter((record) => record.date < selectedDate)
      .sort((a, b) => a.date.localeCompare(b.date));

    earlierReceipts.forEach((receipt) => {
      receipt.items.forEach((line) => {
        const row = ensureRow(line.item, line.unit);
        row.openingQuantity += Number(line.quantity);
        row.price = Number(line.unitPrice || row.price || 0);
      });
    });
    earlierIssues.forEach((issue) => {
      issue.items.forEach((line) => {
        const row = ensureRow(line.item, line.unit);
        row.openingQuantity -= Number(line.quantity);
        row.price = Number(line.unitPrice || row.price || 0);
      });
    });
    rows.forEach((row) => {
      row.openingValue = row.openingQuantity * row.price;
    });

    receipts
      .filter((record) => record.date === selectedDate)
      .forEach((receipt) => {
        receipt.items.forEach((line) => {
          const row = ensureRow(line.item, line.unit);
          const quantity = Number(line.quantity);
          row.incoming[line.source] += quantity;
          row.incomingValue += quantity * Number(line.unitPrice || 0);
          row.price = Number(line.unitPrice || row.price || 0);
        });
      });
    issues
      .filter((record) => record.date === selectedDate)
      .forEach((issue) => {
        issue.items.forEach((line) => {
          const row = ensureRow(line.item, line.unit);
          const quantity = Number(line.quantity);
          if (issue.purpose === "other") row.otherIssues += quantity;
          else row.mealIssues[issue.meal] += quantity;
          row.issueValue += quantity * Number(line.unitPrice || row.price || 0);
        });
      });

    return Array.from(rows.values())
      .map((row, index) => {
        const incomingQuantity = Object.values(row.incoming).reduce(
          (sum, quantity) => sum + quantity,
          0,
        );
        const mealQuantity = Object.values(row.mealIssues).reduce(
          (sum, quantity) => sum + quantity,
          0,
        );
        const issueQuantity = mealQuantity + row.otherIssues;
        const closingQuantity =
          row.openingQuantity + incomingQuantity - issueQuantity;
        return {
          ...row,
          number: index + 1,
          incomingQuantity,
          incomingAmount: row.incomingValue,
          mealQuantity,
          issueQuantity,
          closingQuantity,
          closingValue: closingQuantity * row.price,
        };
      })
      .sort((a, b) => a.item.localeCompare(b.item, "vi"));
  }

  function buildPurchases(receipts, receiptId) {
    return receipts
      .filter((receipt) => !receiptId || receipt.id === receiptId)
      .flatMap((receipt) =>
        receipt.items
          .filter((line) => line.source === "Mua ngoài")
          .map((line, index) => ({
            receiptId: receipt.id,
            receiptNo: receipt.voucherNo,
            date: receipt.date,
            lineNumber: index + 1,
            supplier: line.supplier || receipt.receivedFrom,
            supplierAddress: line.supplierAddress || "",
            item: line.item,
            code: line.code,
            unit: line.unit,
            quantity: Number(line.quantity),
            unitPrice: Number(line.unitPrice || 0),
            amount: Number(line.quantity) * Number(line.unitPrice || 0),
          })),
      )
      .sort((a, b) => a.date.localeCompare(b.date) || a.receiptNo.localeCompare(b.receiptNo));
  }

  function validateState(value) {
    if (
      !value ||
      value.version !== 1 ||
      !Array.isArray(value.receipts) ||
      !Array.isArray(value.issues)
    ) {
      fail("Tệp sao lưu không đúng định dạng của ứng dụng.");
    }
    const receipts = value.receipts.map((receipt) => {
      if (!receipt || !Array.isArray(receipt.items)) {
        fail("Tệp sao lưu có phiếu nhập không hợp lệ.");
      }
      const validated = createReceipt(receipt);
      return { ...validated, id: String(receipt.id || validated.id) };
    });
    const issues = value.issues.map((issue) => {
      if (!issue || !Array.isArray(issue.items)) {
        fail("Tệp sao lưu có phiếu xuất không hợp lệ.");
      }
      const validated = createIssue(issue);
      return { ...validated, id: String(issue.id || validated.id) };
    });
    return {
      version: 1,
      receipts,
      issues,
      statementProfile:
        value.statementProfile && typeof value.statementProfile === "object"
          ? {
              buyer: String(value.statementProfile.buyer || ""),
              department: String(value.statementProfile.department || ""),
              debt: String(value.statementProfile.debt || ""),
              credit: String(value.statementProfile.credit || ""),
            }
          : {},
    };
  }

  const api = {
    SOURCES,
    MEALS,
    buildLedger,
    buildPurchases,
    createIssue,
    createReceipt,
    validateDate,
    validateState,
  };
  root.InventoryCore = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
