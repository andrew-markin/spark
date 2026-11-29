import { execFileSync } from 'child_process'
import fs from 'fs'
import https from 'https'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const currentIsoDate = new Date().toISOString().slice(0, 10)

// Node's fetch hangs on this host whatever it tries, plain https goes through
const getJSON = (url) =>
  new Promise((resolve, reject) => {
    const request = https.get(url, { headers: { accept: 'application/json' } }, (response) => {
      if (response.statusCode !== 200) {
        response.resume()
        reject(new Error(`GeoNames request failed with HTTP ${response.statusCode}`))
        return
      }
      let body = ''
      response.on('data', (chunk) => (body += chunk))
      response.on('end', () => {
        try {
          resolve(JSON.parse(body))
        } catch (error) {
          reject(error)
        }
      })
    })
    request.setTimeout(30000, () => request.destroy(new Error('GeoNames request timed out')))
    request.on('error', reject)
  })

async function getCountries(lang) {
  const url = new URL(GEONAMES_ENDPOINT)
  url.searchParams.set('username', GEONAMES_USERNAME)
  url.searchParams.set('lang', lang)
  // GeoNames sometimes leaves a request hanging, a new one usually goes through
  let data
  for (let attempt = 1; !data; attempt++) {
    try {
      data = await getJSON(url)
    } catch (error) {
      if (attempt >= 3) throw error
      console.log(`GeoNames request (${lang}) failed, retrying: ${error.message}`)
    }
  }
  // GeoNames reports errors, like an exceeded limit or a wrong username, with HTTP 200
  if (!Array.isArray(data.geonames)) {
    throw new Error(`GeoNames request failed: ${data.status?.message ?? 'no data'}`)
  }
  return data
}

function getNpmPackageVersion(packageName) {
  try {
    const result = execFileSync('npm', ['list', packageName, '--json'], { encoding: 'utf8' })
    const data = JSON.parse(result)
    return data.dependencies[packageName].version
  } catch {
    return null
  }
}

const GEONAMES_ENDPOINT = 'https://secure.geonames.org/countryInfoJSON'
const GEONAMES_USERNAME = process.env.GEONAMES_USERNAME || 'demo'

// Fetched before anything is changed, so a failed request leaves the project as it was
const countriesEN = await getCountries('en')
const countriesRU = await getCountries('ru')

const countryCodesSet = new Set()
const countriesENMap = new Map()
const countriesRUMap = new Map()

countriesEN.geonames.forEach((item) => {
  countriesENMap.set(item.countryCode, item)
  countryCodesSet.add(item.countryCode)
})

countriesRU.geonames.forEach((item) => {
  countriesRUMap.set(item.countryCode, item)
  countryCodesSet.add(item.countryCode)
})
const countryCodes = Array.from(countryCodesSet)

const result = []

// Patches are applied before the check of the capitals below, so a patch can fill in a capital
// GeoNames lacks in one of the languages (which is how Israel, Palestine, Western Sahara and the
// British Indian Ocean Territory, dropped silently until then, are back in the dataset)

// Internationally recognized capitals where GeoNames gives a contested one
const countryENPatches = new Map([
  ['kz', { capital: 'Astana' }],
  ['il', { capital: 'Tel Aviv' }],
  ['ps', { capital: 'Ramallah' }]
])

const countryRUPatches = new Map([
  ['kz', { capital: 'Астана' }],
  ['il', { capital: 'Тель-Авив' }],
  ['ps', { capital: 'Рамалла' }],
  ['eh', { capital: 'Эль-Ааюн' }],
  ['io', { capital: 'Диего-Гарсия' }],
  // Ambiguous capitals of the Capital - Country course, named apart
  ['nf', { capital: 'Кингстон (остров Норфолк)', countryName: 'Остров Норфолк' }],
  ['ky', { capital: 'Джорджтаун (Каймановы острова)', countryName: 'Каймановы острова' }],
  ['cc', { capital: 'Уэст-Айленд', countryName: 'Кокосовые острова' }],
  ['mm', { capital: 'Нейпьидо' }],
  ['pm', { capital: 'Сен-Пьер' }],
  ['tv', { capital: 'Фунафути' }],
  ['br', { capital: 'Бразилиа' }],
  ['cd', { countryName: 'ДР Конго' }],
  // GeoNames writes the island names inconsistently: "Фарерские о-ва", but "Каймановы
  // Острова". Spelled out the same way.
  ['gs', { countryName: 'Южная Георгия и Южные Сандвичевы острова' }],
  ['pn', { countryName: 'Острова Питкэрн' }],
  ['cx', { countryName: 'Остров Рождества' }],
  ['fk', { countryName: 'Фолклендские острова' }],
  ['sh', { countryName: 'Остров Святой Елены' }],
  ['vg', { countryName: 'Виргинские острова (Великобритания)' }],
  ['tc', { countryName: 'Острова Тёркс и Кайкос' }],
  ['fo', { countryName: 'Фарерские острова' }],
  ['mp', { countryName: 'Северные Марианские острова' }],
  ['bm', { countryName: 'Бермудские острова' }],
  ['im', { countryName: 'Остров Мэн' }],
  ['sc', { countryName: 'Сейшельские острова' }],
  ['vi', { countryName: 'Виргинские острова (США)' }],
  ['mh', { countryName: 'Маршалловы острова' }],
  ['sb', { countryName: 'Соломоновы острова' }],
  ['km', { countryName: 'Коморские острова' }]
])

