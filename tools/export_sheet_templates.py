"""Export blank, print-area HTML templates without changing the source workbook."""

import argparse
import json
from datetime import date, datetime, time
from html import escape
from pathlib import Path
from xml.etree import ElementTree

from openpyxl import load_workbook
from openpyxl.styles.colors import COLOR_INDEX
from openpyxl.utils.cell import get_column_letter, range_boundaries


SHEETS = {
    "snx": ("A1:AA11705", 6, 0.62),
    "PXK": ("A1:X2377", 9, 0.65),
    "pnk": ("A1:I2017", 9, 0.80),
    "BKMH": ("A1:Y1662", 13, 0.70),
}

BLANK_CELLS = {
    "snx": {"V3", "W3"},
    "PXK": {"G3", "O3", "W3"},
    "pnk": {"I2", "H3", "C4", "C5", "C6"},
    "BKMH": {"J2", "G3", "D8", "D9"},
}

CELL_OVERRIDES = {
    "PXK": {
        "G2": "Quyển số :",
        "O2": "Quyển số :",
        "W2": "Quyển số :",
        **{
            f"{column}{row}": label
            for column in ("B", "J", "R")
            for row, label in (
                (4, "Họ, tên người nhận:"),
                (5, "Đơn vị (Bộ phận):"),
                (6, "Lý do sử dụng:"),
                (7, "Nhận tại kho:"),
            )
        },
    },
    "BKMH": {"F3": "Ngày", "J8": "Nợ :", "J9": "Có :"},
}

EDGE_STYLE = {
    "hair": "0.5px solid",
    "thin": "0.7px solid",
    "dotted": "0.7px dotted",
    "dashed": "0.7px dashed",
    "dashDot": "0.7px dashed",
    "medium": "1.1px solid",
    "mediumDashed": "1.1px dashed",
    "mediumDashDot": "1.1px dashed",
    "slantDashDot": "1.1px dashed",
    "thick": "1.7px solid",
    "double": "2px double",
}


def css_color(color, fallback, theme_colors):
    if color is None:
        return fallback
    rgb = None
    if color.type == "rgb" and color.rgb:
        rgb = color.rgb[-6:]
    elif color.type == "indexed" and color.indexed is not None:
        index = color.indexed
        if index < len(COLOR_INDEX):
            rgb = COLOR_INDEX[index][-6:]
    elif color.type == "theme":
        rgb = theme_colors.get(color.theme)
    if not rgb:
        return fallback
    channels = [int(rgb[offset : offset + 2], 16) for offset in (0, 2, 4)]
    tint = color.tint or 0
    if tint:
        channels = [
            round(channel * (1 + tint)) if tint < 0 else round(channel * (1 - tint) + 255 * tint)
            for channel in channels
        ]
    return "#" + "".join(f"{channel:02X}" for channel in channels)


def side_css(side, fallback, theme_colors):
    if not side.style:
        return ""
    border = EDGE_STYLE.get(side.style, "0.7px solid")
    color = css_color(side.color, fallback, theme_colors)
    return f"{border} {color}"


def style_css(style, theme_colors):
    font = style.font
    alignment = style.alignment
    rules = [
        f"font-family:{escape(font.name or 'Times New Roman', quote=True)}",
        f"font-size:{font.sz or 11}pt",
        f"font-weight:{'bold' if font.bold else 'normal'}",
        f"font-style:{'italic' if font.italic else 'normal'}",
        f"color:{css_color(font.color, '#000000', theme_colors)}",
        f"text-align:{alignment.horizontal or 'left'}",
        f"vertical-align:{'middle' if alignment.vertical == 'center' else (alignment.vertical or 'middle')}",
        f"white-space:{'pre-wrap' if alignment.wrap_text else 'pre'}",
    ]
    fill = style.fill
    if fill.fill_type == "solid":
        rules.append(f"background-color:{css_color(fill.fgColor, '#FFFFFF', theme_colors)}")
    for edge in ("left", "right", "top", "bottom"):
        border = side_css(getattr(style.border, edge), "#000000", theme_colors)
        if border:
            rules.append(f"border-{edge}:{border}")
    if alignment.text_rotation:
        rules.append(f"writing-mode:vertical-rl;transform:rotate({alignment.text_rotation}deg)")
    return ";".join(rules)


def display_value(value):
    if value is None:
        return ""
    if isinstance(value, datetime):
        return value.strftime("%d/%m/%Y")
    if isinstance(value, date):
        return value.strftime("%d/%m/%Y")
    if isinstance(value, time):
        return value.strftime("%H:%M")
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return str(value)


def dimension_tracks(sheet, min_index, max_index, axis, default_size):
    sizes = []
    for index in range(min_index, max_index + 1):
        if axis == "column":
            letter = get_column_letter(index)
            dimension = sheet.column_dimensions.get(letter)
            size = dimension.width if dimension and dimension.width is not None else default_size
            pixels = max(1, round(size * 7 + 5))
            if dimension and dimension.hidden:
                pixels = 0
        else:
            dimension = sheet.row_dimensions[index]
            size = dimension.height if dimension.height is not None else default_size
            pixels = max(1, round(size * 96 / 72))
            if dimension.hidden:
                pixels = 0
        sizes.append(f"{pixels}px")
    return " ".join(sizes)


def margin_mm(inches):
    return round(float(inches or 0) * 25.4, 2)


