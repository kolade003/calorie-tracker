/**
 * NutriFlow — Calorie & Macro Tracker
 * All data is persisted in localStorage. No backend required.
 *
 * Security notes:
 * - All DOM manipulation uses safe methods (textContent, createElement, setAttribute, appendChild).
 * - No innerHTML, outerHTML, document.write, or insertAdjacentHTML is used.
 * - No alert(), confirm(), or prompt() is used.
 * - Input is validated before storage.
 * - localStorage stores non-sensitive nutrition data only (no auth tokens or PII).
 */

'use strict';

// ===== Constants =====

const STORAGE_KEYS = {
  MEALS: 'nutriflow_meals',
  GOALS: 'nutriflow_goals',
};

const DEFAULT_GOALS = {
  calories: 2000,
  protein: 150,
  carbs: 250,
  fat: 65,
};

const MEAL_TYPES = {
  breakfast: { label: 'Breakfast', emoji: '🌅' },
  lunch: { label: 'Lunch', emoji: '☀️' },
  dinner: { label: 'Dinner', emoji: '🌙' },
  snack: { label: 'Snack', emoji: '🍎' },
};

const PRESETS = [
  { name: 'Oatmeal Bowl', emoji: '🥣', calories: 310, protein: 11, carbs: 54, fat: 6, type: 'breakfast' },
  { name: 'Chicken Breast', emoji: '🍗', calories: 284, protein: 53, carbs: 0, fat: 6, type: 'lunch' },
  { name: 'Greek Yogurt', emoji: '🥛', calories: 130, protein: 17, carbs: 6, fat: 4, type: 'snack' },
  { name: 'Salmon Fillet', emoji: '🐟', calories: 367, protein: 34, carbs: 0, fat: 22, type: 'dinner' },
  { name: 'Protein Shake', emoji: '🥤', calories: 220, protein: 30, carbs: 12, fat: 5, type: 'snack' },
  { name: 'Rice & Veggies', emoji: '🍚', calories: 340, protein: 8, carbs: 62, fat: 6, type: 'lunch' },
  { name: 'Eggs & Toast', emoji: '🍳', calories: 350, protein: 20, carbs: 30, fat: 16, type: 'breakfast' },
  { name: 'Mixed Nuts', emoji: '🥜', calories: 175, protein: 5, carbs: 6, fat: 16, type: 'snack' },
];

const SVG_NS = 'http://www.w3.org/2000/svg';
const RING_RADIUS = 75;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

// ===== Utility Functions =====

/**
 * Get today's date string in YYYY-MM-DD format.
 */
function getTodayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Format a date string nicely for display.
 */
function formatDisplayDate() {
  return new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

/**
 * Validate a numeric input value. Returns a sanitized number or null.
 */
function sanitizeNumber(value, min, max) {
  const num = parseFloat(value);
  if (Number.isNaN(num) || num < min || num > max) {
    return null;
  }
  return Math.round(num * 10) / 10;
}

/**
 * Validate a string input. Returns a trimmed string or null.
 */
function sanitizeString(value, maxLength) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > maxLength) return null;
  return trimmed;
}

/**
 * Generate a simple unique ID.
 */
function generateId() {
  const array = new Uint32Array(2);
  crypto.getRandomValues(array);
  return `${Date.now()}-${array[0].toString(36)}-${array[1].toString(36)}`;
}

// ===== Storage Layer =====

function loadMeals() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.MEALS);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    return parsed;
  } catch {
    return {};
  }
}

function saveMeals(mealsData) {
  try {
    localStorage.setItem(STORAGE_KEYS.MEALS, JSON.stringify(mealsData));
  } catch {
    // Storage full or unavailable — silently fail for non-critical data
  }
}

function getTodayMeals() {
  const allMeals = loadMeals();
  const today = getTodayKey();
  return Array.isArray(allMeals[today]) ? allMeals[today] : [];
}

