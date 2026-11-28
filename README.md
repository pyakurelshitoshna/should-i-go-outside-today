# Should I Go Outside Today?

A static, mobile-friendly page that combines local weather, UV index, PM2.5-based air quality, and available pollen forecasts into a simple outdoor outlook. Search for a city or allow browser location access to see current conditions and an hourly chart for the next 24 hours.

## Data sources and attribution

Weather, air-quality, and geocoding data are provided by [Open-Meteo](https://open-meteo.com/). Open-Meteo offers free API access subject to its applicable [terms of use](https://open-meteo.com/en/terms). This project does not create or claim ownership of Open-Meteo's data. Please retain this attribution and review the provider's current terms before reusing data, especially for commercial purposes.

The app uses these no-key APIs:

- **Geocoding API** — converts a city name into coordinates: `https://geocoding-api.open-meteo.com/v1/search`
- **Weather Forecast API** — current temperature and UV index, plus hourly forecasts: `https://api.open-meteo.com/v1/forecast`
- **Air Quality API** — PM2.5 and, when supported and available, pollen forecasts: `https://air-quality-api.open-meteo.com/v1/air-quality`
- **Chart.js** — draws the hourly chart and is loaded from jsDelivr's CDN.

All external resources used by the app—including APIs, Chart.js, and Google Fonts—are requested over HTTPS. The displayed air-quality index is calculated from PM2.5 using US EPA concentration breakpoints. Pollen data is optional; its badge is omitted if usable pollen readings aren't returned.

## Privacy and data handling

There is no backend, account system, analytics, advertising, cookie use, local storage, or app-side logging/tracking. The app does not send data to the project owner. It does not retain information between visits.

**For live forecasts, some information is transmitted to Open-Meteo:** a city search sends the typed city name to its geocoding API; after that, the resulting coordinates are sent to its forecast APIs. If you choose browser geolocation, your coordinates are sent to those forecast APIs instead. These requests are made directly from your browser. Like any network request, Open-Meteo may also receive ordinary connection metadata such as your IP address. This project cannot make claims about the provider's own retention or logging; see [Open-Meteo's terms](https://open-meteo.com/en/terms) for its policies.

Accordingly, the app itself does not store or log user data, but it does transmit a location query or coordinates to its data provider to fulfill the requested forecast. Saying that no data is transmitted anywhere would not accurately describe how this app works.

## Disclaimer

This tool provides general informational guidance only. It is not medical advice, professional health guidance, or official weather or safety advice. Conditions and forecasts can change and may not reflect your specific needs. Consult official local weather, air-quality, and public-health sources for important or health-related decisions, and follow advice from a qualified professional.

## Run locally

1. Download or clone this folder.
2. Open `index.html` in a modern browser.
3. Search for a city to load its outlook. Browser location access generally requires a secure context such as `https://` or `localhost`.

No build step, package installation, or API key is required. An internet connection is needed for the Open-Meteo APIs, fonts, and Chart.js CDN.

## Deploy for free with GitHub Pages

1. Create a new GitHub repository and add `index.html`, `style.css`, `app.js`, `README.md`, `LICENSE`, and `.gitignore` to its root.
2. Push the files to the repository's default branch.
3. On GitHub, open the repository's **Settings** → **Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**.
5. Select the default branch and the `/(root)` folder, then select **Save**.
6. Wait for the Pages deployment to finish. Open the published URL shown in the Pages settings.

The site is static and needs no server-side configuration. For browser geolocation, use the HTTPS GitHub Pages URL rather than opening a local file.

## Contributing

This is an open-source project. Anyone is welcome to fork it, adapt it, or suggest improvements through an issue or pull request. Please keep data-source attribution and privacy disclosures accurate when making changes.

## License

The project code is provided under the MIT License; see [LICENSE](LICENSE). The license applies to this project's code, not to third-party services, fonts, libraries, or Open-Meteo data, which remain subject to their own terms.
