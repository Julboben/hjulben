// Trail settings shown when nothing is selected.
import { glareStrength, hourPalette } from "../scene-palette.js";
import { store } from "../local-store.js";
import { HOURS, TIME_MARKS, clockTime, hourName, isNight, normalizeHour } from "../time-of-day.js";
import { normalizeAuthor } from "../trail-schema.js";
import { WEATHER_LEVELS, WEATHER_PRESETS, resolveWeather } from "../weather.js";
import { $ } from "./dom.js";
import { editTrail, snapshot } from "./history.js";
import { deferDetails, syncInspector } from "./inspector.js";
import { syncPreviewControls } from "./preview.js";
import { render } from "./render.js";
import { editor } from "./state.js";
import { startWindsock } from "./windsock.js";

export function syncTrailFields() {
  $("trail-name").value = editor.trail.name;
  $("trail-author").value = editor.trail.author || "";
  syncPreviewControls();
  // Don't overwrite notes the author is typing.
  if (document.activeElement !== $("trail-description"))
    $("trail-description").value = editor.trail.description || "";
  syncTimeOfDay();
  $("backdrop").value = editor.trail.backdrop || "hills";
  syncWeather();
}

// A weather level's meter has a cell for each step of its slider (5%).
const METER_CELLS = 20;

/** The pixel icon in front of each weather level's readout. */
const WEATHER_ICONS = { sun: "sun", clouds: "cloud", fog: "fog", rain: "rain", snow: "snowflake", ash: "volcano", lightning: "bolt", wind: "wind" };

/** A pixel icon for a readout, in `color` if given, else the text's. */
function readoutIcon(name, color) {
  const icon = document.createElement("span");
  icon.dataset.icon = name;
  icon.setAttribute("aria-hidden", "true");
  if (color) icon.style.color = color;
  return icon;
}

function showWeatherValue(key) {
  const value = Number($(`weather-${key}`).value) || 0;
  const filled = Math.round(value * METER_CELLS);
  for (const [index, cell] of [...$(`weather-${key}-cells`).children].entries()) cell.classList.toggle("on", index < filled);
  if (key !== "sun")
    $(`weather-${key}-value`).replaceChildren(`${Math.round(value * 100)}%`, readoutIcon(WEATHER_ICONS[key]));
}

/**
 * Beside the sun's level, the glare the game gives it: a strong sun glares
 * and casts rays, which the level alone doesn't tell, as fog, rain and the
 * time of day all temper it. Clouds only dim it as they pass in front.
 */
function showSunGlare(weather = resolveWeather(editor.trail.weather)) {
  const sun = Number($("weather-sun").value) || 0;
  const glare = glareStrength({ timeOfDay: editor.trail.timeOfDay, weather });
  const word = glare >= 0.9 ? "full glare" : glare >= 0.5 ? "strong glare" : glare > 0.05 ? "some glare" : "no glare";
  $("weather-sun-value").replaceChildren(
    `${Math.round(sun * 100)}% · ${word}`,
    readoutIcon(WEATHER_ICONS.sun, "var(--color-weather-sun)"),
  );
}

/**
 * The weather controls: each slider, which way the wind blows, and the preset
 * the weather matches, if any.
 */
function syncWeather() {
  const weather = resolveWeather(editor.trail.weather);
  for (const key of WEATHER_LEVELS) {
    $(`weather-${key}`).value = String(weather[key]);
    showWeatherValue(key);
  }
  showSunGlare(weather);
  for (const direction of ["left", "right"]) {
    const button = $(`wind-${direction}`);
    const active = weather.windDirection === direction;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  }
  for (const button of $("weather-presets").querySelectorAll("button")) {
    const preset = WEATHER_PRESETS.find(({ id }) => id === button.dataset.preset);
    const active = Boolean(preset) && Object.entries(preset.weather).every(([key, value]) => weather[key] === value);
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  }
}

/** The time of day slider, its readout, and the help point it is on, if any. */
function syncTimeOfDay() {
  const hour = normalizeHour(editor.trail.timeOfDay);
  $("time-of-day").value = String(hour);
  showTimeOfDay(hour);
  for (const button of $("time-marks").querySelectorAll("button")) {
    const active = Number(button.dataset.hour) === hour;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  }
}

function showTimeOfDay(hour) {
  // The sun or the moon, in the colour the game draws it at this hour.
  const body = readoutIcon(isNight(hour) ? "moon" : "sun", hourPalette(hour).sun);
  $("time-of-day-value").replaceChildren(`${clockTime(hour)} · ${hourName(hour)}`, body);
}