function saveTodayMeals(meals) {
  const allMeals = loadMeals();
  allMeals[getTodayKey()] = meals;
  saveMeals(allMeals);
}

function loadGoals() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.GOALS);
    if (!raw) return { ...DEFAULT_GOALS };
    const parsed = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return { ...DEFAULT_GOALS };
    return {
      calories: typeof parsed.calories === 'number' ? parsed.calories : DEFAULT_GOALS.calories,
      protein: typeof parsed.protein === 'number' ? parsed.protein : DEFAULT_GOALS.protein,
      carbs: typeof parsed.carbs === 'number' ? parsed.carbs : DEFAULT_GOALS.carbs,
      fat: typeof parsed.fat === 'number' ? parsed.fat : DEFAULT_GOALS.fat,
    };
  } catch {
    return { ...DEFAULT_GOALS };
  }
}

function saveGoals(goals) {
  try {
    localStorage.setItem(STORAGE_KEYS.GOALS, JSON.stringify(goals));
  } catch {
    // silently fail
  }
}

// ===== State =====

let currentFilter = 'all';

// ===== DOM References =====

const DOM = {
  currentDate: document.getElementById('current-date'),
  statsGrid: document.getElementById('stats-grid'),
  calorieRing: document.getElementById('calorie-ring'),
  ringRemaining: document.getElementById('ring-remaining'),
  macroBars: document.getElementById('macro-bars'),
  addMealForm: document.getElementById('add-meal-form'),
  mealList: document.getElementById('meal-list'),
  mealFilters: document.getElementById('meal-filters'),
  presetsGrid: document.getElementById('presets-grid'),
  goalsModal: document.getElementById('goals-modal'),
  goalsForm: document.getElementById('goals-form'),
  btnSetGoals: document.getElementById('btn-set-goals'),
  btnCancelGoals: document.getElementById('btn-cancel-goals'),
  toastContainer: document.getElementById('toast-container'),
  goalCalories: document.getElementById('goal-calories'),
  goalProtein: document.getElementById('goal-protein'),
  goalCarbs: document.getElementById('goal-carbs'),
  goalFat: document.getElementById('goal-fat'),
  mealName: document.getElementById('meal-name'),
  mealCalories: document.getElementById('meal-calories'),
  mealType: document.getElementById('meal-type'),
  mealProtein: document.getElementById('meal-protein'),
  mealCarbs: document.getElementById('meal-carbs'),
  mealFat: document.getElementById('meal-fat'),
};

// ===== Toast Notifications =====

function showToast(message, type) {
  const toast = document.createElement('div');
  toast.classList.add('toast', `toast--${type}`);
  toast.textContent = message;
  DOM.toastContainer.appendChild(toast);

  setTimeout(() => {
    if (toast.parentNode) {
      toast.parentNode.removeChild(toast);
    }
  }, 3000);
}

// ===== Render: Date =====

function renderDate() {
  DOM.currentDate.textContent = '📅 ' + formatDisplayDate();
}

// ===== Render: Stats Grid =====

