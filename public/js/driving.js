// Physique de conduite arcade-réaliste (modèle « bicyclette ») :
// accélération selon le véhicule, freinage, marche arrière, boîte automatique,
// adhérence latérale (dérapage au frein à main), roulis/tangage de caisse,
// inclinaison des motos. Indépendant du rendu : testable seul.

const GEARS = [0, 0.16, 0.32, 0.5, 0.7, 0.88]; // seuils de vitesse relative par rapport (1 à 6)

export class Driving {
  /** @param {object} vehicle entrée du catalogue (shared/vehicles.js) @param {number} wheelbase */
  constructor(vehicle, wheelbase) {
    this.v = vehicle;
    this.wheelbase = wheelbase;
    this.reset(0);
  }

  reset(heading) {
    this.heading = heading;
    this.vf = 0; // vitesse longitudinale (m/s)
    this.vl = 0; // vitesse latérale (m/s)
    this.steer = 0; // angle de braquage (rad)
    this.yawRate = 0;
    this.longAcc = 0;
    this.gear = 1;
    this.rpm = 900;
    this.roll = 0;
    this.pitch = 0;
    this.lean = 0;
  }

  /**
   * @param {number} dt
   * @param {{throttle:number, steer:number, handbrake:boolean}} input throttle ∈ [-1,1], steer ∈ [-1,1] (+1 = droite)
   * @returns {{dx:number, dz:number}} déplacement à appliquer
   */
  update(dt, input) {
    const max = this.v.speed;
    const moto = this.v.body === 'moto';
    const heavy = ['bus', 'truck'].includes(this.v.body);
    const prevVf = this.vf;

    // --- Longitudinal
    const t = input.throttle;
    if (t > 0) {
      if (this.vf < -0.3) this.vf += 12 * t * dt; // freine la marche arrière
      else this.vf += this.v.accel * t * Math.max(0.03, 1 - (this.vf / max) ** 3) * dt;
    } else if (t < 0) {
      if (this.vf > 0.3) this.vf += 11 * t * dt; // freinage
      else this.vf += this.v.accel * 0.5 * t * dt; // marche arrière
    }
    // Résistance au roulement + aérodynamique
    const drag = 0.15 + 0.0006 * this.vf * this.vf + (t === 0 ? 1.0 : 0);
    this.vf -= Math.sign(this.vf) * Math.min(Math.abs(this.vf), drag * dt);
    if (input.handbrake) this.vf -= Math.sign(this.vf) * Math.min(Math.abs(this.vf), 7 * dt);
    this.vf = Math.max(-max * 0.25, Math.min(max, this.vf));
    this.longAcc = (this.vf - prevVf) / Math.max(dt, 1e-4);

    // --- Direction (moins de braquage à haute vitesse)
    const speedRatio = Math.min(1, Math.abs(this.vf) / max);
    const maxSteer = (heavy ? 0.5 : 0.6) * (1 - 0.65 * speedRatio);
    const target = -input.steer * maxSteer; // braquage à droite = cap décroissant
    this.steer += (target - this.steer) * Math.min(1, dt * 7);
    this.yawRate = (this.vf * Math.tan(this.steer)) / this.wheelbase;
    // Limite d'adhérence : accélération latérale max (≈ 0,9 g voiture, moins pour un bus)
    const latMax = heavy ? 4.5 : moto ? 9 : 8;
    const yawMax = latMax / Math.max(Math.abs(this.vf), 1);
    this.yawRate = Math.max(-yawMax, Math.min(yawMax, this.yawRate));
    if (input.handbrake && Math.abs(this.vf) > 6 && !moto) this.yawRate *= 1.6; // amorce de dérive
    this.heading += this.yawRate * dt;

    // --- Latéral : la force centrifuge crée du glissement, l'adhérence le résorbe
    const grip = moto ? 30 : input.handbrake ? 1.6 : heavy ? 9 : 11;
    this.vl += this.yawRate * this.vf * 0.06 * dt * (input.handbrake ? 6 : 1);
    this.vl *= Math.exp(-grip * dt);

    // --- Boîte automatique & régime moteur
    const r = Math.abs(this.vf) / max;
    let gear = 1;
    for (let i = 1; i < GEARS.length; i++) if (r >= GEARS[i]) gear = i + 1;
    this.gear = this.vf < -0.3 ? -1 : Math.min(gear, 6);
    const lo = GEARS[Math.max(0, this.gear - 1)] ?? 0;
    const hi = GEARS[this.gear] ?? 1.05;
    const inGear = this.gear > 0 ? (r - lo) / Math.max(0.05, hi - lo) : r * 4;
    const targetRpm = 900 + Math.min(1, Math.max(0, inGear)) * 5600 + (t > 0 ? 400 : 0);
    this.rpm += (targetRpm - this.rpm) * Math.min(1, dt * 6);

    // --- Mouvements de caisse
    this.roll += (Math.max(-0.07, Math.min(0.07, this.yawRate * this.vf * 0.004)) - this.roll) * Math.min(1, dt * 5);
    this.pitch += (Math.max(-0.05, Math.min(0.05, -this.longAcc * 0.006)) - this.pitch) * Math.min(1, dt * 5);
    this.lean += (Math.max(-0.6, Math.min(0.6, -this.yawRate * this.vf * 0.05)) - this.lean) * Math.min(1, dt * 6);

    const s = Math.sin(this.heading);
    const c = Math.cos(this.heading);
    // avant = (sin h, cos h), droite = (-cos h, sin h)
    return { dx: (s * this.vf - c * this.vl) * dt, dz: (c * this.vf + s * this.vl) * dt };
  }

