(function () {
  "use strict";

  const Core = window.InventoryCore;
  const STORAGE_KEY = "so-theo-doi-ton-kho-v1";
  const MAX_LINES = 48;
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  let toastTimer;
  let state = loadState();

  function emptyState() {
    return { version: 1, receipts: [], issues: [], statementProfile: {} };
  }

  function loadState() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? Core.validateState(JSON.parse(saved)) : emptyState();
    } catch (error) {
      console.error("Could not load local inventory data.", error);
      showToast("Không đọc được dữ liệu đã lưu; hãy khôi phục từ tệp sao lưu nếu có.");
      return emptyState();
    }
  }

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (error) {
      showToast("Không lưu được dữ liệu trên trình duyệt. Hãy sao lưu hoặc giải phóng dung lượng.");
      console.error("Could not persist inventory data.", error);
      return false;
    }
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, (character) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    })[character]);
  }

  function number(value) {
    const result = Number(value || 0);
    return Number.isFinite(result) ? result : 0;
  }

  function formatNumber(value) {
    return number(value).toLocaleString("vi-VN", { maximumFractionDigits: 3 });
  }

  function formatMoney(value) {
    return number(value).toLocaleString("vi-VN", { maximumFractionDigits: 0 });
  }

  function formatDate(value) {
    if (!value) return "";
    const [year, month, day] = value.split("-");
    return `${day}/${month}/${year}`;
  }

  function showToast(message) {
    const toast = document.getElementById("toast");
    toast.textContent = message;
    toast.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("visible"), 3200);
  }

  function showError(error) {
    showToast(error instanceof Error ? error.message : String(error));
  }

  function setView(viewName) {
    document.querySelectorAll(".tab").forEach((tab) => {
      tab.classList.toggle("active", tab.dataset.view === viewName);
    });
    document.querySelectorAll(".view").forEach((view) => {
      view.classList.toggle("active", view.id === `view-${viewName}`);
    });
    renderAll();
  }

  function newCellInput(type, name, value, options) {
    const element = document.createElement(type === "select" ? "select" : "input");
    element.dataset.field = name;
    if (type !== "select") {
      element.type = type || "text";
      element.autocomplete = "off";
      element.value = value == null ? "" : value;
      if (options && options.list) element.setAttribute("list", options.list);
      if (options && options.placeholder) element.placeholder = options.placeholder;
      if (options && options.step) element.step = options.step;
      if (options && options.inputMode) element.inputMode = options.inputMode;
    } else {
      options.values.forEach((optionValue) => {
        const option = document.createElement("option");
        option.value = optionValue;
        option.textContent = optionValue;
        element.append(option);
      });
      element.value = value || options.values[0];
    }
    return element;
  }

  function appendLine(tbody, kind, initial) {
    if (tbody.children.length >= MAX_LINES) {
      showToast(`Mỗi phiếu tối đa ${MAX_LINES} dòng theo mẫu.`);
      return;
    }
    const data = initial || {};
    const row = document.createElement("tr");
    const fields = kind === "receipt"
      ? [
          ["item", "text", data.item, { list: "item-suggestions", placeholder: "Tên hàng" }],
          ["code", "text", data.code, { placeholder: "Mã" }],
          ["unit", "text", data.unit, { placeholder: "ĐVT" }],
          ["documentQuantity", "number", data.documentQuantity, { step: "any", placeholder: "SL chứng từ" }],
          ["quantity", "number", data.quantity, { step: "any", placeholder: "Thực nhập" }],
          ["source", "select", data.source || "Mua ngoài", { values: Core.SOURCES }],
          ["unitPrice", "number", data.unitPrice, { step: "any", placeholder: "Đơn giá" }],
          ["supplier", "text", data.supplier, { placeholder: "Người bán" }],
          ["supplierAddress", "text", data.supplierAddress, { placeholder: "Địa chỉ mua hàng" }],
        ]
      : [
          ["item", "text", data.item, { list: "item-suggestions", placeholder: "Tên hàng" }],
          ["unit", "text", data.unit, { placeholder: "ĐVT" }],
          ["requiredQuantity", "number", data.requiredQuantity, { step: "any", placeholder: "Phải xuất" }],
          ["quantity", "number", data.quantity, { step: "any", placeholder: "Thực xuất" }],
          ["unitPrice", "number", data.unitPrice, { step: "any", placeholder: "Đơn giá" }],
          ["note", "text", data.note, { placeholder: "Ghi chú" }],
        ];
    const numberCell = document.createElement("td");
    numberCell.className = "line-number";
    numberCell.textContent = String(tbody.children.length + 1);
    row.append(numberCell);
    fields.forEach(([name, type, value, options]) => {
      const cell = document.createElement("td");
      cell.append(newCellInput(type, name, value, options));
      row.append(cell);
    });
    const amountCell = document.createElement("td");
    amountCell.className = "line-amount";
    amountCell.textContent = formatMoney(number(data.quantity) * number(data.unitPrice));
    row.append(amountCell);
    const removeCell = document.createElement("td");
    removeCell.className = "no-print";
    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "remove-line";
    removeButton.dataset.removeLine = "";
    removeButton.textContent = "×";
    removeButton.setAttribute("aria-label", "Xóa dòng");
    removeCell.append(removeButton);
    row.append(removeCell);
    tbody.append(row);
  }

  function renumberRows(tbody) {
    Array.from(tbody.rows).forEach((row, index) => {
      row.querySelector(".line-number").textContent = String(index + 1);
    });
  }

  function getLineValues(tbody) {
    return Array.from(tbody.rows).map((row) => {
      const values = {};
      row.querySelectorAll("[data-field]").forEach((field) => {
        values[field.dataset.field] = field.value.trim();
      });
      return values;
    }).filter((line) => Object.values(line).some(Boolean));
  }

  function buildItemSuggestions() {
    const pairs = new Map();
    [...state.receipts, ...state.issues].forEach((record) => {
      record.items.forEach((line) => {
        pairs.set(`${line.item}|${line.unit}`, { item: line.item, unit: line.unit });
      });
    });
    const datalist = document.getElementById("item-suggestions");
    datalist.replaceChildren();
    pairs.forEach((line) => {
      const option = document.createElement("option");
      option.value = line.item;
      option.label = `${line.item} (${line.unit})`;
      datalist.append(option);
    });
  }

  function renderLedger() {
    const selectedDate = document.getElementById("ledger-date").value || today;
    document.getElementById("ledger-print-date").textContent =
      `Ngày ${Number(selectedDate.slice(8, 10))} tháng ${Number(selectedDate.slice(5, 7))} năm ${selectedDate.slice(0, 4)}`;
    const rows = Core.buildLedger(state.receipts, state.issues, selectedDate);
    const body = document.getElementById("ledger-rows");
    body.replaceChildren();
    const totals = {
      openingQuantity: 0,
      openingValue: 0,
      incoming: Object.fromEntries(Core.SOURCES.map((source) => [source, 0])),
      incomingQuantity: 0,
      incomingAmount: 0,
      mealQuantity: 0,
      mealValue: 0,
      otherIssues: 0,
      otherValue: 0,
      issueQuantity: 0,
      issueValue: 0,
      closingQuantity: 0,
      closingValue: 0,
    };
    rows.forEach((row) => {
      Core.SOURCES.forEach((source) => { totals.incoming[source] += row.incoming[source]; });
      const tr = document.createElement("tr");
      const mealValue = row.mealQuantity * row.price;
      const otherValue = row.otherIssues * row.price;
      const values = [
        row.number, row.item, row.unit, formatMoney(row.price),
        formatNumber(row.openingQuantity), formatMoney(row.openingValue),
        formatNumber(row.incoming["Trên cấp"]), formatNumber(row.incoming["Mua ngoài"]),
        "0", formatNumber(row.incoming["Tăng gia"]), formatMoney(row.incomingAmount),
        formatNumber(row.incomingQuantity), formatMoney(row.incomingAmount),
        formatNumber(row.mealQuantity), formatMoney(mealValue),
        formatNumber(row.otherIssues), formatMoney(otherValue), formatNumber(row.issueQuantity),
        formatMoney(row.issueValue), formatDate(selectedDate), "", "", "", "", "", "", "",
      ];
      values.forEach((value) => {
        const td = document.createElement("td");
        td.textContent = value;
        tr.append(td);
      });
      body.append(tr);
      totals.openingQuantity += row.openingQuantity;
      totals.openingValue += row.openingValue;
      totals.incomingQuantity += row.incomingQuantity;
      totals.incomingAmount += row.incomingAmount;
      totals.mealQuantity += row.mealQuantity;
      totals.mealValue += mealValue;
      totals.otherIssues += row.otherIssues;
      totals.otherValue += otherValue;
      totals.issueQuantity += row.issueQuantity;
      totals.issueValue += row.issueValue;
      totals.closingQuantity += row.closingQuantity;
      totals.closingValue += row.closingValue;
    });
    const foot = document.getElementById("ledger-totals");
    foot.replaceChildren();
    const totalValues = [
      "", "Cộng", "", "", formatNumber(totals.openingQuantity), formatMoney(totals.openingValue),
      formatNumber(totals.incoming["Trên cấp"]), formatNumber(totals.incoming["Mua ngoài"]),
      "0", formatNumber(totals.incoming["Tăng gia"]), formatMoney(totals.incomingAmount),
      formatNumber(totals.incomingQuantity), formatMoney(totals.incomingAmount),
      formatNumber(totals.mealQuantity), formatMoney(totals.mealValue),
      formatNumber(totals.otherIssues), formatMoney(totals.otherValue),
      formatNumber(totals.issueQuantity), formatMoney(totals.issueValue),
      formatDate(selectedDate), "", "", "", "", "", "", "",
    ];
    const row = document.createElement("tr");
    totalValues.forEach((value) => {
      const td = document.createElement("td");
      td.textContent = value;
      row.append(td);
    });
    foot.append(row);

    const stockBody = document.getElementById("closing-stock-rows");
    stockBody.replaceChildren();
    rows.forEach((item) => {
      const stockRow = document.createElement("tr");
      [item.item, item.unit, formatNumber(item.closingQuantity), formatMoney(item.closingValue)]
        .forEach((value) => {
          const cell = document.createElement("td");
          cell.textContent = value;
          stockRow.append(cell);
        });
      stockBody.append(stockRow);
    });
  }

  function receiptTotals(receipt) {
    return receipt.items.reduce((sum, line) => sum + number(line.quantity) * number(line.unitPrice), 0);
  }

  function renderReceiptRecords() {
    const target = document.getElementById("receipt-records");
    target.replaceChildren();
    [...state.receipts].sort((a, b) => b.date.localeCompare(a.date)).forEach((receipt) => {
      const row = document.createElement("tr");
      const totalQuantity = receipt.items.reduce((sum, line) => sum + number(line.quantity), 0);
      const sources = [...new Set(receipt.items.map((line) => line.source))].join(", ");
      [
        formatDate(receipt.date), receipt.voucherNo, sources,
        receipt.items.map((line) => line.item).join(", "),
        formatNumber(totalQuantity), formatMoney(receiptTotals(receipt)),
      ].forEach((value) => {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.append(cell);
      });
      const actionCell = document.createElement("td");
      const remove = document.createElement("button");
      remove.type = "button";
      remove.dataset.deleteReceipt = receipt.id;
      remove.textContent = "Xóa";
      actionCell.append(remove);
      row.append(actionCell);
      target.append(row);
    });
  }

  function renderIssueRecords() {
    const target = document.getElementById("issue-records");
    target.replaceChildren();
    [...state.issues].sort((a, b) => b.date.localeCompare(a.date)).forEach((issue) => {
      const row = document.createElement("tr");
      const quantity = issue.items.reduce((sum, line) => sum + number(line.quantity), 0);
      [
        formatDate(issue.date), issue.voucherNo, issue.meal,
        issue.reason || (issue.purpose === "other" ? "Xuất khác" : `Xuất ăn ${issue.meal.toLowerCase()}`),
        issue.items.map((line) => line.item).join(", "), formatNumber(quantity),
      ].forEach((value) => {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.append(cell);
      });
      const actionCell = document.createElement("td");
      const remove = document.createElement("button");
      remove.type = "button";
      remove.dataset.deleteIssue = issue.id;
      remove.textContent = "Xóa";
      actionCell.append(remove);
      row.append(actionCell);
      target.append(row);
    });
  }

  function renderReceiptPrint() {
    const saved = state.receipts[state.receipts.length - 1];
    const target = document.getElementById("pnk-print");
    if (!saved) {
      target.innerHTML = '<div class="form-heading"><div class="organization"><strong>TRUNG ĐOÀN 12</strong><br>TIỂU ĐOÀN 6</div><div class="form-title"><h2>PHIẾU NHẬP KHO</h2></div><div class="form-code">Mẫu 26: PNX-TMKH/QN25</div></div><p class="print-note">Chưa có phiếu nhập để in.</p>';
      return;
    }
    const groups = Core.SOURCES.map((source) => {
      const items = saved.items.filter((line) => line.source === source);
      if (!items.length) return "";
      const rows = items.map((line, index) => `
        <tr><td>${index + 1}</td><td>${escapeHtml(line.item)}</td><td>${escapeHtml(line.code)}</td>
        <td>${escapeHtml(line.unit)}</td><td>${escapeHtml(line.documentQuantity || "")}</td>
        <td colspan="2">${formatNumber(line.quantity)}</td><td>${formatMoney(line.unitPrice)}</td>
        <td>${formatMoney(line.quantity * line.unitPrice)}</td></tr>`).join("");
      return `<div class="section-title">${escapeHtml(source)}</div><table><thead><tr>
        <th>STT</th><th>Tên, quy cách</th><th>Mã số</th><th>ĐVT</th><th>SL chứng từ</th>
        <th colspan="2">Thực nhập</th><th>Đơn giá</th><th>Thành tiền</th>
        </tr></thead><tbody>${rows}</tbody></table>`;
    }).join("");
    target.innerHTML = `
      <div class="form-heading"><div class="organization"><strong>TRUNG ĐOÀN 12</strong><br>TIỂU ĐOÀN 6</div>
        <div class="form-title"><h2>PHIẾU NHẬP KHO</h2><p>Ngày ${formatDate(saved.date)}</p></div>
        <div class="form-code">Mẫu 26: PNX-TMKH/QN25<br>Số: ${escapeHtml(saved.voucherNo)}</div></div>
      <p class="print-note">Nhập của: ${escapeHtml(saved.receivedFrom)}　 Theo: ${escapeHtml(saved.accordingTo)}<br>
      Hàng do: ${escapeHtml(saved.deliveredBy)}　 Ghi chú: ${escapeHtml(saved.note)}</p>
      ${groups}
      <p class="print-note"><b>Tổng thành tiền: ${formatMoney(receiptTotals(saved))}</b></p>
      <div class="print-signatures"><span>Người giao hàng</span><span>Người nhận hàng</span><span>Thủ kho</span></div>`;
  }

  function renderIssuePrint() {
    const dateValue = document.querySelector("#view-pxk .issue-card [name=date]").value || today;
    const issues = Core.MEALS.map((meal) => state.issues.find((issue) => issue.meal === meal && issue.date === dateValue)).filter(Boolean);
    const deck = document.getElementById("pxk-print-deck");
    if (!issues.length) {
      deck.innerHTML = '<p>Chưa có phiếu xuất của ngày đang nhập.</p>';
      return;
    }
    deck.innerHTML = Core.MEALS.map((meal) => {
      const issue = issues.find((record) => record.meal === meal);
      if (!issue) return `<div class="pxk-print-card"><h3>PHIẾU XUẤT KHO</h3><div class="print-meta">Bữa ${meal}<br>Chưa lập phiếu</div></div>`;
      const lines = issue.items.slice(0, MAX_LINES);
      const body = Array.from({ length: MAX_LINES }, (_, index) => {
        const line = lines[index];
        return `<tr><td>${line ? index + 1 : ""}</td><td>${line ? escapeHtml(line.item) : ""}</td>
          <td>${line ? escapeHtml(line.unit) : ""}</td><td>${line ? formatNumber(line.requiredQuantity) : ""}</td>
          <td>${line ? formatNumber(line.quantity) : ""}</td><td>${line ? formatMoney(line.unitPrice) : ""}</td>
          <td>${line ? formatMoney(number(line.quantity) * number(line.unitPrice)) : ""}</td><td>${line ? escapeHtml(line.note) : ""}</td></tr>`;
      }).join("");
      return `<div class="pxk-print-card">
        <div class="print-voucher-head"><span>TRUNG ĐOÀN 12<br>TIỂU ĐOÀN 6</span><span>Mẫu 26: PNX-TMKH/QN25</span></div>
        <h3>PHIẾU XUẤT KHO</h3>
        <div class="print-meta">Số: ${escapeHtml(issue.voucherNo)}　Ngày: ${formatDate(issue.date)}<br>
          Người nhận: ${escapeHtml(issue.recipient)}<br>Đơn vị: ${escapeHtml(issue.unit)}<br>
          Lý do: ${escapeHtml(issue.reason || (issue.purpose === "other" ? "Xuất khác" : `Xuất ăn bữa ${meal.toLowerCase()}`))}<br>
          Tổng quân số: ${escapeHtml(issue.troopCount)}<br>Nhận tại kho: ${escapeHtml(issue.warehouse)}</div>
        <table><thead><tr><th>TT</th><th>TÊN, QUI CÁCH VẬT TƯ, SẢN PHẨM</th><th>ĐVT</th>
          <th>PHẢI XUẤT</th><th>THỰC XUẤT</th><th>ĐƠN GIÁ</th><th>THÀNH TIỀN</th><th>GHI CHÚ</th></tr></thead>
          <tbody>${body}</tbody></table><div class="print-signatures"><span>Người nhận</span><span>Thủ kho</span></div></div>`;
    }).join("");
  }

  function renderPurchasePicker() {
    const picker = document.getElementById("purchase-receipt");
    const previous = picker.value;
    picker.replaceChildren();
    const receipts = state.receipts.filter((receipt) => receipt.items.some((line) => line.source === "Mua ngoài"));
    if (!receipts.length) {
      const option = document.createElement("option");
      option.value = "";
      option.textContent = "Chưa có phiếu mua ngoài";
      picker.append(option);
    } else {
      receipts.forEach((receipt) => {
        const option = document.createElement("option");
        option.value = receipt.id;
        option.textContent = `${receipt.voucherNo} · ${formatDate(receipt.date)}`;
        picker.append(option);
      });
      if (receipts.some((receipt) => receipt.id === previous)) picker.value = previous;
    }
  }

  function renderPurchases() {
    const picker = document.getElementById("purchase-receipt");
    const selected = state.receipts.find((receipt) => receipt.id === picker.value);
    const rows = Core.buildPurchases(state.receipts, picker.value || "");
    const tbody = document.getElementById("purchase-rows");
    tbody.replaceChildren();
    rows.forEach((line, index) => {
      const row = document.createElement("tr");
      [
        index +         1, line.item, line.supplier, line.supplierAddress, line.unit,
        formatNumber(line.quantity), formatMoney(line.unitPrice), formatMoney(line.amount),
      ].forEach((value) => {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.append(cell);
      });
      tbody.append(row);
    });
    const total = rows.reduce((sum, line) => sum + line.amount, 0);
    const foot = document.getElementById("purchase-totals");
    foot.replaceChildren();
    const totalRow = document.createElement("tr");
    const label = document.createElement("td");
    label.colSpan = 7;
    label.textContent = "Cộng";
    const amount = document.createElement("td");
    amount.textContent = formatMoney(total);
    totalRow.append(label, amount);
    foot.append(totalRow);
    document.getElementById("purchase-date").textContent = selected ? `Ngày ${formatDate(selected.date)}` : "";
    document.getElementById("purchase-voucher").textContent = selected ? selected.voucherNo : "";
    const profile = state.statementProfile || {};
    document.getElementById("print-buyer").textContent = profile.buyer || "2/ Phạm Văn Duẩn";
    document.getElementById("print-department").textContent = profile.department || "Tiếp phẩm";
    document.getElementById("print-debt").textContent = formatMoney(profile.debt);
    document.getElementById("print-credit").textContent = formatMoney(profile.credit);
    const words = document.getElementById("amount-words");
    words.textContent = total ? `Số tiền bằng chữ: ${amountInWords(total)} đồng.` : "";
  }

  function amountInWords(amount) {
    const digits = ["không", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín"];
    if (amount > 999999999999) return formatMoney(amount);
    function three(n, full) {
      const hundreds = Math.floor(n / 100);
      const tens = Math.floor((n % 100) / 10);
      const ones = n % 10;
      const words = [];
      if (hundreds || full) words.push(digits[hundreds], "trăm");
      if (tens > 1) {
        words.push(digits[tens], "mươi");
        if (ones === 1) words.push("mốt");
        else if (ones === 5) words.push("lăm");
        else if (ones) words.push(digits[ones]);
      } else if (tens === 1) {
        words.push("mười");
        if (ones === 5) words.push("lăm");
        else if (ones) words.push(digits[ones]);
      } else if (ones) {
        if (hundreds || full) words.push("lẻ");
        words.push(digits[ones]);
      }
      return words.join(" ");
    }
    const units = ["", "nghìn", "triệu", "tỷ"];
    const groups = [];
    let remaining = Math.floor(amount);
    while (remaining > 0) {
      groups.push(remaining % 1000);
      remaining = Math.floor(remaining / 1000);
    }
    const words = [];
    for (let index = groups.length - 1; index >= 0; index--) {
      const chunk = groups[index];
      if (chunk) words.push(three(chunk, index < groups.length - 1), units[index % units.length]);
    }
    return words.join(" ").replace(/\s+/g, " ").trim();
  }

  function renderAll() {
    buildItemSuggestions();
    renderLedger();
    renderReceiptRecords();
    renderIssueRecords();
    renderReceiptPrint();
    renderPurchasePicker();
    renderPurchases();
    renderIssuePrint();
  }

  function readNamedFields(section) {
    const values = {};
    section.querySelectorAll("input[name], select[name], textarea[name]").forEach((field) => {
      values[field.name] = field.value;
    });
    return values;
  }

  function saveReceipt() {
    const form = document.getElementById("receipt-form");
    const header = readNamedFields(form);
    try {
      const receipt = Core.createReceipt({
        ...header,
        items: getLineValues(document.getElementById("receipt-lines")),
      });
      state.receipts.push(receipt);
      if (!persist()) {
        state.receipts.pop();
        return;
      }
      form.reset();
      form.elements.date.value = today;
      form.elements.receivedFrom.value = "Ban Hậu Cần; Tăng gia đơn vị; mua ngoài";
      form.elements.accordingTo.value = "KHTX";
      form.elements.deliveredBy.value = "Tiểu đoàn 6 vận chuyển";
      document.getElementById("receipt-lines").replaceChildren();
      appendLine(document.getElementById("receipt-lines"), "receipt");
      renderAll();
      showToast("Đã lưu phiếu nhập. Các dòng mua ngoài đã liên kết với BKMH.");
    } catch (error) {
      showError(error);
    }
  }

  function saveIssues() {
    const created = [];
    try {
      document.querySelectorAll(".issue-card").forEach((card) => {
        const values = readNamedFields(card);
        const items = getLineValues(card.querySelector('[data-line-set="issue"]'));
        if (!items.length) return;
        created.push(Core.createIssue({
          ...values,
          meal: card.dataset.meal,
          items,
        }));
      });
      if (!created.length) {
        showToast("Nhập số phiếu và ít nhất một mặt hàng trước khi lưu.");
        return;
      }
      state.issues.push(...created);
      if (!persist()) {
        state.issues.splice(-created.length, created.length);
        return;
      }
      document.querySelectorAll(".issue-card").forEach((card) => {
        const dateField = card.querySelector('[name="date"]');
        const date = dateField.value || today;
        card.querySelectorAll('input:not([type="date"])').forEach((input) => {
          if (!["recipient", "unit", "reason", "warehouse"].includes(input.name)) input.value = "";
        });
        card.querySelector('[name="date"]').value = date;
        card.querySelector('[name="purpose"]').value = "meal";
        const tbody = card.querySelector('[data-line-set="issue"]');
        tbody.replaceChildren();
        appendLine(tbody, "issue");
      });
      renderAll();
      showToast(`Đã lưu ${created.length} phiếu xuất vào sổ snx.`);
    } catch (error) {
      showError(error);
    }
  }

  function addLine(button) {
    const card = button.closest(".issue-card");
    const tbody = card
      ? card.querySelector('[data-line-set="issue"]')
      : document.getElementById("receipt-lines");
    appendLine(tbody, card ? "issue" : "receipt");
  }

  function saveProfile() {
    state.statementProfile = {
      buyer: document.getElementById("buyer-name").value.trim(),
      department: document.getElementById("buyer-department").value.trim(),
      debt: document.getElementById("buyer-debt").value.trim(),
      credit: document.getElementById("buyer-credit").value.trim(),
    };
    if (persist()) {
      renderPurchases();
      showToast("Đã lưu thông tin bảng kê.");
    }
  }

  function download(filename, contents, type) {
    const blob = new Blob([contents], { type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  function backup() {
    download(
      `so-ton-kho-${today}.json`,
      JSON.stringify(state, null, 2),
      "application/json;charset=utf-8",
    );
  }

  function restore(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const restored = Core.validateState(JSON.parse(String(reader.result)));
        const previous = state;
        state = restored;
        if (!persist()) {
          state = previous;
          return;
        }
        applyProfile();
        renderAll();
        showToast("Đã khôi phục dữ liệu.");
      } catch (error) {
        showError(error);
      }
    };
    reader.onerror = () => showToast("Không đọc được tệp sao lưu.");
    reader.readAsText(file, "utf-8");
  }

  function downloadCsv(filename, headers, rows) {
    const quote = (value) => `"${String(value == null ? "" : value).replace(/"/g, '""')}"`;
    const text = [headers, ...rows].map((row) => row.map(quote).join(",")).join("\r\n");
    download(filename, `\ufeff${text}`, "text/csv;charset=utf-8");
  }

  function exportLedger() {
    const rows = Core.buildLedger(
      state.receipts,
      state.issues,
      document.getElementById("ledger-date").value || today,
    );
    downloadCsv("snx.csv", [
      "TT", "Mặt hàng", "ĐVT", "Đơn giá", "Tồn đầu",
      "Trên cấp", "Tăng gia", "Mua ngoài", "Tổng nhập", "Xuất ăn",
      "Xuất khác", "Tổng xuất", "Tồn cuối",
    ], rows.map((row) => [
      row.number, row.item, row.unit, row.price, row.openingQuantity,
      row.incoming["Trên cấp"], row.incoming["Tăng gia"], row.incoming["Mua ngoài"],
      row.incomingQuantity, row.mealQuantity, row.otherIssues, row.issueQuantity,
      row.closingQuantity,
    ]));
  }

  function exportPurchases() {
    const lines = Core.buildPurchases(
      state.receipts,
      document.getElementById("purchase-receipt").value || "",
    );
    downloadCsv("BKMH.csv", [
      "Ngày", "Số phiếu pnk", "Người bán", "Địa chỉ", "Mặt hàng", "Mã", "ĐVT",
      "Số lượng", "Đơn giá", "Thành tiền",
    ], lines.map((line) => [
      line.date, line.receiptNo, line.supplier, line.supplierAddress, line.item, line.code, line.unit,
      line.quantity, line.unitPrice, line.amount,
    ]));
  }

  function applyProfile() {
    const profile = state.statementProfile || {};
    document.getElementById("buyer-name").value = profile.buyer || "2/ Phạm Văn Duẩn";
    document.getElementById("buyer-department").value = profile.department || "Tiếp phẩm";
    document.getElementById("buyer-debt").value = profile.debt || "";
    document.getElementById("buyer-credit").value = profile.credit || "";
  }

  function deleteRecord(collection, id) {
    const records = state[collection];
    const index = records.findIndex((record) => record.id === id);
    if (index < 0) return;
    const [removed] = records.splice(index, 1);
    if (!persist()) {
      records.splice(index, 0, removed);
      return;
    }
    renderAll();
    showToast("Đã xóa phiếu và cập nhật các bảng liên kết.");
  }

  function initialize() {
    document.getElementById("ledger-date").value = today;
    document.querySelectorAll(".issue-card").forEach((card, index) => {
      card.querySelector('[name="date"]').value = today;
      card.querySelector('[name="voucherNo"]').value = `PX-${today.replace(/-/g, "")}-${index + 1}`;
      appendLine(card.querySelector('[data-line-set="issue"]'), "issue");
    });
    document.getElementById("receipt-form").elements.date.value = today;
    appendLine(document.getElementById("receipt-lines"), "receipt");
    applyProfile();

    document.querySelectorAll(".tab").forEach((tab) => {
      tab.addEventListener("click", () => setView(tab.dataset.view));
    });
    document.querySelectorAll("[data-add-line]").forEach((button) => {
      button.addEventListener("click", () => addLine(button));
    });
    document.addEventListener("click", (event) => {
      const remove = event.target.closest("[data-remove-line]");
      if (remove) {
        const row = remove.closest("tr");
        const tbody = row.parentElement;
        row.remove();
        if (!tbody.rows.length) {
          appendLine(tbody, tbody.dataset.lineSet);
        }
        renumberRows(tbody);
        return;
      }
      const receiptDelete = event.target.closest("[data-delete-receipt]");
      if (receiptDelete) deleteRecord("receipts", receiptDelete.dataset.deleteReceipt);
      const issueDelete = event.target.closest("[data-delete-issue]");
      if (issueDelete) deleteRecord("issues", issueDelete.dataset.deleteIssue);
    });
    document.addEventListener("input", (event) => {
      const row = event.target.closest("tr");
      if (!row || !row.closest(".entry-table")) return;
      const quantity = row.querySelector('[data-field="quantity"]');
      const price = row.querySelector('[data-field="unitPrice"]');
      const amount = row.querySelector(".line-amount");
      if (quantity && price && amount) {
        amount.textContent = formatMoney(number(quantity.value) * number(price.value));
      }
    });
    document.getElementById("save-receipt").addEventListener("click", saveReceipt);
    document.getElementById("receipt-form").addEventListener("submit", (event) => {
      event.preventDefault();
      saveReceipt();
    });
    document.getElementById("save-issues").addEventListener("click", saveIssues);
    document.getElementById("ledger-date").addEventListener("change", renderLedger);
    document.getElementById("ledger-refresh").addEventListener("click", renderLedger);
    document.getElementById("ledger-csv").addEventListener("click", exportLedger);
    document.getElementById("purchase-csv").addEventListener("click", exportPurchases);
    document.getElementById("purchase-receipt").addEventListener("change", renderPurchases);
    document.getElementById("save-profile").addEventListener("click", saveProfile);
    document.getElementById("print-button").addEventListener("click", () => {
      renderIssuePrint();
      renderReceiptPrint();
      window.print();
    });
    document.getElementById("backup-button").addEventListener("click", backup);
    document.getElementById("restore-button").addEventListener("click", () => {
      document.getElementById("restore-file").click();
    });
    document.getElementById("restore-file").addEventListener("change", (event) => {
      const [file] = event.target.files;
      if (file) restore(file);
      event.target.value = "";
    });
    document.querySelectorAll(".issue-card input").forEach((input) => {
      input.addEventListener("change", renderIssuePrint);
    });
    renderAll();
  }

  initialize();
})();
