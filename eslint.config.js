const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', '.expo/*', 'promo/*', 'fusion-promo/*', 'fusion-promo-2d/*', 'lift-film/*'],
  },
]);
