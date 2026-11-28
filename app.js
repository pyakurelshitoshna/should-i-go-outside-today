"use strict";

const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const AIR_QUALITY_URL = "https://air-quality-api.open-meteo.com/v1/air-quality";
const POLLEN_FIELDS = [
  "alder_pollen",
  "birch_pollen",
  "grass_pollen",
  "mugwort_pollen",
  "olive_pollen",
  "ragweed_pollen"
];
const POLLEN_LABELS = {
  alder_pollen: "Alder",
  birch_pollen: "Birch",
  grass_pollen: "Grass",
  mugwort_pollen: "Mugwort",
  olive_pollen: "Olive",
  ragweed_pollen: "Ragweed"
};
const AQI_BREAKPOINTS = [
  { concentration: 0, aqi: 0 },
  { concentration: 9, aqi: 50 },
  { concentration: 35.4, aqi: 100 },
  { concentration: 55.4, aqi: 150 },
  { concentration: 125.4, aqi: 200 },
  { concentration: 225.4, aqi: 300 },
  { concentration: 325.4, aqi: 500 }
];

const form = document.querySelector("#location-form");
const cityInput = document.querySelector("#city-input");
const geolocationButton = document.querySelector("#geolocation-button");
const statusMessage = document.querySelector("#status-message");
const resultsSection = document.querySelector("#results");
const emptyState = document.querySelector("#empty-state");
const metricGrid = document.querySelector("#metric-grid");
const advisoryTags = document.querySelector("#advisory-tags");
let hourlyChart;

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const city = sanitizeCityName(cityInput.value);

  if (!city) {
    setStatus("Enter a valid city name using letters, numbers, spaces, and common punctuation.", "error");
    cityInput.focus();
    return;
  }

  loadForCity(city);
});

geolocationButton.addEventListener("click", () => {
  if (!navigator.geolocation) {
    setStatus("This browser doesn't support location sharing. Try searching for a city instead.", "error");
    return;
  }

  setLoading(true, "Getting your location…");
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      loadForecast({
        latitude: coords.latitude,
        longitude: coords.longitude,
        name: "Your location"
      });
    },
    (error) => {
      const message = error.code === error.PERMISSION_DENIED
        ? "Location access was declined. You can search for a city instead."
        : "We couldn't get your location. Please try a city search.";
      setLoading(false, message, "error");
    },
    { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
  );
});

async function loadForCity(city) {
  setLoading(true, `Looking up ${city}…`);

  try {
    const url = new URL(GEOCODING_URL);
    url.search = new URLSearchParams({ name: city, count: "1", language: "en", format: "json" });
    const response = await fetchJson(url);
    const place = response.results && response.results[0];

    if (!place) {
      throw new Error(`We couldn't find “${city}”. Check the spelling or try a nearby city.`);
    }

    const placeName = [place.name, place.admin1, place.country]
      .filter((part, index, parts) => part && parts.indexOf(part) === index)
      .join(", ");

    await loadForecast({
      latitude: place.latitude,
      longitude: place.longitude,
      name: placeName || city
    });
  } catch (error) {
    showError(error);
  }
}

async function loadForecast(place) {
  setLoading(true, `Checking conditions for ${place.name}…`);

  try {
    const [weather, airQuality, pollen] = await Promise.all([
      fetchJson(buildUrl(FORECAST_URL, {
        latitude: place.latitude,
        longitude: place.longitude,
        current: "temperature_2m,uv_index",
        hourly: "temperature_2m,uv_index",
        forecast_days: "2",
        timezone: "auto",
        temperature_unit: "celsius"
      })),
      fetchJson(buildUrl(AIR_QUALITY_URL, {
        latitude: place.latitude,
        longitude: place.longitude,
        current: "pm2_5",
        hourly: "pm2_5",
        forecast_days: "2",
        timezone: "auto"
      })),
      fetchPollen(place.latitude, place.longitude)
    ]);

    renderForecast(place, weather, airQuality, pollen);
    setLoading(false, "Forecast updated just now.");
  } catch (error) {
    showError(error);
  }
}

async function fetchPollen(latitude, longitude) {
  try {
    return await fetchJson(buildUrl(AIR_QUALITY_URL, {
      latitude,
      longitude,
      hourly: POLLEN_FIELDS.join(","),
      forecast_days: "1",
      timezone: "auto"
    }));
  } catch {
    return null;
  }
}