const englishRegExp = /[a-zA-Z]/
// Flags are served as files, the service worker precaches them for offline use
const flagsDirectory = path.join(__dirname, 'public/flags')

fs.rmSync(flagsDirectory, { recursive: true, force: true })
fs.mkdirSync(flagsDirectory, { recursive: true })

for (const countryCode of countryCodes) {
  const code = countryCode.toLowerCase()

  let countryEN = countriesENMap.get(countryCode)
  let countryRU = countriesRUMap.get(countryCode)
  if (countryENPatches.has(code)) countryEN = { ...countryEN, ...countryENPatches.get(code) }
  if (countryRUPatches.has(code)) countryRU = { ...countryRU, ...countryRUPatches.get(code) }

  // Reported, so a country missing from the dataset is seen and its capital patched if wrong
  if (!countryEN || !countryRU || !countryEN.capital || !countryRU.capital) {
    console.log(`SKIPPED: no name or capital: ${countryCode} -- ` +
      `${countryEN?.countryName ?? countriesENMap.get(countryCode)?.countryName ?? '?'}`)
    continue
  }

  const flagSourcePath = path.join(__dirname, `node_modules/flag-icons/flags/4x3/${code}.svg`)
  if (!fs.existsSync(flagSourcePath)) {
    console.log(`SKIPPED: no flag in flag-icons: ${code} -- ${countryEN.countryName}`)
    continue
  }

  fs.copyFileSync(flagSourcePath, path.join(flagsDirectory, `${code}.svg`))

  if (englishRegExp.test(countryRU.capital)) {
    console.log(
      `WARNING: Broken capital (RU): ${countryRU.capital} -- ${countryRU.countryName} -- ${code}`
    )
  }

  result.push({
    code,
    name: { en: countryEN.countryName, ru: countryRU.countryName },
    capital: { en: countryEN.capital, ru: countryRU.capital },
    population: Number(countryEN.population)
  })
}

// A capital shared by two countries is ambiguous in the Capital - Country course, a patch
// above is to name them apart
for (const lang of ['en', 'ru']) {
  const byCapital = new Map()
  for (const country of result) {
    const capital = country.capital[lang]
    if (!byCapital.has(capital)) byCapital.set(capital, [])
    byCapital.get(capital).push(country.code)
  }
  for (const [capital, codes] of byCapital) {
    if (codes.length > 1) console.log(`WARNING: Ambiguous capital (${lang}): ${capital} -- ${codes.join(', ')}`)
  }
}

function fixCodeSync(path) {
  execFileSync('npx', ['eslint', path, '--fix'])
  execFileSync('npx', ['prettier', '--write', path])
}

// Sort by population

result.sort((left, right) => {
  return left.population - right.population
})

// Assign levels

const groupSize = Math.ceil(result.length / 10)
result.forEach((country, index) => {
  country.level = 1 + Math.floor(index / groupSize)
})

// Write dataset

const datasetPath = path.join(__dirname, 'src/dataset.js')
fs.writeFileSync(
  datasetPath,
  `
// Derived from GeoNames data (https://www.geonames.org/)
// License: Creative Commons Attribution 4.0 (CC BY 4.0)
// Contains curated corrections for data accuracy
// Last updated: ${currentIsoDate}

export default ${JSON.stringify(result, null, 2)}
`
)

fixCodeSync(datasetPath)

// Update CREDITS.md file

const creditsPath = path.join(__dirname, 'CREDITS.md')
let creditsContent = fs.readFileSync(creditsPath, 'utf8')

creditsContent = creditsContent.replace(
  /<!-- DATASET_UPDATE_DATE -->.*<!-- \/DATASET_UPDATE_DATE -->/,
  `<!-- DATASET_UPDATE_DATE -->${currentIsoDate}<!-- /DATASET_UPDATE_DATE -->`
)

const flagIconsVersion = getNpmPackageVersion('flag-icons')

creditsContent = creditsContent.replace(
  /<!-- FLAG_ICONS_VERSION -->.*<!-- \/FLAG_ICONS_VERSION -->/,
  `<!-- FLAG_ICONS_VERSION -->${flagIconsVersion}<!-- /FLAG_ICONS_VERSION -->`
)

fs.writeFileSync(creditsPath, creditsContent, 'utf8')
