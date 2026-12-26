# AdSense setup

1. Create or sign in to your publisher account at https://adsense.google.com/start/ .
2. Connect a domain you own and add it to AdSense. Google normally accepts root domains, qualifying public-suffix subdomains or supported host partners. The current GitHub Pages project URL contains a path and cannot be submitted as a root domain. A custom domain is the simplest option.
3. Follow Google's verification and review instructions at https://support.google.com/adsense/answer/7584263 .
4. Once approved, edit `adSettings` near the end of `app.js`. Enter your own `ca-pub-...` publisher ID and numeric display ad slot ID. The reserved space loads an ad only when both are set.
5. Publish the `ads.txt` entry provided by Google at the root of your approved domain. Configure any required privacy disclosures and consent before serving ads.
6. Commit the changes to the branch used for deployment. Check the site and AdSense status.

Revenue depends on approval, eligible traffic and advertiser demand. Never click your own ads.
