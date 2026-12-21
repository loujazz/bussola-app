# Bussola Topografica

App web didattica: carta topografica + bussola da orientamento interattiva + panorama 360°.
Serve a imparare a ricavare un azimut tra due punti sulla carta e a ritrovare quella direzione sul terreno.

## Struttura
- `index.html` — solo struttura (homepage, carta, bussola SVG, pannello laterale)
- `style.css` — tutto lo stile
- `app.js` — tutta la logica (script classico, non modulo: le funzioni sono globali perché usate dagli `onclick` dell'HTML)
- `mappa.jpg` — carta di default, 900×900 px
- `tests/smoke.js` — test di collaudo in Chromium (Playwright)

## Verifica dopo ogni modifica
```
node tests/smoke.js
```
Deve finire con "Tutti i controlli superati". Il test controlla homepage, punti, persistenza,
bussola, allineamento, panorama, reset e l'assenza di errori JavaScript.

## Logica bussola (IMPORTANTE)
- `bodyAngle` = rotazione del corpo (basetta con freccia DIR); `bezelAngle` = rotazione della ghiera rispetto al corpo
- Corpo ruota → corpo + ghiera si muovono insieme; ghiera ruota → solo ghiera
- Ago sempre fisso verso il Nord reale
- **Azimut = (−bezelAngle) mod 360** — dipende solo dalla ghiera, non dal corpo
- **Allineato** quando `bodyAngle + bezelAngle ≈ 0` (mod 360), tolleranza 2°
- Nel DOM SVG la ghiera usa rotazione assoluta = `bodyAngle + bezelAngle`, centro `(CX, CY) = (80, 170)`
- SVG interno 160×280, mostrato a 257×450 px (scala 257/160 e 450/280)
- In JS `%` può dare risultati negativi: per differenze angolari usare `((a - b + 540) % 360) - 180`

## Panorama
- Entrando nel panorama `bodyAngle` riparte da 0 (si guarda a Nord), la ghiera resta com'è
- Trascinare il panorama ruota `bodyAngle` (90° per larghezza del canvas)
- Quando allineato: linea rossa tratteggiata dalla punta DIR con il valore dell'azimut, e suggerimento verde in basso
- Il paesaggio è definito in gradi di azimut e si richiude a 360° (rumore periodico: onde con numero intero di cicli per giro). Costruito una volta in `buildPanorama()`, disegnato in `drawPanorama()`
- Livelli dal più lontano: catena lontana, catena principale (forma da `PEAKS`/`heightAt`), colline con foschia, bosco con conifere, prato
- Il sole è fisso a 135° (Sud-Est) e fa da riferimento: i versanti sono illuminati in base alla sua direzione
- Il canvas usa `devicePixelRatio`: dentro `drawPanorama()` si lavora sempre in pixel CSS (W, H, compassX/Y)
- Durante il trascinamento usare `requestPanorama()` (un ridisegno per fotogramma); `drawPanorama()` diretto solo al cambio vista e al ridimensionamento
- I punti appaiono come segnaposto all'azimut calcolato dal centro della carta (l'osservatore sta al centro)

## Dati
- Punti e linee si salvano da soli nel browser (localStorage, chiave `bussola_stato_v1`) a ogni `renderAll()`
- Testi inseriti dall'utente vanno passati da `esc()` prima di finire in `innerHTML`

## Stile
- Colori, raggi, ombre e font sono variabili in cima a `style.css` (`:root`): per cambiare tema si toccano solo quelle
- Tema "topografico": verde bosco `--primary`, rosso bussola `--accent`, fondo carta `--paper`
- Icone: `<symbol>` SVG in cima a `index.html`, usate con `<svg class="i"><use href="#i-nome"/></svg>`. Niente emoji nell'interfaccia
- Etichette che cambiano con lo stato (Mostra/Nascondi bussola, Aggiungi/Annulla) sono due `<span class="lbl-off|lbl-on">` mostrate dal CSS in base alla classe `.on` / `.active`: il JS cambia solo la classe
- La bussola SVG non va modificata senza richiesta esplicita

## Idee future
- Carta con zoom e scala grafica
- Modalità guidata con verifica dell'errore in gradi; azimut e distanza automatici sulle linee
- Pubblicazione su GitHub Pages e uso offline