function renderStatsGrid() {
  const meals = getTodayMeals();
  const goals = loadGoals();

  const totals = meals.reduce(
    (acc, m) => {
      acc.calories += m.calories || 0;
      acc.protein += m.protein || 0;
      acc.carbs += m.carbs || 0;
      acc.fat += m.fat || 0;
      return acc;
    },
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  );

  const stats = [
    { key: 'calories', label: 'Calories', value: Math.round(totals.calories), unit: 'kcal', goal: goals.calories },
    { key: 'protein', label: 'Protein', value: Math.round(totals.protein * 10) / 10, unit: 'g', goal: goals.protein },
    { key: 'carbs', label: 'Carbs', value: Math.round(totals.carbs * 10) / 10, unit: 'g', goal: goals.carbs },
    { key: 'fat', label: 'Fat', value: Math.round(totals.fat * 10) / 10, unit: 'g', goal: goals.fat },
  ];

  DOM.statsGrid.replaceChildren();

  stats.forEach((stat) => {
    const card = document.createElement('div');
    card.classList.add('stat-card', `stat-card--${stat.key}`);

    const label = document.createElement('div');
    label.classList.add('stat-card__label');
    label.textContent = stat.label;

    const value = document.createElement('div');
    value.classList.add('stat-card__value');
    value.textContent = stat.value.toLocaleString();

    const unit = document.createElement('div');
    unit.classList.add('stat-card__unit');
    unit.textContent = stat.unit;

    const goal = document.createElement('div');
    goal.classList.add('stat-card__goal');
    goal.textContent = `/ ${stat.goal}${stat.unit}`;

    card.appendChild(label);
    card.appendChild(value);
    card.appendChild(unit);
    card.appendChild(goal);
    DOM.statsGrid.appendChild(card);
  });

  return totals;
}

// ===== Render: Calorie Ring =====

function renderCalorieRing(totals) {
  const goals = loadGoals();
  const consumed = Math.round(totals.calories);
  const goal = goals.calories;
  const percentage = Math.min(consumed / goal, 1);
  const dashOffset = RING_CIRCUMFERENCE * (1 - percentage);

  // Build SVG safely using DOM API
  DOM.calorieRing.replaceChildren();

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.classList.add('calorie-ring__svg');
  svg.setAttribute('viewBox', '0 0 200 200');
  svg.setAttribute('aria-hidden', 'true');

  // Gradient definition
  const defs = document.createElementNS(SVG_NS, 'defs');
  const linearGradient = document.createElementNS(SVG_NS, 'linearGradient');
  linearGradient.setAttribute('id', 'ring-gradient');
  linearGradient.setAttribute('x1', '0%');
  linearGradient.setAttribute('y1', '0%');
  linearGradient.setAttribute('x2', '100%');
  linearGradient.setAttribute('y2', '100%');

  const stop1 = document.createElementNS(SVG_NS, 'stop');
  stop1.setAttribute('offset', '0%');
  stop1.setAttribute('stop-color', 'hsl(168, 80%, 50%)');

  const stop2 = document.createElementNS(SVG_NS, 'stop');
  stop2.setAttribute('offset', '100%');
  stop2.setAttribute('stop-color', 'hsl(200, 85%, 55%)');

  linearGradient.appendChild(stop1);
  linearGradient.appendChild(stop2);
  defs.appendChild(linearGradient);
  svg.appendChild(defs);

  // Background circle
  const bgCircle = document.createElementNS(SVG_NS, 'circle');
  bgCircle.classList.add('calorie-ring__bg');
  bgCircle.setAttribute('cx', '100');
  bgCircle.setAttribute('cy', '100');
  bgCircle.setAttribute('r', String(RING_RADIUS));
  svg.appendChild(bgCircle);

  // Progress circle
  const progressCircle = document.createElementNS(SVG_NS, 'circle');
  progressCircle.classList.add('calorie-ring__progress');
  progressCircle.setAttribute('cx', '100');
  progressCircle.setAttribute('cy', '100');
  progressCircle.setAttribute('r', String(RING_RADIUS));
  progressCircle.setAttribute('stroke-dasharray', String(RING_CIRCUMFERENCE));
  progressCircle.setAttribute('stroke-dashoffset', String(RING_CIRCUMFERENCE));
  svg.appendChild(progressCircle);

  DOM.calorieRing.appendChild(svg);

  // Center text
  const center = document.createElement('div');
  center.classList.add('calorie-ring__center');

  const valueEl = document.createElement('span');
  valueEl.classList.add('calorie-ring__value');
  valueEl.textContent = consumed.toLocaleString();

  const labelEl = document.createElement('span');
  labelEl.classList.add('calorie-ring__label');
  labelEl.textContent = 'calories';

  center.appendChild(valueEl);
  center.appendChild(labelEl);
  DOM.calorieRing.appendChild(center);

  // Remaining text
  DOM.ringRemaining.replaceChildren();
  const remaining = Math.max(0, goal - consumed);
  const remainingSpan = document.createElement('span');
  remainingSpan.textContent = remaining.toLocaleString();
  DOM.ringRemaining.appendChild(remainingSpan);
  const remainingText = document.createTextNode(' kcal remaining');
  DOM.ringRemaining.appendChild(remainingText);

  // Animate the ring after a small delay to trigger transition
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      progressCircle.setAttribute('stroke-dashoffset', String(dashOffset));
    });
  });
}