function buildUrl(base, parameters) {
  const url = new URL(base);
  url.search = new URLSearchParams(parameters);
  return url;
}

function sanitizeCityName(value) {
  const city = value.normalize("NFC").replace(/[\u0000-\u001f\u007f]/g, "").trim();

  if (
    city.length === 0 ||
    city.length > 100 ||
    !/^[\p{L}\p{M}\p{N}\s.'’,()&-]+$/u.test(city)
  ) {
    return "";
  }

  return city;
}

async function fetchJson(url) {
  let response;
  try {
    response = await fetch(url);
  } catch {
    throw new Error("We couldn't reach the forecast service. Check your connection and try again.");
  }

  if (!response.ok) {
    throw new Error(`The forecast service returned an error (${response.status}). Please try again shortly.`);
  }

  const data = await response.json();
  if (data.error) {
    throw new Error(data.reason || "The forecast service couldn't provide data for this location.");
  }

  return data;
}

function renderForecast(place, weather, airQuality, pollenData) {
  const currentTemperature = weather.current?.temperature_2m;
  const currentUv = weather.current?.uv_index;
  const currentPm25 = airQuality.current?.pm2_5;

  if (![currentTemperature, currentUv, currentPm25].every(isFiniteNumber)) {
    throw new Error("Some current readings are missing for this location. Please try again later.");
  }

  const pm25Aqi = pm25ToAqi(currentPm25);
  const pollen = getCurrentPollen(pollenData, airQuality.current?.time);
  const snapshot = {
    temperature: evaluateTemperature(currentTemperature),
    uv: evaluateUv(currentUv),
    air: evaluateAir(pm25Aqi),
    pollen
  };

  document.querySelector("#location-name").textContent = place.name;
  document.querySelector("#updated-time").textContent = `Local time · ${formatLocalTime(weather.current.time)}`;
  renderVerdict(snapshot);
  renderMetrics(snapshot, currentTemperature, currentUv, currentPm25, pm25Aqi);
  renderChart(weather, airQuality, weather.current.time);

  resultsSection.hidden = false;
  emptyState.hidden = true;
}

function getCurrentPollen(data, currentTime) {
  if (!data?.hourly?.time?.length) {
    return null;
  }

  const currentHour = currentTime.slice(0, 13);
  let index = data.hourly.time.findIndex((time) => time.slice(0, 13) === currentHour);
  if (index < 0) {
    index = data.hourly.time.findIndex((time) => time.slice(0, 13) >= currentHour);
  }
  if (index < 0) {
    return null;
  }

  const readings = POLLEN_FIELDS
    .map((field) => ({ field, value: data.hourly[field]?.[index] }))
    .filter((reading) => isFiniteNumber(reading.value));

  if (!readings.length) {
    return null;
  }

  const highest = readings.reduce((current, reading) => reading.value > current.value ? reading : current);
  const level = highest.value < 10 ? "good" : highest.value < 50 ? "caution" : "poor";
  const condition = highest.value < 10 ? "Low" : highest.value < 50 ? "Moderate" : "High";

  return {
    value: highest.value,
    level,
    condition,
    allergen: POLLEN_LABELS[highest.field]
  };
}

function evaluateTemperature(value) {
  if (value >= 16 && value <= 28) {
    return { level: "good", label: "Comfortable", value };
  }
  if ((value >= 5 && value < 16) || (value > 28 && value <= 34)) {
    return { level: "caution", label: value < 16 ? "A little cool" : "A little warm", value };
  }
  return { level: "poor", label: value < 5 ? "Very cool" : "Very warm", value };
}

function evaluateUv(value) {
  if (value < 3) {
    return { level: "good", label: "Low" };
  }
  if (value < 8) {
    return { level: "caution", label: value < 6 ? "Moderate" : "High" };
  }
  return { level: "poor", label: value < 11 ? "Very high" : "Extreme" };
}

function evaluateAir(aqi) {
  if (aqi <= 50) {
    return { level: "good", label: "Good" };
  }
  if (aqi <= 100) {
    return { level: "caution", label: "Moderate" };
  }
  return { level: "poor", label: aqi <= 150 ? "Sensitive groups" : "Unhealthy" };
}

function pm25ToAqi(concentration) {
  const value = Math.max(0, Math.floor(concentration * 10) / 10);
  for (let index = 1; index < AQI_BREAKPOINTS.length; index += 1) {
    const upper = AQI_BREAKPOINTS[index];
    if (value <= upper.concentration) {
      const lower = AQI_BREAKPOINTS[index - 1];
      return Math.round(
        ((upper.aqi - lower.aqi) / (upper.concentration - lower.concentration)) *
          (value - lower.concentration) +
          lower.aqi
      );
    }
  }
  return 500;
}

function renderVerdict(snapshot) {
  const warnings = [];
  const { air, uv, temperature, pollen } = snapshot;

  if (air.level === "poor") {
    warnings.push({
      priority: air.label === "Unhealthy" ? 1 : 2,
      title: air.label === "Unhealthy"
        ? "Air quality is poor today"
        : "Air quality may affect sensitive groups",
      detail: air.label === "Unhealthy"
        ? "Consider a shorter, gentler outing, especially if you’re sensitive to air pollution."
        : "If you’re sensitive to air pollution, consider taking it easy outdoors."
    });
  }
  if (uv.level === "poor") {
    warnings.push({
      priority: 3,
      title: "Plan for strong sunshine today",
      detail: "A shaded or earlier/later outing can feel more comfortable; remember sun protection."
    });
  }
  if (temperature.level === "poor") {
    warnings.push({
      priority: 4,
      title: temperature.label === "Very warm" ? "It’s quite warm outside today" : "It’s quite cool outside today",
      detail: temperature.label === "Very warm"
        ? "Keep your outing comfortable with shade, water, and breaks."
        : "A warm layer can make a short outing more comfortable."
    });
  }
  if (pollen?.level === "poor") {
    warnings.push({
      priority: 5,
      title: "Pollen is elevated today",
      detail: `There may be more ${pollen.allergen.toLowerCase()} pollen around; consider your usual allergy routine.`
    });
  }

  warnings.sort((left, right) => left.priority - right.priority);
  const primary = warnings[0];
  const verdictHeading = document.querySelector("#verdict-heading");
  const verdictDetail = document.querySelector("#verdict-detail");

  if (primary) {
    verdictHeading.textContent = primary.title;
    verdictDetail.textContent = primary.detail;
  } else {
    verdictHeading.textContent = "Great day to be outside";
    verdictDetail.textContent = "Conditions look friendly for a little fresh air. Pick an outing that feels good to you.";
  }

  const cautions = [];
  if (uv.level === "caution" || uv.level === "poor") {
    cautions.push(uv.level === "poor" ? "Very high UV – seek shade and use sun protection" : "UV is up – consider sunscreen");
  }
  if (air.level === "caution" || air.level === "poor") {
    cautions.push(air.level === "poor" ? "Air quality – keep strenuous activity gentle" : "Some sensitivity possible – take it at your pace");
  }
  if (temperature.level === "caution" || temperature.level === "poor") {
    cautions.push(temperature.value > 28
      ? "Warm conditions – water and shade can help"
      : "Cool conditions – a light layer may help");
  }
  if (pollen && (pollen.level === "caution" || pollen.level === "poor")) {
    cautions.push(`${pollen.condition} ${pollen.allergen.toLowerCase()} pollen – follow your usual allergy plan`);
  }

  advisoryTags.replaceChildren(...cautions.map((text) => {
    const tag = document.createElement("span");
    tag.className = "advisory-tag";
    tag.textContent = text;
    return tag;
  }));
}

function renderMetrics(snapshot, temperature, uv, pm25, aqi) {
  const metrics = [
    {
      label: "Temperature",
      value: Math.round(temperature),
      unit: "°C",
      level: snapshot.temperature.level,
      status: snapshot.temperature.label
    },
    {
      label: "UV index",
      value: formatNumber(uv),
      unit: "",
      level: snapshot.uv.level,
      status: snapshot.uv.label
    },
    {
      label: "Air quality · PM2.5",
      value: aqi,
      unit: " AQI",
      level: snapshot.air.level,
      status: `${snapshot.air.label} · ${formatNumber(pm25)} µg/m³`
    }
  ];

  if (snapshot.pollen) {
    metrics.push({
      label: "Pollen · " + snapshot.pollen.allergen,
      value: formatNumber(snapshot.pollen.value),
      unit: " grains/m³",
      level: snapshot.pollen.level,
      status: snapshot.pollen.condition
    });
  }

  metricGrid.replaceChildren(...metrics.map(createMetricCard));
}

function createMetricCard(metric) {
  const card = document.createElement("article");
  card.className = "metric-card";
  card.dataset.level = metric.level;

  const label = document.createElement("p");
  label.className = "metric-label";
  label.textContent = metric.label;

  const value = document.createElement("p");
  value.className = "metric-value";
  value.append(document.createTextNode(metric.value));
  if (metric.unit) {
    const unit = document.createElement("span");
    unit.className = "metric-unit";
    unit.textContent = metric.unit;
    value.append(unit);
  }

  const status = document.createElement("p");
  status.className = "metric-status";
  status.textContent = metric.status;
  card.append(label, value, status);
  return card;
}

function renderChart(weather, airQuality, currentTime) {
  if (typeof Chart === "undefined") {
    throw new Error("The hourly chart couldn't load. Check your connection and refresh the page.");
  }

  const times = weather.hourly.time;
  const start = Math.max(0, times.findIndex((time) => time.slice(0, 13) >= currentTime.slice(0, 13)));
  const visibleTimes = times.slice(start, start + 24);
  const airByTime = new Map(airQuality.hourly.time.map((time, index) => [time, airQuality.hourly.pm2_5[index]]));

  const uvValues = visibleTimes.map((time) => weather.hourly.uv_index[times.indexOf(time)] ?? null);
  const aqiValues = visibleTimes.map((time) => {
    const pm25 = airByTime.get(time);
    return isFiniteNumber(pm25) ? pm25ToAqi(pm25) : null;
  });
  const labels = visibleTimes.map((time) => time.slice(11, 16));

  const context = document.querySelector("#hourly-chart").getContext("2d");
  if (hourlyChart) {
    hourlyChart.destroy();
  }

  hourlyChart = new Chart(context, {
    type: "line",
    data: {
      labels,
      datasets: [
        {
          label: "UV index",
          data: uvValues,
          yAxisID: "y",
          borderColor: "#e5a331",
          backgroundColor: "rgba(229, 163, 49, .12)",
          pointBackgroundColor: "#fff",
          pointBorderColor: "#e5a331",
          pointRadius: 2.5,
          pointHoverRadius: 5,
          borderWidth: 2.5,
          tension: .35,
          spanGaps: true
        },
        {
          label: "PM2.5 AQI",
          data: aqiValues,
          yAxisID: "y1",
          borderColor: "#438bb0",
          backgroundColor: "rgba(67, 139, 176, .08)",
          pointBackgroundColor: "#fff",
          pointBorderColor: "#438bb0",
          pointRadius: 2.5,
          pointHoverRadius: 5,
          borderWidth: 2.5,
          tension: .35,
          spanGaps: true
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: { usePointStyle: true, padding: 11 }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: {
            color: "#7a8d83",
            maxTicksLimit: 8,
            maxRotation: 0,
            font: { family: "DM Sans", size: 11 }
          },
          border: { display: false }
        },
        y: {
          beginAtZero: true,
          suggestedMax: 8,
          position: "left",
          title: { display: true, text: "UV index", color: "#a27627" },
          ticks: { color: "#a27627", precision: 0 },
          grid: { color: "rgba(219, 231, 222, .65)" },
          border: { display: false }
        },
        y1: {
          beginAtZero: true,
          suggestedMax: 100,
          position: "right",
          title: { display: true, text: "PM2.5 AQI", color: "#438bb0" },
          ticks: { color: "#438bb0", precision: 0 },
          grid: { drawOnChartArea: false },
          border: { display: false }
        }
      }
    }
  });
}

function formatNumber(value) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function formatLocalTime(value) {
  const time = value?.slice(11, 16);
  return time || "now";
}

function isFiniteNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function setLoading(loading, message, kind = "") {
  statusMessage.textContent = message;
  statusMessage.dataset.kind = kind || (loading ? "loading" : "");
  form.querySelector('button[type="submit"]').disabled = loading;
  geolocationButton.disabled = loading;
  form.querySelector('button[type="submit"]').textContent = loading ? "Checking…" : "Check my day →";
}

function setStatus(message, kind) {
  statusMessage.textContent = message;
  statusMessage.dataset.kind = kind;
  form.querySelector('button[type="submit"]').disabled = false;
  geolocationButton.disabled = false;
}

function showError(error) {
  setLoading(false, error instanceof Error ? error.message : "Something went wrong. Please try again.", "error");
}
