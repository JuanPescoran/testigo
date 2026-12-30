"""Recorre la página compilada en 360×640 y 1280×800. Necesita Python con Playwright y Chromium; no corre en CI.

    npm run compilar
    python pruebas/navegador/recorrido.py
"""
import functools
import http.server
import shutil
import tempfile
import threading
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

RAIZ = Path(__file__).resolve().parents[2]


class Callado(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def soltar(pagina, *nombres):
    archivos = [[n, (RAIZ / 'ejemplos' / n).read_text(encoding='utf-8')] for n in nombres]
    datos = pagina.evaluate_handle(
        "a => { const d = new DataTransfer(); for (const [n, t] of a) d.items.add(new File([t], n)); return d; }", archivos)
    pagina.dispatch_event('body', 'dragover', {'dataTransfer': datos})
    expect(pagina.get_by_text('Suelta aquí tus archivos')).to_be_visible()
    pagina.dispatch_event('body', 'drop', {'dataTransfer': datos})
    expect(pagina.get_by_text('Suelta aquí tus archivos')).to_be_hidden()


def dos_archivos(pagina):
    dictamen = pagina.locator('.dictamen')
    pagina.get_by_role('button', name='Revisar mi archivo').click()
    expect(dictamen).to_contain_text('Son dos archivos')
    soltar(pagina, 'bueno.json')
    expect(dictamen).to_contain_text('Falta tu archivo de actores')
    expect(dictamen).not_to_contain_text('ACEPTAR')
    soltar(pagina, 'actores.json')
    expect(dictamen).to_contain_text('ACEPTAR')
    expect(dictamen).to_contain_text('bueno.json · actores.json')

    pagina.get_by_role('button', name='Revisar mi archivo').click()
    soltar(pagina, 'actores.json')
    expect(dictamen).to_contain_text('Falta el historial')
    pagina.get_by_label('Historial del lote').set_input_files(str(RAIZ / 'ejemplos' / 'rendimiento.json'))
    expect(dictamen).to_contain_text('salen 25 kg de 100 kg; tu máximo es 20 kg', ignore_case=True)

    pagina.get_by_role('button', name='Revisar mi archivo').click()
    soltar(pagina, 'historia-reescrita.json', 'actores.json', 'raiz-guardada.json')
    expect(dictamen).to_contain_text('La historia cambió')


def recorrer(pagina, origen):
    consola, fuera = [], []
    pagina.on('console', lambda m: consola.append(m.text))
    pagina.on('pageerror', lambda e: consola.append(str(e)))
    pagina.on('request', lambda r: fuera.append(r.url) if not r.url.startswith((origen, 'data:')) else None)
    pagina.goto(f'{origen}/testigo/')
    dictamen = pagina.locator('.dictamen')
    expect(dictamen).to_contain_text('RECHAZAR')
    expect(dictamen).to_contain_text('Evento 3')

    pagina.get_by_label('Ejemplos').select_option('bueno.json')
    expect(dictamen).to_contain_text('ACEPTAR')
    tercera = pagina.get_by_role('button', name='Evento 3, Transformación, en regla')
    tercera.focus()
    pagina.keyboard.press('Enter')
    pagina.get_by_role('button', name='Sumar 1 gramo a L-SECO-01').click()
    expect(dictamen).to_contain_text('La firma no cuadra')
    expect(pagina.get_by_role('button', name='Evento 3, Transformación, falla')).to_be_visible()
    pagina.keyboard.press('Escape')
    pagina.get_by_role('button', name='Volver al original').click()
    expect(dictamen).to_contain_text('ACEPTAR')

    pagina.get_by_role('button', name='Revisar mi archivo').click()
    elegir = pagina.locator('input[multiple]')
    elegir.set_input_files({'name': 'enorme.json', 'mimeType': 'application/json', 'buffer': b' ' * 5_000_001})
    expect(pagina.get_by_role('alert')).to_contain_text('5 MB')
    malo = '{"formato":"testigo/1","nota":"<img src=x onerror=alert(1)>","eventos":[{"<b>hola</b>":1}]}'
    elegir.set_input_files({'name': '<i>malo</i>.json', 'mimeType': 'application/json', 'buffer': malo.encode()})
    pagina.get_by_label('Tu archivo de actores').set_input_files(str(RAIZ / 'ejemplos' / 'actores.json'))
    expect(dictamen).to_contain_text('<b>hola</b>')
    expect(dictamen).to_contain_text('<i>malo</i>.json')
    assert pagina.locator('main b:text-is("hola"), main i:text-is("malo"), main img[src="x"]').count() == 0

    dos_archivos(pagina)
    assert pagina.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'la página se desborda a lo ancho'
    assert not consola, consola
    assert not fuera, fuera


def main():
    with tempfile.TemporaryDirectory() as carpeta:
        shutil.copytree(RAIZ / 'dist', Path(carpeta) / 'testigo')
        servidor = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Callado, directory=carpeta))
        threading.Thread(target=servidor.serve_forever, daemon=True).start()
        origen = f'http://127.0.0.1:{servidor.server_port}'
        with sync_playwright() as p:
            navegador = p.chromium.launch()
            for ancho, alto in [(360, 640), (1280, 800)]:
                recorrer(navegador.new_page(viewport={'width': ancho, 'height': alto}), origen)
                print(f'{ancho}×{alto}: bien')
            navegador.close()
        servidor.shutdown()


if __name__ == '__main__':
    main()