// ===== Render: Macro Bars =====

function renderMacroBars(totals) {
  const goals = loadGoals();

  const macros = [
    { key: 'protein', label: 'Protein', current: totals.protein, goal: goals.protein },
    { key: 'carbs', label: 'Carbs', current: totals.carbs, goal: goals.carbs },
    { key: 'fat', label: 'Fat', current: totals.fat, goal: goals.fat },
  ];

  DOM.macroBars.replaceChildren();

  macros.forEach((macro) => {
    const bar = document.createElement('div');
    bar.classList.add('macro-bar');

    const header = document.createElement('div');
    header.classList.add('macro-bar__header');

    const name = document.createElement('span');
    name.classList.add('macro-bar__name');

    const dot = document.createElement('span');
    dot.classList.add('macro-bar__dot', `macro-bar__dot--${macro.key}`);
    name.appendChild(dot);
    const nameText = document.createTextNode(` ${macro.label}`);
    name.appendChild(nameText);

    const values = document.createElement('span');
    values.classList.add('macro-bar__values');
    values.textContent = `${Math.round(macro.current * 10) / 10}g / ${macro.goal}g`;

    header.appendChild(name);
    header.appendChild(values);

    const track = document.createElement('div');
    track.classList.add('macro-bar__track');

    const fill = document.createElement('div');
    fill.classList.add('macro-bar__fill', `macro-bar__fill--${macro.key}`);
    const pct = Math.min((macro.current / macro.goal) * 100, 100);
    fill.style.width = '0%';
    track.appendChild(fill);

    bar.appendChild(header);
    bar.appendChild(track);
    DOM.macroBars.appendChild(bar);

    // Animate
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        fill.style.width = pct + '%';
      });
    });
  });
}

// ===== Render: Meal List =====

