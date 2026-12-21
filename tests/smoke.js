// Test di collaudo: apre l'app in Chromium e verifica le funzioni principali.
// Uso:  node tests/smoke.js
// Richiede Playwright (require('playwright')) con Chromium installato.
const path = require("path");
const { chromium } = require("playwright");

const URL = "file://" + path.resolve(__dirname, "..", "index.html");
let failures = 0;
function check(cond, label) {
  console.log((cond ? "  ok   " : "  FAIL ") + label);
  if (!cond) failures++;
}

let browser;
const jsErrors = [];
(async () => {
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(5000);
  page.on("pageerror", (e) => jsErrors.push(e.message));
  page.on("dialog", (d) => d.accept());

  await page.goto(URL);
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  console.log("Homepage");
  check(await page.isVisible("#home-overlay"), "la homepage è visibile all'avvio");
  await page.click("#home-start");
  await page.waitForTimeout(500);
  check(!(await page.isVisible("#home-overlay")), "\"Inizia\" chiude la homepage");
  await page.click("#panel-home-btn");
  await page.waitForTimeout(100);
  check(await page.isVisible("#home-overlay"), "il pulsante casa riapre la homepage");
  await page.click("#home-start");
  await page.waitForTimeout(500);

  console.log("Carta");
  const imgW = await page.$eval("#map-img", (i) => i.naturalWidth);
  check(imgW === 900, "mappa.jpg caricata (900 px, trovato " + imgW + ")");

  console.log("Punti");
  await page.click("#btn-add");
  await page.mouse.click(500, 400);
  check((await page.$$(".poi-card")).length === 1, "un clic sulla carta crea un punto");
  await page.fill("#ed-name", "<img src=x onerror=window.__xss=1>Vetta");
  await page.click(".ed-save");
  check((await page.$$(".poi-card img")).length === 0, "il nome del punto non viene eseguito come HTML");
  check(!(await page.evaluate(() => window.__xss)), "nessuno script iniettato");
  await page.click("#btn-add");
  await page.mouse.click(700, 250);
  await page.evaluate(() => { startLink(pois[0].id); selectPoi(pois[1].id); });
  check(await page.evaluate(() => lines.length) === 1, "collegamento tra due punti creato");

  await page.reload();
  check((await page.$$(".poi-card")).length === 2, "i punti restano dopo il ricaricamento");
  check(await page.evaluate(() => lines.length) === 1, "le linee restano dopo il ricaricamento");
  await page.click("#home-start");
  await page.waitForTimeout(500);

  console.log("Bussola");
  await page.click(".tab:nth-child(2)");
  await page.click("#compass-toggle");
  check(await page.isVisible("#compass-wrap"), "la bussola compare");
  await page.fill("#bezel-input", "300");
  await page.evaluate(() => setBezelDirect());
  const az = await page.evaluate(() => ((-bezelAngle % 360) + 360) % 360);
  check(az === 60, "ghiera a 300° → azimut 60° (trovato " + az + ")");
  check((await page.textContent("#azimut-display")).startsWith("060"), "il pannello mostra azimut 060");
  check(!(await page.textContent("#align-status")).includes("ALLINEATO"), "non allineata con corpo a 0°");

  console.log("Panorama");
  await page.click("#view-toggle");
  check(await page.isVisible("#panorama-canvas"), "il panorama compare");
  check(!(await page.isVisible("#map-img")), "la carta si nasconde");
  check(await page.evaluate(() => bodyAngle) === 0, "entrando il corpo riparte da 0°");
  check(await page.$eval("#view-toggle", (b) => b.classList.contains("pano")), "l'interruttore segnala la vista panorama");
  check(await page.isVisible("#compass-toggle .lbl-on"), "il pulsante bussola dice \"Nascondi\" mentre è visibile");
  const before = await page.evaluate(() => bodyAngle);
  await page.mouse.move(900, 600);
  await page.mouse.down();
  await page.mouse.move(1000, 600, { steps: 5 });
  await page.mouse.up();
  const after = await page.evaluate(() => bodyAngle);
  check(after !== before, "trascinare il panorama ruota la vista (" + before + "° → " + after.toFixed(1) + "°)");
  await page.evaluate(() => { bodyAngle = 60; applyTransforms(); });
  check((await page.textContent("#align-status")).includes("ALLINEATO"), "corpo a 60° → ALLINEATO");
  check(await page.isVisible("#direction-hint"), "compare il suggerimento di direzione");

  console.log("Reset");
  await page.click("#home-btn");
  check(!(await page.isVisible("#panorama-canvas")), "il reset torna alla carta");
  check(await page.evaluate(() => bodyAngle === 0 && bezelAngle === 0), "il reset azzera la bussola");

  console.log("Errori JavaScript");
  check(jsErrors.length === 0, "nessun errore (" + (jsErrors.join(" | ") || "0") + ")");

  await browser.close();
  console.log(failures ? "\n" + failures + " controlli falliti" : "\nTutti i controlli superati");
  process.exit(failures ? 1 : 0);
})().catch(async (e) => {
  console.log("\n  FAIL il test si è interrotto: " + e.message.split("\n")[0]);
  if (jsErrors.length) console.log("  Errori JavaScript nella pagina: " + jsErrors.join(" | "));
  if (browser) await browser.close();
  process.exit(1);
});
