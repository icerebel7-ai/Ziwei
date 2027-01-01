const { resolve } = require('node:path')

module.exports = async function compileCss(base) {
  const web = require('node:module').createRequire(resolve(base,'package.json'))
  const from = resolve(base,'app/globals.css')
  const {css} = await web('postcss')([web('@tailwindcss/postcss')({base})]).process(require('node:fs').readFileSync(from,'utf8'),{from})
  return css
}
