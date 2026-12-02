const plurals = new Intl.PluralRules('ru')

export function formatCount (count: number, one: string, few: string, many = few) {
  const form = plurals.select(count)
  if (form === 'one') return `${count} ${one}`
  if (form === 'few') return `${count} ${few}`
  return `${count} ${many}`
}
