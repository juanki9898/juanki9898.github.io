# juanki9898.github.io

Dues eines educatives, sense servidor, sense galetes i sense dependències.

| Adreça | Què és |
|---|---|
| [`/`](https://juanki9898.github.io/) | **Interessos, pas a pas**: estalvi, préstecs i hipoteca variable simulada, amb cada càlcul explicat. En català, castellà i anglès. |
| [`/missatges-secrets/`](https://juanki9898.github.io/missatges-secrets/) | **Missatges secrets**: setze màquines per xifrar i desxifrar, amb reptes. En català i castellà. Funciona sense connexió. |

## Com està fet «Interessos»

HTML, CSS i mòduls de JavaScript que el navegador executa tal com són: no hi ha cap pas de compilació.

| Fitxer | Responsabilitat |
|---|---|
| `assets/js/finance.js` | Matemàtica financera pura |
| `assets/js/rates.js` | Models de Vasicek i CIR: calibratge i simulació exacta |
| `assets/js/series.js` | Dades del BCE, amb la font i la data |
| `assets/js/format.js` | Llegir i escriure nombres segons l'idioma; CSV |
| `assets/js/i18n.js` | Tots els textos i les fonts citades |
| `assets/js/charts.js`, `dom.js` | Gràfics SVG i creació de nodes (sense `innerHTML`) |
| `assets/js/tools.js` | Les tres calculadores |
| `assets/js/main.js` | Idioma, tema, rutes i formularis |

```sh
npm test                     # Node 22 o superior; no cal instal·lar res
python3 -m http.server       # i obre http://localhost:8000
```

### Decisions que convé saber

- **Estalvi**: el tipus és anual efectiu i les aportacions es fan a final de mes.
- **Préstec**: el tipus mensual és TIN/12, com al simulador del Banc d'Espanya. Es calcula sense arrodonir cada quota.
- **Simulació**: els models es calibren amb canvis a 12 mesos. Amb canvis mensuals la volatilitat surt 0,40 punts en lloc de 0,95, perquè la sèrie està suavitzada (autocorrelació de 0,64), i el risc quedaria amagat.
- **La reversió a la mitjana és incerta**: amb les dades mensuals, l'estadístic de Dickey-Fuller és −1,31 i no permet descartar que no n'hi hagi. La web ho avisa.
- **Actualitzar les dades**: afegeix els mesos nous a `assets/js/series.js` i ajusta la mitjana i la desviació al test, que les compara amb les que publica la font.

## `_legacy/`

La primera versió: una aplicació Flask que GitHub Pages no pot executar, i les dades originals (LIBOR a 3 mesos en lliures, sèrie `LIOR3M` de FRED, i tipus hipotecaris del BCE). GitHub Pages no publica les carpetes que comencen per `_`.

## Llicència

Codi MIT. Tipografies amb SIL Open Font License (`assets/fonts/OFL.txt`, `missatges-secrets/fonts/OFL.txt`). Textos i il·lustracions de Missatges secrets: CC BY-SA 4.0.
