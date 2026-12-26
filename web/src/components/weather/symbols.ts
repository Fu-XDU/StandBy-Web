import { conditionSymbolName } from './symbolName'

const symbolUrls = import.meta.glob('./assets/symbols/*.svg', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>

export { conditionSymbolName }

export function weatherSymbolUrl(name: string): string {
  return symbolUrls[`./assets/symbols/${name}.svg`] ?? symbolUrls['./assets/symbols/cloud.fill.svg'] ?? ''
}
