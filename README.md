# document-repo-AI

## Ứng dụng sổ theo dõi nhập xuất tồn

Ứng dụng HTML chạy cục bộ trên Windows, không cần cài thư viện. Phạm vi gồm đúng bốn biểu mẫu:

- **snx** — sổ nhập xuất và tồn lũy kế theo mặt hàng, đơn vị, nguồn nhập và bữa xuất.
- **PXK** — ba phiếu xuất cho Sáng, Trưa, Chiều; số lượng được chuyển vào snx.
- **pnk** — phiếu nhập chia theo Trên cấp, Tăng gia và Mua ngoài.
- **BKMH** — bảng kê chỉ lấy các dòng Mua ngoài đã nhập ở pnk.

### Chạy trên Windows

1. Cài Python 3 (chỉ dùng máy chủ web tĩnh có sẵn trong Python).
2. Nhấp đúp `run_windows.bat`. Trình duyệt mở ứng dụng tại `http://127.0.0.1:8765`.
3. Giữ cửa sổ lệnh mở trong khi sử dụng; nhấn `Ctrl+C` để dừng máy chủ.

Dữ liệu được lưu trong bộ nhớ cục bộ của trình duyệt. Dùng **Sao lưu dữ liệu** thường xuyên để tải tệp JSON và **Khôi phục** để nhập lại. Có thể xuất snx/BKMH ra CSV; biểu mẫu hiện tại được in từ nút **In biểu mẫu**.

### Mở bố cục sheet gốc

Trong mỗi tab, chọn **Mẫu workbook (trống)** để mở mẫu HTML trắng được kết xuất từ vùng in của sheet tương ứng. Mẫu giữ đúng vùng in, số hàng/cột và mọi ô gộp; kiểu chữ, đường viền, chiều cao hàng, độ rộng cột và thiết lập trang được chuyển sang thuộc tính HTML/CSS. Giá trị giao dịch và thông tin cá nhân trong workbook được để trống. Các mẫu dùng để đối chiếu/in bố cục; chúng không tự nhận dữ liệu đã nhập trong ứng dụng.

Muốn tạo lại các mẫu từ tệp workbook nguồn (không cần làm khi chỉ chạy ứng dụng), cài `openpyxl` rồi chạy:

```powershell
python tools\export_sheet_templates.py "C:\duong-dan\workbook.xlsx"
```

### Kiểm thử

Với Node.js đã cài:

```powershell
node --test tests/inventory-core.test.js
```

### Phạm vi và độ trung thực

Các tệp `templates/*.html` giữ vùng in và cấu trúc ô gộp của workbook: `snx` A1:AA11705 (1.294 vùng gộp), `PXK` A1:X2377 (2.677), `pnk` A1:I2017 (1.355), `BKMH` A1:Y1662 (2.479); tất cả khổ A4 dọc, tỷ lệ lần lượt 62%, 65%, 80%, 70%. Các trang mẫu để trắng dòng giao dịch. Giao diện nhập liệu động và nút **In biểu mẫu** hiện vẫn là bản tái dựng, chưa nạp dữ liệu ứng dụng vào lưới workbook nguyên bản; trình duyệt cũng có thể hiển thị/đánh trang khác Excel. Vì vậy chưa thể kết luận biểu mẫu động khớp 100%. Số dư đầu kỳ không được suy đoán; sổ bắt đầu từ các phiếu được nhập vào ứng dụng. `Sheet1` và `satk` không thuộc phạm vi.
