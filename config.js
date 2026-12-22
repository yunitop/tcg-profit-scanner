/* TCG Profit & PSA 10 Scanner — runtime configuration (edit before publishing) */
var TCGPS_CONFIG = {
  EXTENSION_NAME: 'TCG Profit & PSA 10 Scanner',
  /*
   * Gumroad license verification (POST https://api.gumroad.com/v2/licenses/verify).
   * Create the product on Gumroad, then paste its product_id (or keep using the permalink).
   * The extension works fully as a free tier until a product is configured.
   */
  GUMROAD_PRODUCT_ID: 'YVr0_AK0xDO3WOfYaUJr9Q==',
  GUMROAD_PRODUCT_PERMALINK: 'tcg-profit-scanner-pro',
  GUMROAD_URL: 'https://goodpicklab.gumroad.com/l/tcg-profit-scanner-pro',
  WEB_APPS: {
    fullArtHunter: 'https://full-art-hunter.vercel.app',
    setRoi: 'https://tcg-set-roi.vercel.app',
    fullCalc: 'https://tcg-profit-calc.vercel.app'
  }
};
if (typeof module === 'object' && module.exports) module.exports = TCGPS_CONFIG;
