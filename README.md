# Lletres

App web senzilla per visualitzar lletres de cançons, paràgraf a paràgraf.

## Què fa

- Carrega lletres des de:
  - un arxiu local `.txt` o `.json`
  - text enganxat directament
- Desa el repertori com a fitxer `.json` (per tornar-lo a obrir després). En carregar un JSON, el text es copia a la caixa d'edició per poder-lo modificar
- Mostra **un paràgraf a la vegada**, en gran, centrat a la pantalla
- **Barra espaiadora** (o fletxa dreta / clic) per passar al paràgraf següent
- **Fletxes amunt/avall** per canviar de **cançó** (títols `#`). `##` subtítol, `###` secció (estrofa/tornada)
- Mida de lletra i amplada de text configurables
- **Transició fade in/out** ajustable (ms) en canviar de paràgraf
- **Ajust automàtic**: si un paràgraf és molt llarg, s'encongeix perquè càpiga sencer a la pantalla segons la mida configurada
- Estètica estil LaboApp (fosc/negre amb accent blau), amb temes fosc / clar / sèpia
- La configuració (mida, tema, amplada, transició), el text carregat i la posició actual es desen en tancar i es restauren en tornar a obrir

## Format de text (cançons)

- `# ` = **títol de cançó** (pantalla gran). `↑/↓` canvia de cançó.
- `## ` = **subtítol** (apareix a la mateixa pantalla que el títol, més petit, just a sota). Si es posa al mig d'una cançó, es mostra com a pantalla pròpia petita.
- `### ` = **secció** (estrofa, tornada, pont...) com a etiqueta pròpia.

```txt
# Nom de la cançó
## Artista / nota

### Vers 1
Primera estrofa...

### Tornada
Text de la tornada...

# Una altra cançó
## Subtítol
### Vers 1
Lletra...
```

## Format JSON

```json
{
  "name": "El meu repertori",
  "songs": [
    { "title": "Cançó 1", "text": "Estrofa 1...\n\nEstrofa 2..." },
    { "title": "Cançó 2", "text": "..." }
  ]
}
```

## Com obrir-la

És una app estàtica (sense dependències). Obre `index.html` al navegador:

```bash
xdg-open "/home/dani/Dani APPS/Apps Music/lletres/index.html"
```

## Controls

- `Espai` / `→` / `Av Pàg`: paràgraf següent
- `←` / `Re Pàg`: paràgraf anterior
- `↑` / `↓`: cançó anterior / següent
- `Inici` / `Fi`: primer / últim paràgraf de la cançó
- `F`: pantalla completa
- `M`: mostra / amaga el menú
- Clic sobre la lletra: següent paràgraf