/** Changes the trail's weather as one undoable step. */
function setWeather(changes) {
  editTrail(() => {
    editor.trail.weather = { ...resolveWeather(editor.trail.weather), ...changes };
  });
}

const AUTHOR_KEY = "hjulben-editor-author";

/** The author last typed in, so new trails are credited to them too. */
export function rememberedAuthor() {
  try {
    return normalizeAuthor(store().getItem(AUTHOR_KEY) || "");
  } catch (_) {
    return "";
  }
}

function rememberAuthor(author) {
  try {
    if (author) store().setItem(AUTHOR_KEY, author);
  } catch (_) {
    // Storage can be full or blocked; the trail still keeps its author.
  }
}

/** Give the trail a new name, as one undoable edit. */
export function renameTrail(name) {
  name = String(name).trim();
  if (!name || name === editor.trail.name) return false;
  editTrail(() => {
    editor.trail.name = name;
  });
  return true;
}

/**
 * A slider that changes the trail live while it is dragged (or stepped with
 * the arrow keys), as one undo step per drag. Its input events change the
 * trail as it goes, so by the change event that ends the drag the trail
 * already has the new value: the undo step is the trail from before the first
 * input instead, or undo would put back the value just set.
 */
export function bindTrailSlider(id, apply, show) {
  let before;
  $(id).addEventListener("input", (event) => {
    before ??= snapshot();
    apply(Number(event.target.value));
    deferDetails();
    show();
    render();
  });
  $(id).addEventListener("change", (event) => {
    editTrail(() => apply(Number(event.target.value)), before);
    before = undefined;
  });
}

function bindTrailInput(id, apply) {
  $(id).addEventListener("change", (event) => editTrail(() => apply(event.target.value)));
}

export function bindTrailFields() {
  // A blank name is refused, as the rename dialog refuses it: the field goes
  // back to the name the trail has.
  $("trail-name").addEventListener("change", (event) => {
    if (!renameTrail(event.target.value)) syncInspector();
  });

  bindTrailInput("trail-author", (value) => {
    const author = normalizeAuthor(value);
    if (author) editor.trail.author = author;
    else delete editor.trail.author;
    rememberAuthor(author);
  });

  bindTrailInput("trail-description", (value) => {
    editor.trail.description = value;
  });

  // The hour, dragged along a strip of the day's skies, with a help point
  // for each of the classic times. Each hour's cell is its sky between the
  // top and the horizon, as the game blends it.
  const cells = Array.from({ length: HOURS }, (_, hour) => {
    const { skyTop, sky } = hourPalette(hour);
    return `color-mix(in srgb, ${skyTop}, ${sky}) ${(hour * 100) / HOURS}% ${((hour + 1) * 100) / HOURS}%`;
  });
  $("time-of-day").style.setProperty("--day-cells", `linear-gradient(to right, ${cells.join(", ")})`);
  bindTrailSlider(
    "time-of-day",
    (hour) => { editor.trail.timeOfDay = normalizeHour(hour); },
    () => {
      showTimeOfDay(editor.trail.timeOfDay);
      showSunGlare();
    },
  );
  for (const mark of TIME_MARKS) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = mark.name;
    button.dataset.hour = String(mark.hour);
    button.title = clockTime(mark.hour);
    button.addEventListener("click", () => {
      if (normalizeHour(editor.trail.timeOfDay) === mark.hour) return;
      editTrail(() => {
        editor.trail.timeOfDay = mark.hour;
      });
    });
    $("time-marks").append(button);
  }

  bindTrailInput("backdrop", (value) => {
    if (value && value !== "hills") editor.trail.backdrop = value;
    else delete editor.trail.backdrop;
  });

  for (const key of WEATHER_LEVELS) {
    const cells = Array.from({ length: METER_CELLS }, () => document.createElement("span"));
    $(`weather-${key}-cells`).append(...cells);
  }
  for (const key of WEATHER_LEVELS)
    bindTrailSlider(
      `weather-${key}`,
      (value) => { editor.trail.weather[key] = value; },
      () => {
        showWeatherValue(key);
        showSunGlare();
      },
    );
  for (const direction of ["left", "right"])
    $(`wind-${direction}`).addEventListener("click", () => {
      if (resolveWeather(editor.trail.weather).windDirection !== direction)
        setWeather({ windDirection: direction });
    });
  // A preset sets everything but the wind's direction, for the author to
  // fine-tune from.
  for (const preset of WEATHER_PRESETS) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = preset.name;
    button.dataset.preset = preset.id;
    button.addEventListener("click", () => setWeather(preset.weather));
    $("weather-presets").append(button);
  }
  startWindsock($("windsock"), () => editor.trail.weather);
}
