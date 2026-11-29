import vue from 'eslint-plugin-vue'
import { neostandard, plugins } from 'neostandard'

export default [
  { ignores: ['dist/**'] },
  ...neostandard({
    ts: true,
    filesTs: ['**/*.vue'],
    env: ['browser'],
  }),
  ...vue.configs['flat/recommended'],
  {
    files: ['**/*.vue'],
    rules: {
      'vue/require-default-prop': 'off',
    },
    languageOptions: {
      parserOptions: {
        parser: plugins['typescript-eslint'].parser,
      },
    },
  },
]