def extract_theme_colors(theme_xml):
    if not theme_xml:
        return {}
    root = ElementTree.fromstring(theme_xml)
    namespace = {"a": "http://schemas.openxmlformats.org/drawingml/2006/main"}
    scheme = root.find(".//a:clrScheme", namespace)
    if scheme is None:
        return {}
    colors = {}
    for index, entry in enumerate(scheme):
        value = next(iter(entry), None)
        if value is not None:
            rgb = value.attrib.get("lastClr") or value.attrib.get("val")
            if rgb:
                colors[index] = rgb[-6:]
    return colors


def export_sheet(sheet, name, area, header_rows, scale, output_dir, theme_colors):
    min_col, min_row, max_col, max_row = range_boundaries(area)
    merges = {}
    covered = set()
    for merged in sheet.merged_cells.ranges:
        left, top, right, bottom = range_boundaries(str(merged))
        if right < min_col or left > max_col or bottom < min_row or top > max_row:
            continue
        left, top = max(left, min_col), max(top, min_row)
        right, bottom = min(right, max_col), min(bottom, max_row)
        merges[(top, left)] = (bottom - top + 1, right - left + 1)
        for row in range(top, bottom + 1):
            for col in range(left, right + 1):
                if (row, col) != (top, left):
                    covered.add((row, col))

    style_rules = {}
    cell_markup = []
    for row in range(min_row, max_row + 1):
        for col in range(min_col, max_col + 1):
            if (row, col) in covered:
                continue
            cell = sheet.cell(row, col)
            if cell.style_id == 0 and cell.value is None and (row, col) not in merges:
                continue
            style_name = f"cell-style-{cell.style_id}"
            if style_name not in style_rules:
                style_rules[style_name] = style_css(cell, theme_colors)
            value = ""
            if cell.coordinate in CELL_OVERRIDES.get(name, {}):
                raw = CELL_OVERRIDES[name][cell.coordinate]
                value = escape(display_value(raw))
            elif row <= header_rows and cell.coordinate not in BLANK_CELLS.get(name, set()):
                raw = None if cell.data_type == "f" else cell.value
                value = escape(display_value(raw)).replace("\n", "<br>")
            rowspan, colspan = merges.get((row, col), (1, 1))
            cell_markup.append(
                f'<div role="gridcell" data-cell="{get_column_letter(col)}{row}" '
                f'class="{style_name}" style="grid-column:{col - min_col + 1} / span {colspan};'
                f'grid-row:{row - min_row + 1} / span {rowspan}">{value}</div>'
            )

    column_default = sheet.sheet_format.defaultColWidth or 8.43
    row_default = sheet.sheet_format.defaultRowHeight or 15
    columns = dimension_tracks(sheet, min_col, max_col, "column", column_default)
    rows = dimension_tracks(sheet, min_row, max_row, "row", row_default)
    margins = sheet.page_margins
    page_margin = " ".join(
        f"{margin_mm(value)}mm"
        for value in (margins.top, margins.right, margins.bottom, margins.left)
    )
    style_block = "\n".join(f".{name}{{{rules}}}" for name, rules in style_rules.items())
    escaped_sheet = escape(name)
    document = f"""<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>{escaped_sheet} - Mẫu workbook</title>
<style>
@page{{size:A4 portrait;margin:{page_margin}}}
*{{box-sizing:border-box}}
html,body{{margin:0;background:#eee;color:#000}}
body{{font-family:"Times New Roman",serif}}
.sheet-scroll{{overflow:auto;padding:16px}}
.sheet-grid{{display:grid;grid-template-columns:{columns};grid-template-rows:{rows};
  width:max-content;background:#fff;zoom:{scale};transform-origin:top left}}
.sheet-grid [role=gridcell]{{min-width:0;min-height:0;overflow:hidden;padding:1px 2px;
  line-height:1.05;word-break:normal}}
{style_block}
@media print{{html,body{{background:#fff}}.sheet-scroll{{overflow:visible;padding:0}}
  .sheet-grid{{zoom:{scale}}}}}
</style></head>
<body><main class="sheet-scroll"><div class="sheet-grid" role="grid" aria-label="{escaped_sheet}"
 data-sheet="{escaped_sheet}" data-range="{area}" data-rows="{max_row - min_row + 1}"
 data-columns="{max_col - min_col + 1}" data-merges="{len(merges)}">
{"".join(cell_markup)}
</div></main></body></html>"""
    path = output_dir / f"{name}.html"
    path.write_text(document, encoding="utf-8")
    return {
        "sheet": name,
        "print_area": area,
        "rows": max_row - min_row + 1,
        "columns": max_col - min_col + 1,
        "merges": len(merges),
        "styled_cells": len(cell_markup),
        "styles": len(style_rules),
        "html_bytes": path.stat().st_size,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workbook", type=Path, help="Path to the source .xlsx file")
    parser.add_argument(
        "--output",
        type=Path,
        default=Path(__file__).resolve().parents[1] / "templates",
        help="Output directory for the four blank sheet templates",
    )
    args = parser.parse_args()
    if not args.workbook.is_file():
        parser.error(f"Workbook not found: {args.workbook}")

    source = load_workbook(args.workbook, data_only=False, read_only=False)
    args.output.mkdir(parents=True, exist_ok=True)
    theme_colors = extract_theme_colors(source.loaded_theme)
    manifest = []
    for name, (area, header_rows, scale) in SHEETS.items():
        manifest_item = export_sheet(
            source[name],
            name,
            area,
            header_rows,
            scale,
            args.output,
            theme_colors,
        )
        manifest.append(manifest_item)
    (args.output / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    for item in manifest:
        print(
            f"{item['sheet']}: {item['rows']} rows x {item['columns']} columns, "
            f"{item['merges']} merges, {item['html_bytes']} bytes"
        )


if __name__ == "__main__":
    main()
