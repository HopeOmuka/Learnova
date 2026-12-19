"""Update the TOC field in the report and export DOCX + PDF via LibreOffice."""
import subprocess
import sys
import time
from pathlib import Path

import uno
from com.sun.star.beans import PropertyValue

BASE = Path(__file__).resolve().parent
DOCX = BASE / "01_project_report.docx"
PDF = BASE / "01_project_report.pdf"
PORT = 2002


def prop(name, value):
    p = PropertyValue()
    p.Name = name
    p.Value = value
    return p


def connect():
    local = uno.getComponentContext()
    resolver = local.ServiceManager.createInstanceWithContext(
        "com.sun.star.bridge.UnoUrlResolver", local
    )
    for _ in range(20):
        try:
            return resolver.resolve(
                f"uno:socket,host=127.0.0.1,port={PORT};urp;StarOffice.ComponentContext"
            )
        except Exception:
            time.sleep(0.5)
    raise RuntimeError("could not connect to LibreOffice")


def main():
    proc = subprocess.Popen(
        ["soffice", "--headless", "--norestore", "--nofirststartwizard",
         f"--accept=socket,host=127.0.0.1,port={PORT};urp;"],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    try:
        ctx = connect()
        desktop = ctx.ServiceManager.createInstanceWithContext(
            "com.sun.star.frame.Desktop", ctx
        )
        url = uno.systemPathToFileUrl(str(DOCX))
        doc = desktop.loadComponentFromURL(url, "_blank", 0, (prop("Hidden", True),))

        indexes = doc.getDocumentIndexes()
        for i in range(indexes.getCount()):
            indexes.getByIndex(i).update()

        doc.store()
        doc.storeToURL(
            uno.systemPathToFileUrl(str(PDF)),
            (prop("FilterName", "writer_pdf_Export"),),
        )
        doc.close(True)
        print("updated TOC and wrote", PDF)
    finally:
        try:
            proc.terminate()
            proc.wait(timeout=10)
        except Exception:
            proc.kill()


if __name__ == "__main__":
    main()
