export const ACTIVITY_MULTIPLIERS = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

export function calculateMetrics(profile = {}) {
  const weight = Number(profile.current_weight_kg) || 0;
  const startWeight = Number(profile.start_weight_kg) || weight;
  const targetWeight = Number(profile.target_weight_kg) || weight;
  const heightCm = Number(profile.height_cm) || 0;
  const age = Number(profile.age) || 0;
  const gender = (profile.gender || 'male').toLowerCase();
  const activityLevel = profile.activity_level || 'moderate';
  const goal = profile.goal || 'general_fitness';

  if (weight <= 0 || heightCm <= 0) {
    return {
      bmi: 0,
      bmi_category: 'Incomplete',
      bmr: 0,
      tdee: 0,
      target_calories: 0,
      macros: { protein_g: 0, carbs_g: 0, fat_g: 0 },
      ideal_weight_min: 0,
      ideal_weight_max: 0,
      water_liters: 0,
      goal_progress_pct: 0,
      weight_diff_to_target: 0,
    };
  }

  const heightM = heightCm / 100;
  const bmi = round1(weight / (heightM * heightM));
  let bmiCategory = 'Normal';
  if (bmi < 18.5) bmiCategory = 'Underweight';
  else if (bmi < 25) bmiCategory = 'Normal';
  else if (bmi < 30) bmiCategory = 'Overweight';
  else bmiCategory = 'Obese';

  const baseBmr = 10 * weight + 6.25 * heightCm - 5 * (age || 25);
  const bmr = Math.round(gender === 'female' ? baseBmr - 161 : gender === 'other' ? baseBmr - 78 : baseBmr + 5);
  const multiplier = ACTIVITY_MULTIPLIERS[activityLevel] || 1.55;
  const tdee = Math.round(bmr * multiplier);

  let calorieDelta = 0;
  if (goal === 'fat_loss') calorieDelta = -450;
  else if (goal === 'muscle_gain') calorieDelta = 300;
  else if (goal === 'strength') calorieDelta = 200;
  const targetCalories = Math.max(1200, Math.round(tdee + calorieDelta));

  const proteinFactor = goal === 'fat_loss' ? 2.0 : goal === 'muscle_gain' ? 2.0 : goal === 'strength' ? 1.9 : 1.6;
  const proteinG = Math.round(weight * proteinFactor);
  const fatG = Math.round((targetCalories * 0.25) / 9);
  const carbsG = Math.max(50, Math.round((targetCalories - proteinG * 4 - fatG * 9) / 4));

  const idealMin = round1(18.5 * heightM * heightM);
  const idealMax = round1(24.9 * heightM * heightM);
  const waterLiters = round1(weight * 0.035 + (activityLevel === 'active' || activityLevel === 'very_active' ? 0.7 : 0.4));

  let goalProgressPct = 0;
  const totalDelta = targetWeight - startWeight;
  if (Math.abs(totalDelta) < 0.1) {
    goalProgressPct = 100;
  } else {
    const done = weight - startWeight;
    goalProgressPct = Math.max(0, Math.min(100, Math.round((done / totalDelta) * 100)));
  }

  return {
    bmi,
    bmi_category: bmiCategory,
    bmr,
    tdee,
    target_calories: targetCalories,
    macros: {
      protein_g: proteinG,
      carbs_g: carbsG,
      fat_g: fatG,
    },
    ideal_weight_min: idealMin,
    ideal_weight_max: idealMax,
    water_liters: waterLiters,
    goal_progress_pct: goalProgressPct,
    weight_diff_to_target: round1(targetWeight - weight),
  };
}

export function calcOneRM(weightKg, reps) {
  const w = Number(weightKg) || 0;
  const r = Number(reps) || 0;
  if (w <= 0 || r <= 0) return 0;
  if (r === 1) return round1(w);
  return round1(w * (1 + r / 30));
}

export function round1(num) {
  return Math.round(num * 10) / 10;
}

export function round2(num) {
  return Math.round(num * 100) / 100;
}

export function todayISO() {
  const d = new Date();
  return formatDateISO(d);
}

export function formatDateISO(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function shiftDateISO(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return formatDateISO(dt);
}