function renderMealList() {
  const meals = getTodayMeals();
  const filtered = currentFilter === 'all' ? meals : meals.filter((m) => m.type === currentFilter);

  DOM.mealList.replaceChildren();

  if (filtered.length === 0) {
    const empty = document.createElement('div');
    empty.classList.add('empty-state');

    const icon = document.createElement('div');
    icon.classList.add('empty-state__icon');
    icon.textContent = '🍽️';

    const text = document.createElement('p');
    text.classList.add('empty-state__text');
    text.textContent = 'No meals logged yet';

    const sub = document.createElement('p');
    sub.classList.add('empty-state__sub');
    sub.textContent = 'Add your first meal above or use a quick-add preset.';

    empty.appendChild(icon);
    empty.appendChild(text);
    empty.appendChild(sub);
    DOM.mealList.appendChild(empty);
    return;
  }

  // Render in reverse (most recent first)
  const reversed = [...filtered].reverse();
  reversed.forEach((meal) => {
    const item = document.createElement('div');
    item.classList.add('meal-item');
    item.setAttribute('data-id', meal.id);

    const iconDiv = document.createElement('div');
    iconDiv.classList.add('meal-item__icon', `meal-item__icon--${meal.type}`);
    iconDiv.textContent = MEAL_TYPES[meal.type] ? MEAL_TYPES[meal.type].emoji : '🍽️';

    const info = document.createElement('div');
    info.classList.add('meal-item__info');

    const nameSpan = document.createElement('div');
    nameSpan.classList.add('meal-item__name');
    nameSpan.textContent = meal.name;

    const meta = document.createElement('div');
    meta.classList.add('meal-item__meta');

    const typeSpan = document.createElement('span');
    typeSpan.textContent = MEAL_TYPES[meal.type] ? MEAL_TYPES[meal.type].label : 'Meal';

    const macroSpan = document.createElement('span');
    macroSpan.textContent = `P: ${meal.protein || 0}g · C: ${meal.carbs || 0}g · F: ${meal.fat || 0}g`;

    meta.appendChild(typeSpan);
    meta.appendChild(macroSpan);
    info.appendChild(nameSpan);
    info.appendChild(meta);

    const calorieDiv = document.createElement('div');
    calorieDiv.classList.add('meal-item__calories');
    calorieDiv.textContent = (meal.calories || 0).toLocaleString();
    const unitSpan = document.createElement('span');
    unitSpan.classList.add('meal-item__calories-unit');
    unitSpan.textContent = ' kcal';
    calorieDiv.appendChild(unitSpan);

    const actionsDiv = document.createElement('div');
    actionsDiv.classList.add('meal-item__actions');

    const deleteBtn = document.createElement('button');
    deleteBtn.classList.add('btn', 'btn--danger');
    deleteBtn.type = 'button';
    deleteBtn.textContent = '✕';
    deleteBtn.setAttribute('aria-label', `Delete ${meal.name}`);
    deleteBtn.addEventListener('click', () => deleteMeal(meal.id));

    actionsDiv.appendChild(deleteBtn);

    item.appendChild(iconDiv);
    item.appendChild(info);
    item.appendChild(calorieDiv);
    item.appendChild(actionsDiv);
    DOM.mealList.appendChild(item);
  });
}

// ===== Render: Filter Chips =====

function renderFilters() {
  const filters = [
    { key: 'all', label: 'All' },
    { key: 'breakfast', label: '🌅 Breakfast' },
    { key: 'lunch', label: '☀️ Lunch' },
    { key: 'dinner', label: '🌙 Dinner' },
    { key: 'snack', label: '🍎 Snack' },
  ];

  DOM.mealFilters.replaceChildren();

  filters.forEach((f) => {
    const chip = document.createElement('button');
    chip.classList.add('filter-chip');
    if (f.key === currentFilter) {
      chip.classList.add('filter-chip--active');
    }
    chip.type = 'button';
    chip.textContent = f.label;
    chip.addEventListener('click', () => {
      currentFilter = f.key;
      renderFilters();
      renderMealList();
    });
    DOM.mealFilters.appendChild(chip);
  });
}

// ===== Render: Presets =====

function renderPresets() {
  DOM.presetsGrid.replaceChildren();

  PRESETS.forEach((preset) => {
    const btn = document.createElement('button');
    btn.classList.add('preset-btn');
    btn.type = 'button';

    const emojiSpan = document.createElement('span');
    emojiSpan.classList.add('preset-btn__emoji');
    emojiSpan.textContent = preset.emoji;

    const infoDiv = document.createElement('div');
    infoDiv.classList.add('preset-btn__info');

    const nameSpan = document.createElement('span');
    nameSpan.classList.add('preset-btn__name');
    nameSpan.textContent = preset.name;

    const calSpan = document.createElement('span');
    calSpan.classList.add('preset-btn__cal');
    calSpan.textContent = `${preset.calories} kcal`;

    infoDiv.appendChild(nameSpan);
    infoDiv.appendChild(calSpan);

    btn.appendChild(emojiSpan);
    btn.appendChild(infoDiv);

    btn.addEventListener('click', () => {
      addMeal({
        name: preset.name,
        calories: preset.calories,
        protein: preset.protein,
        carbs: preset.carbs,
        fat: preset.fat,
        type: preset.type,
      });
    });

    DOM.presetsGrid.appendChild(btn);
  });
}