  /** Après un choc contre un obstacle. */
  impact(strength) {
    if (strength > 0.05) {
      this.vf *= strength > 0.4 ? -0.25 : 0.5;
      this.vl *= 0.3;
    }
  }

  get kmh() {
    // Vitesse affichée à l'échelle du catalogue (la carte est réduite d'un facteur 1,6)
    return Math.round(Math.abs(this.vf) * 3.6 * 1.6);
  }
}

/**
 * Pilotage arcade d'un hélicoptère ou d'un avion léger.
 * Entrées : throttle ∈ [-1,1] (gaz / frein), steer ∈ [-1,1] (+1 = droite), lift ∈ [-1,1] (monter / descendre).
 * Hélicoptère : décolle à la verticale ; throttle incline vers l'avant/l'arrière.
 * Avion : roule au sol, décolle au-delà de la vitesse de rotation en tirant (lift > 0), décroche si trop lent.
 */
export class Flight {
  constructor(vehicle, maxAltitude = 320) {
    this.v = vehicle;
    this.heli = vehicle.body === 'heli';
    this.maxAlt = maxAltitude;
    // Poussée minimale : vitesse de décollage atteinte en ~5 s sur une rue de la ville
    this.accel = Math.max(vehicle.accel, this.vRotate / 5);
    this.reset(0);
  }

  reset(heading) {
    this.heading = heading;
    this.vf = 0;
    this.vy = 0;
    this.y = 0;
    this.steer = 0;
    this.pitch = 0;
    this.roll = 0;
    this.lean = 0;
    this.gear = 1;
    this.rpm = 900;
    this.power = 0; // régime moteur 0..1 (son, rotors)
  }

  get airborne() {
    return this.y > 0.05;
  }

  get vRotate() {
    return this.v.speed * 0.42; // vitesse de décollage d'un avion
  }

  update(dt, { throttle = 0, steer = 0, lift = 0 }) {
    const max = this.v.speed;
    this.steer += (-steer * 0.5 - this.steer) * Math.min(1, dt * 5);
    if (this.heli) {
      // Puissance : au ralenti au sol, élevée en vol
      const wantPower = lift > 0 || this.airborne ? 0.6 + Math.max(0, lift) * 0.4 : 0.15;
      this.power += (wantPower - this.power) * Math.min(1, dt * 1.5);
      const climb = this.power > 0.5 ? lift * 9 : -4;
      this.vy += (climb - this.vy) * Math.min(1, dt * 2.5);
      if (this.airborne) {
        this.vf += (throttle * max - this.vf) * Math.min(1, dt * 0.9);
        this.heading -= steer * 1.1 * dt;
      } else {
        this.vf *= Math.exp(-6 * dt);
      }
      this.pitch += (-(this.vf / max) * 0.22 - throttle * 0.06 - this.pitch) * Math.min(1, dt * 3);
      this.roll += (steer * 0.25 * (this.airborne ? 1 : 0) - this.roll) * Math.min(1, dt * 3);
    } else {
      const t = throttle;
      this.power += (Math.max(0.2, t) - this.power) * Math.min(1, dt * 1.2);
      if (t > 0) this.vf += this.accel * t * Math.max(0.05, 1 - (this.vf / max) ** 2) * dt;
      else if (t < 0 && !this.airborne) this.vf += 9 * t * dt; // freins de roues
      this.vf -= (0.08 + 0.0004 * this.vf * this.vf) * dt * Math.sign(this.vf);
      this.vf = Math.max(this.airborne ? 0 : -2, Math.min(max, this.vf));
      const fast = this.vf > this.vRotate;
      if (this.airborne) {
        // Montée / descente selon la profondeur, décrochage si trop lent
        const target = lift * this.vf * 0.35 - (this.vf < this.vRotate * 0.8 ? 7 : 0);
        this.vy += (target - this.vy) * Math.min(1, dt * 1.8);
        this.heading -= steer * 0.55 * dt; // virage incliné
        this.roll += (steer * 0.5 - this.roll) * Math.min(1, dt * 2.5);
      } else {
        this.vy = fast && lift > 0 ? 3 : 0; // rotation : on tire sur le manche
        this.heading -= steer * Math.min(1, Math.abs(this.vf) / 8) * 0.6 * dt; // roulage
        this.roll += (0 - this.roll) * Math.min(1, dt * 4);
      }
      this.pitch += (-(this.airborne ? this.vy * 0.03 : 0) - this.pitch) * Math.min(1, dt * 3);
    }
    this.y = Math.min(this.maxAlt, Math.max(0, this.y + this.vy * dt));
    if (this.y === 0 && this.vy < 0) this.vy = 0;
    if (this.y >= this.maxAlt && this.vy > 0) this.vy = 0;
    this.rpm = 900 + this.power * 5200;
    const s = Math.sin(this.heading);
    const c = Math.cos(this.heading);
    return { dx: s * this.vf * dt, dz: c * this.vf * dt };
  }

  /** Choc (au sol uniquement). */
  impact(strength) {
    if (strength > 0.05) this.vf *= strength > 0.4 ? -0.2 : 0.5;
  }

  get kmh() {
    return Math.round(Math.abs(this.vf) * 3.6 * 2.2);
  }
}
