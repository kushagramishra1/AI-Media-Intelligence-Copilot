from io import BytesIO, StringIO
import csv
from .graph import N

PRODUCT_NAME = "AI Media Intelligence Copilot"


def safe(v):
    if isinstance(v, str) and v.lstrip().startswith(("=", "-", "+", "@")):
        return "'" + v
    return v


def sheet(data, fmt):
    if fmt == "csv":
        f = StringIO()
        csv.writer(f).writerows([[safe(v) for v in row] for row in data])
        return f.getvalue().encode("utf-8-sig")
    from openpyxl import Workbook

    w = Workbook()
    w.properties.creator = PRODUCT_NAME
    w.properties.title = PRODUCT_NAME
    s = w.active
    s.title = "Evidence"
    for row in data:
        s.append([safe(v) for v in row])
    for k in "ABCDEFGH":
        s.column_dimensions[k].width = 34
    s.freeze_panes = "A2"
    f = BytesIO()
    w.save(f)
    return f.getvalue()


def render(rep, fmt):
    data = rep["payload"]
    m = data["manifest"]
    o = data["results"]
    r = o[N[7]]
    heading = f"{m['dataset']}  /  {rep['status']}  /  {o[N[6]]['status']}"
    foot = f"{PRODUCT_NAME}  |  {rep['id']}  |  {r['generated']}  |  Rules v{m['rules']['version']}"
    sections = {
        "Executive overview": [
            f"{m['start']} to {m['end']} IST   /   {r['mode']}",
            "Dataset version " + m["version"],
            r.get("summary", ""),
        ]
        + [f"{k.title()}   {v:,}" for k, v in r["facts"].items() if v is not None]
        + o[N[6]]["missing"]
    }
    if m["simulation"]:
        sections["Executive overview"].append("Includes synthetic incident simulation")
    for key, field, title in [
        (2, "prime", "Prime-time leaders  /  spots"),
        (2, "days", "Advertising activity  /  spots"),
        (3, "counts", "Booking reconciliation"),
    ]:
        if o.get(N[key], {}).get(field):
            sections[title] = [f"{k}    {v:,}" for k, v in o[N[key]][field].items()]
    g = o.get(N[4], {})
    if "alerts" in g:
        sections["Signal quality"] = [
            f"{a['id']}   {a['issue']}   {a['observed']} / min   expected {a['lo']} - {a['hi']}"
            for a in g["alerts"]
        ] or ["No alerts detected"]
        if g.get("devices"):
            sections["Signal quality"].append(
                f"{g['flagged']} of {g['devices']} devices flagged at snapshot"
            )
    sections["Recommended checks"] = o[N[5]]["actions"] + [
        o[N[5]]["assessment"],
        "Missing evidence does not establish non-airing.",
        "Traffic and spots cannot determine ratings, reach or fraud.",
    ]
    sections["Evidence references"] = (
        [
            "Run " + rep["id"],
            "Sources: playouts, bookings and telemetry where available.",
        ]
        + [
            f"{x['id']}   {x['issue']}   {x['source']} row {x['row_num']}"
            for x in o.get(N[3], {}).get("evidence", [])
        ]
        + o[N[5]]["links"]
    )
    if fmt in ("csv", "xlsx"):
        return sheet(
            [[heading, foot]]
            + [[k, x] for k, lines in sections.items() for x in lines],
            fmt,
        )
    f = BytesIO()
    if fmt == "pdf":
        from reportlab.pdfgen.canvas import Canvas

        doc = Canvas(f, pagesize=(720, 500))
        doc.setTitle(PRODUCT_NAME)
        doc.setAuthor(PRODUCT_NAME)
    else:
        from pptx import Presentation
        from pptx.util import Inches, Pt
        from pptx.dml.color import RGBColor

        doc = Presentation()
        doc.core_properties.title = PRODUCT_NAME
        doc.core_properties.author = PRODUCT_NAME
    for title, lines in sections.items():
        chart = next(
            (
                o.get(N[key], {}).get(field)
                for key, field, label in [
                    (2, "prime", "Prime-time"),
                    (2, "days", "Advertising"),
                    (3, "counts", "Booking"),
                ]
                if title.startswith(label)
            ),
            None,
        )
        for i in range(0, len(lines), 9):
            if fmt == "pptx":
                slide = doc.slides.add_slide(doc.slide_layouts[6])

            def write(y, line, size, color="102342"):
                if fmt == "pdf":
                    doc.setFillColor("#" + color)
                    doc.setFont("Helvetica-Bold" if size > 15 else "Helvetica", size)
                    doc.drawString(34, 500 - y, line)
                else:
                    p = slide.shapes.add_textbox(
                        Inches(0.4), Inches(y / 70 - 0.3), Inches(9.3), Inches(0.45)
                    ).text_frame.paragraphs[0]
                    p.text = line
                    p.font.size = Pt(size)
                    p.font.color.rgb = RGBColor.from_string(color)

            write(42, heading, 14, "00877E")
            write(86, title, 25)
            for ix, line in enumerate(lines[i : i + 9]):
                y = 135 + ix * 35
                write(y, line[: 41 if chart else 102], 12)
                if chart:
                    width = 330 * list(chart.values())[ix] / max(1, max(chart.values()))
                    if fmt == "pdf":
                        doc.setFillColor("#00877E")
                        doc.rect(330, 500 - y - 3, width, 13, fill=1, stroke=0)
                    else:
                        from pptx.enum.shapes import MSO_SHAPE

                        bar = slide.shapes.add_shape(
                            MSO_SHAPE.RECTANGLE,
                            Inches(4.6),
                            Inches(y / 70 - 0.14),
                            Inches(width / 72),
                            Inches(0.18),
                        )
                        bar.fill.solid()
                        bar.fill.fore_color.rgb = RGBColor.from_string("00877E")
                        bar.line.fill.background()
            write(472, foot, 10, "456077")
            if fmt == "pdf":
                doc.showPage()
    if fmt == "pdf":
        doc.save()
    else:
        doc.save(f)
    return f.getvalue()
