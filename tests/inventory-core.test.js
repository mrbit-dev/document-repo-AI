const test = require("node:test");
const assert = require("node:assert/strict");
const Core = require("../inventory-core.js");

test("purchases are linked to pnk and include only Mua ngoài lines", () => {
  const receipt = Core.createReceipt({
    voucherNo: "PN-01",
    date: "2026-05-01",
    receivedFrom: "Ban Hậu Cần",
    items: [
      { item: "Gạo", unit: "kg", quantity: 10, unitPrice: 20000, source: "Mua ngoài", supplier: "Chợ A" },
      { item: "Muối", unit: "kg", quantity: 2, unitPrice: 0, source: "Trên cấp" },
    ],
  });
  const purchases = Core.buildPurchases([receipt]);
  assert.equal(purchases.length, 1);
  assert.equal(purchases[0].receiptId, receipt.id);
  assert.equal(purchases[0].receiptNo, "PN-01");
  assert.equal(purchases[0].amount, 200000);
  assert.equal(purchases[0].supplier, "Chợ A");
});

test("ledger rolls receipts and PXK issues forward by date and source", () => {
  const receipt = Core.createReceipt({
    voucherNo: "PN-01",
    date: "2026-05-01",
    items: [
      { item: "Gạo", unit: "kg", quantity: 10, unitPrice: 20000, source: "Mua ngoài" },
      { item: "Gạo", unit: "kg", quantity: 2, unitPrice: 0, source: "Trên cấp" },
    ],
  });
  const issue = Core.createIssue({
    voucherNo: "PX-01",
    date: "2026-05-02",
    meal: "Trưa",
    purpose: "meal",
    reason: "Xuất ăn bữa trưa",
    items: [{ item: "Gạo", unit: "kg", quantity: 3, unitPrice: 20000 }],
  });
  assert.equal(issue.reason, "Xuất ăn bữa trưa");
  const rows = Core.buildLedger([receipt], [issue], "2026-05-02");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].openingQuantity, 12);
  assert.equal(rows[0].incoming["Trên cấp"], 0);
  assert.equal(rows[0].mealIssues["Trưa"], 3);
  assert.equal(rows[0].closingQuantity, 9);
});

test("invalid dates and quantities are rejected", () => {
  assert.throws(() => Core.createReceipt({
    voucherNo: "PN-02",
    date: "2026-02-30",
    items: [{ item: "Gạo", unit: "kg", quantity: 1, source: "Mua ngoài" }],
  }), /Ngày/);
  assert.throws(() => Core.createIssue({
    voucherNo: "PX-02",
    date: "2026-05-02",
    meal: "Chiều",
    items: [{ item: "Gạo", unit: "kg", quantity: 0 }],
  }), /Số lượng/);
});

test("ledger reports both meal and other issues", () => {
  const receipts = [Core.createReceipt({
    voucherNo: "PN-03",
    date: "2026-06-01",
    items: [{ item: "Muối", unit: "kg", quantity: 8, unitPrice: 10, source: "Tăng gia" }],
  })];
  const issues = [
    Core.createIssue({ voucherNo: "PX-03", date: "2026-06-01", meal: "Sáng", items: [{ item: "Muối", unit: "kg", quantity: 2 }] }),
    Core.createIssue({ voucherNo: "PX-04", date: "2026-06-01", meal: "Chiều", purpose: "other", items: [{ item: "Muối", unit: "kg", quantity: 1 }] }),
  ];
  const [row] = Core.buildLedger(receipts, issues, "2026-06-01");
  assert.equal(row.incoming["Tăng gia"], 8);
  assert.equal(row.mealQuantity, 2);
  assert.equal(row.otherIssues, 1);
  assert.equal(row.closingQuantity, 5);
});

test("backup restore validates nested records and preserves their IDs", () => {
  const receipt = Core.createReceipt({
    voucherNo: "PN-05",
    date: "2026-06-02",
    items: [{ item: "Đậu", unit: "kg", quantity: 2, source: "Trên cấp" }],
  });
  const state = Core.validateState({
    version: 1,
    receipts: [receipt],
    issues: [],
    statementProfile: { buyer: "Người mua" },
  });
  assert.equal(state.receipts[0].id, receipt.id);
  assert.equal(state.statementProfile.buyer, "Người mua");
  assert.throws(() => Core.validateState({
    version: 1,
    receipts: [{ id: "broken", items: [] }],
    issues: [],
  }), /Số phiếu nhập/);
});
