import sys
import tempfile
import unittest
from pathlib import Path

from openpyxl import Workbook

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
from export_sheet_templates import export_sheet


class SheetTemplateExportTests(unittest.TestCase):
    def test_template_preserves_grid_merges_and_dimensions_but_blanks_rows(self):
        workbook = Workbook()
        sheet = workbook.active
        sheet.title = "snx"
        sheet["A1"] = "Workbook title"
        sheet.merge_cells("A1:B1")
        sheet["A2"] = "Private transaction"
        sheet.column_dimensions["A"].width = 14
        sheet.row_dimensions[1].height = 30

        with tempfile.TemporaryDirectory() as temp_dir:
            output_dir = Path(temp_dir)
            result = export_sheet(
                sheet,
                "snx",
                "A1:B2",
                1,
                0.62,
                output_dir,
                {},
            )
            html = (output_dir / "snx.html").read_text(encoding="utf-8")

        self.assertEqual(result["rows"], 2)
        self.assertEqual(result["columns"], 2)
        self.assertEqual(result["merges"], 1)
        self.assertIn('data-range="A1:B2"', html)
        self.assertIn('data-merges="1"', html)
        self.assertIn("Workbook title", html)
        self.assertNotIn("Private transaction", html)
        self.assertIn("grid-template-columns:103px", html)
        self.assertIn("grid-template-rows:40px", html)


if __name__ == "__main__":
    unittest.main()
