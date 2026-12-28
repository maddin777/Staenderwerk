/* Baut aus den Einzeldateien eine einzige HTML-Datei zum Weitergeben: node build.js */
const fs = require('fs'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/\r\n/g, '\n');
function html() {
  return read('index.html')
    .replace('<link rel="stylesheet" href="style.css">', () => `<style>\n${read('style.css')}</style>`)
    .replace(/<script src="([\w.]+)"><\/script>/g, (_, f) => {
      const js = read(f); if (/<\/script/i.test(js)) throw new Error(f + ' enthält ein Skript-Ende');
      return `<script>\n${js}</script>`;
    });
}
if (require.main === module) { fs.writeFileSync(path.join(__dirname, 'Staenderwerk.html'), html()); console.log('Staenderwerk.html geschrieben'); }
module.exports = { html };
