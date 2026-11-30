// Même règle que safeHref() dans script.js : une page du site ("oemm.html",
// "oemm.html#teaser"), une ancre ("#noscreations") ou une adresse https.
// Tout autre lien (javascript:, data:, http:…) est refusé dans le Studio,
// et de toute façon neutralisé par le site.
const LINK = /^(#[\w-]*|[\w-]+\.html(#[\w-]*)?|https:\/\/\S+)$/

export function validLink(link) {
  if (!link || LINK.test(link.trim())) return true
  return 'Lien non valide : un fichier .html du site (ex : "oemm.html"), une ancre ("#noscreations") ou une adresse https.'
}