// ===== Actions =====

function addMeal(mealData) {
  const name = sanitizeString(mealData.name, 100);
  if (!name) {
    showToast('Please enter a valid meal name.', 'error');
    return;
  }

  const calories = sanitizeNumber(mealData.calories, 0, 9999);
  if (calories === null) {
    showToast('Please enter valid calories (0–9999).', 'error');
    return;
  }

  const protein = sanitizeNumber(mealData.protein, 0, 999) || 0;
  const carbs = sanitizeNumber(mealData.carbs, 0, 999) || 0;
  const fat = sanitizeNumber(mealData.fat, 0, 999) || 0;

  const validTypes = ['breakfast', 'lunch', 'dinner', 'snack'];
  const type = validTypes.includes(mealData.type) ? mealData.type : 'snack';

  const meal = {
    id: generateId(),
    name,
    calories,
    protein,
    carbs,
    fat,
    type,
    timestamp: Date.now(),
  };

  const meals = getTodayMeals();
  meals.push(meal);
  saveTodayMeals(meals);

  refreshUI();
  showToast(`${name} added — ${calories} kcal`, 'success');
}

function deleteMeal(id) {
  let meals = getTodayMeals();
  meals = meals.filter((m) => m.id !== id);
  saveTodayMeals(meals);
  refreshUI();
  showToast('Meal removed', 'info');
}

// ===== UI Refresh =====

function refreshUI() {
  const totals = renderStatsGrid();
  renderCalorieRing(totals);
  renderMacroBars(totals);
  renderMealList();
}

// ===== Event Listeners =====

// Add meal form
DOM.addMealForm.addEventListener('submit', (e) => {
  e.preventDefault();

  addMeal({
    name: DOM.mealName.value,
    calories: DOM.mealCalories.value,
    protein: DOM.mealProtein.value,
    carbs: DOM.mealCarbs.value,
    fat: DOM.mealFat.value,
    type: DOM.mealType.value,
  });

  DOM.addMealForm.reset();
  DOM.mealName.focus();
});

// Goals modal
DOM.btnSetGoals.addEventListener('click', () => {
  const goals = loadGoals();
  DOM.goalCalories.value = goals.calories;
  DOM.goalProtein.value = goals.protein;
  DOM.goalCarbs.value = goals.carbs;
  DOM.goalFat.value = goals.fat;
  DOM.goalsModal.classList.add('modal-overlay--visible');
});

DOM.btnCancelGoals.addEventListener('click', () => {
  DOM.goalsModal.classList.remove('modal-overlay--visible');
});

DOM.goalsModal.addEventListener('click', (e) => {
  if (e.target === DOM.goalsModal) {
    DOM.goalsModal.classList.remove('modal-overlay--visible');
  }
});

DOM.goalsForm.addEventListener('submit', (e) => {
  e.preventDefault();

  const calories = sanitizeNumber(DOM.goalCalories.value, 500, 10000);
  const protein = sanitizeNumber(DOM.goalProtein.value, 10, 500);
  const carbs = sanitizeNumber(DOM.goalCarbs.value, 10, 800);
  const fat = sanitizeNumber(DOM.goalFat.value, 10, 300);

  if (calories === null || protein === null || carbs === null || fat === null) {
    showToast('Please enter valid goal values.', 'error');
    return;
  }

  saveGoals({ calories, protein, carbs, fat });
  DOM.goalsModal.classList.remove('modal-overlay--visible');
  refreshUI();
  showToast('Goals updated!', 'success');
});

// Keyboard: close modal with Escape
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && DOM.goalsModal.classList.contains('modal-overlay--visible')) {
    DOM.goalsModal.classList.remove('modal-overlay--visible');
  }
});

// ===== Initialize =====

function init() {
  renderDate();
  renderFilters();
  renderPresets();
  refreshUI();
}

init();
