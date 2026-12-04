/**
 * Motor Termodinâmico de Vapor Saturado — Padrão IAPWS-IF97
 *
 * Cobre toda a linha de saturação da água:
 * - Temperatura: 0,01 °C (273,16 K) até 373,946 °C (647,096 K)
 * - Pressão: 0,00611657 bar (611,657 Pa) até 220,64 bar (22,064 MPa)
 *
 * Regiões:
 * - Região 4 (IF97): P_sat(T) e T_sat(P) algébricos exatos
 * - Região 1 (IF97): Líquido saturado (f) até 350 °C
 * - Região 2 (IF97): Vapor saturado (g) até 350 °C
 * - Transição crítica (350 °C – 373,946 °C): Equações auxiliares de Wagner & Pruss (IAPWS-95)
 *   combinadas com relação de Clapeyron exata da Região 4.
 */

const SteamIF97 = (() => {
  // Constantes fundamentais da água (IAPWS-IF97)
  const R = 0.461526; // kJ/(kg·K)
  const T_TRIPLE = 273.16; // K (0.01 °C)
  const P_TRIPLE_MPA = 0.000611657; // MPa
  const T_CRIT = 647.096; // K (373.946 °C)
  const P_CRIT_MPA = 22.064; // MPa
  const RHO_CRIT = 322.0; // kg/m³
  const H_CRIT = 2087.546845; // kJ/kg
  const S_CRIT = 4.412021482; // kJ/(kg·K)
  const T_R12_MAX = 623.15; // K (350 °C)

  // Coeficientes da Região 4 (Linha de Saturação)
  const N4 = [
    0, // 1-indexed
    0.11670521452767e4,
    -0.72421316703206e6,
    -0.17073846940092e2,
    0.12020824702470e5,
    -0.32325550322333e7,
    0.14915108613530e2,
    -0.48232657361591e4,
    0.40511340542057e6,
    -0.23855557567849,
    0.65017534844798e3,
  ];

  // Coeficientes da Região 1 (Líquido)
  const R1_I = [
    0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 4, 4, 4,
    5, 8, 8, 21, 23, 29, 30, 31, 32,
  ];
  const R1_J = [
    -2, -1, 0, 1, 2, 3, 4, 5, -9, -7, -1, 0, 1, 3, -3, 0, 1, 3, 17, -4, 0, 6,
    -5, -2, 10, -8, -11, -6, -29, -31, -38, -39, -40, -41,
  ];
  const R1_N = [
    0.14632971213167, -0.84548187169114, -0.37563603672040e1,
    0.33855169168385e1, -0.95791963387872, 0.15772038513228,
    -0.16616417199501e-1, 0.81214629983568e-3, 0.28319080123804e-3,
    -0.60706301565874e-3, -0.18990068218419e-1, -0.32529748770505e-1,
    -0.21841717175414e-1, -0.52838357969930e-4, -0.47184321073267e-3,
    -0.30001780793026e-3, 0.47661393906987e-4, -0.44141845330846e-5,
    -0.72694996297594e-15, -0.31679644845054e-4, -0.28270797985312e-5,
    -0.85205128120103e-9, -0.22425281908000e-5, -0.65171222895601e-6,
    -0.14341729937924e-12, -0.40516996860117e-6, -0.12734301741641e-8,
    -0.17424871230634e-9, -0.68762131295531e-18, 0.14478307828521e-19,
    0.26335781662795e-22, -0.11947622640071e-22, 0.18228094581404e-23,
    -0.93537087292458e-25,
  ];

  // Coeficientes da Região 2 — Parte Ideal (gamma^0)
  const R2_J0 = [0, 1, -5, -4, -3, -2, -1, 2, 3];
  const R2_N0 = [
    -0.96927686500217e1, 0.10086655968018e2, -0.56087911283020e-2,
    0.71452738081455e-1, -0.40710498223928, 0.14240819171444e1,
    -0.43839511319450e1, -0.28408632460772, 0.21268463753307e-1,
  ];

  // Coeficientes da Região 2 — Parte Residual (gamma^r)
  const R2_IR = [
    1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 4, 4, 4, 5, 6, 6, 6, 7, 7, 7,
    8, 8, 9, 10, 10, 10, 16, 16, 18, 20, 20, 20, 21, 22, 23, 24, 24, 24,
  ];
  const R2_JR = [
    0, 1, 2, 3, 6, 1, 2, 4, 7, 36, 0, 1, 3, 6, 35, 1, 2, 3, 7, 3, 16, 35, 0,
    11, 25, 8, 36, 13, 4, 10, 14, 29, 50, 57, 20, 35, 48, 21, 53, 39, 26, 40, 58,
  ];
  const R2_NR = [
    -0.17731742473213e-2, -0.17834862292358e-1, -0.45996013696365e-1,
    -0.57581259083432e-1, -0.50325278727930e-1, -0.33032641670203e-4,
    -0.18948987516315e-3, -0.39392777243355e-2, -0.43797295650573e-1,
    -0.26674547914087e-4, 0.20481737692309e-7, 0.43870667284435e-6,
    -0.32277677238570e-4, -0.15033924542148e-2, -0.40668253562649e-1,
    -0.78847309559367e-9, 0.12790717852285e-7, 0.48225372718507e-6,
    0.22922076337661e-5, -0.16714766451061e-10, -0.21171472321355e-2,
    -0.23895741934104e2, -0.59059564324270e-17, -0.12621808899101e-5,
    -0.38946842435739e-1, 0.11256211360459e-10, -0.82311340897998e1,
    0.19809712802088e-7, 0.10406965210174e-18, -0.10234747095929e-12,
    -0.10018179379511e-8, -0.80882908646985e-10, 0.10693031879409,
    -0.33662250574171, 0.89185845355421e-24, 0.30629316876232e-12,
    -0.42002467698208e-5, -0.59056029685639e-25, 0.37826947613457e-5,
    -0.12768608934681e-14, 0.73087610595061e-28, 0.55414715350778e-16,
    -0.94369707241210e-6,
  ];

  // Wagner & Pruss (2002) — Densidades de saturação (Eq. 2.6 e 2.7)
  const WP_B = [
    1.99274064,
    1.09965342,
    -0.510839303,
    -1.75493479,
    -45.5170352,
    -6.74694450e5,
  ];
  const WP_C = [
    -2.03150240,
    -2.68302940,
    -5.38626492,
    -17.2991605,
    -44.7586581,
    -63.9201063,
  ];

  /**
   * Pressão de saturação P_sat(T) pela Região 4 da IAPWS-IF97.
   * @param {number} T Temperatura em Kelvin [273.15 .. 647.096]
   * @returns {number} Pressão em MPa
   */
  function pSatFromT(T) {
    const theta = T + N4[9] / (T - N4[10]);
    const A = theta * theta + N4[1] * theta + N4[2];
    const B = N4[3] * theta * theta + N4[4] * theta + N4[5];
    const C = N4[6] * theta * theta + N4[7] * theta + N4[8];
    const disc = Math.sqrt(B * B - 4 * A * C);
    return Math.pow((2 * C) / (-B + disc), 4);
  }

  /**
   * Derivada dP_sat/dT em MPa/K por diferença central fina na Região 4.
   */
  function dpSatdT(T) {
    const h = 1e-4;
    const T1 = Math.max(T_TRIPLE, T - h);
    const T2 = Math.min(T_CRIT, T + h);
    return (pSatFromT(T2) - pSatFromT(T1)) / (T2 - T1);
  }

  /**
   * Temperatura de saturação T_sat(P) pela Região 4 da IAPWS-IF97.
   * @param {number} P Pressão em MPa [0.000611213 .. 22.064]
   * @returns {number} Temperatura em Kelvin
   */
  function tSatFromP(P) {
    const beta = Math.pow(P, 0.25);
    const E = beta * beta + N4[3] * beta + N4[6];
    const F = N4[1] * beta * beta + N4[4] * beta + N4[7];
    const G = N4[2] * beta * beta + N4[5] * beta + N4[8];
    const D = (2 * G) / (-F - Math.sqrt(F * F - 4 * E * G));
    const n10D = N4[10] + D;
    return 0.5 * (n10D - Math.sqrt(n10D * n10D - 4 * (N4[9] + N4[10] * D)));
  }

  /**
   * Propriedades da Região 1 (Líquido) em (T [K], P [MPa]).
   */
  function region1(T, P) {
    const pStar = 16.53; // MPa
    const TStar = 1386.0; // K
    const pi = P / pStar;
    const tau = TStar / T;
    const piTerm = 7.1 - pi;
    const tauTerm = tau - 1.222;

    let gamma = 0;
    let gammaPi = 0;
    let gammaTau = 0;

    for (let k = 0; k < 34; k++) {
      const I = R1_I[k];
      const J = R1_J[k];
      const n = R1_N[k];
      const pPow = Math.pow(piTerm, I);
      const tPow = Math.pow(tauTerm, J);
      gamma += n * pPow * tPow;
      if (I !== 0) {
        gammaPi -= n * I * Math.pow(piTerm, I - 1) * tPow;
      }
      if (J !== 0) {
        gammaTau += n * pPow * J * Math.pow(tauTerm, J - 1);
      }
    }

    // R in kJ/(kg·K), P in MPa = 1e3 kPa
    const v = ((R * T) / (P * 1000)) * pi * gammaPi; // m³/kg
    const h = R * T * tau * gammaTau; // kJ/kg
    const s = R * (tau * gammaTau - gamma); // kJ/(kg·K)
    const u = h - P * 1000 * v; // kJ/kg
    return { v, h, s, u };
  }

  /**
   * Propriedades da Região 2 (Vapor) em (T [K], P [MPa]).
   */
  function region2(T, P) {
    const pStar = 1.0; // MPa
    const TStar = 540.0; // K
    const pi = P / pStar;
    const tau = TStar / T;
    const tauTerm = tau - 0.5;

    // Parte ideal
    let gamma0 = Math.log(pi);
    const gamma0Pi = 1.0 / pi;
    let gamma0Tau = 0;

    for (let k = 0; k < 9; k++) {
      const J = R2_J0[k];
      const n = R2_N0[k];
      const tPow = Math.pow(tau, J);
      gamma0 += n * tPow;
      if (J !== 0) {
        gamma0Tau += n * J * Math.pow(tau, J - 1);
      }
    }

    // Parte residual
    let gammaR = 0;
    let gammaRPi = 0;
    let gammaRTau = 0;

    for (let k = 0; k < 43; k++) {
      const I = R2_IR[k];
      const J = R2_JR[k];
      const n = R2_NR[k];
      const pPow = Math.pow(pi, I);
      const tPow = Math.pow(tauTerm, J);
      gammaR += n * pPow * tPow;
      gammaRPi += n * I * Math.pow(pi, I - 1) * tPow;
      if (J !== 0) {
        gammaRTau += n * pPow * J * Math.pow(tauTerm, J - 1);
      }
    }

    const v = ((R * T) / (P * 1000)) * pi * (gamma0Pi + gammaRPi); // m³/kg
    const h = R * T * tau * (gamma0Tau + gammaRTau); // kJ/kg
    const s = R * (tau * (gamma0Tau + gammaRTau) - (gamma0 + gammaR)); // kJ/(kg·K)
    const u = h - P * 1000 * v; // kJ/kg
    return { v, h, s, u };
  }

  /**
   * Densidades de saturação (Wagner & Pruss 2002) para a faixa crítica (350 °C – 373,946 °C).
   */
  function wagnerPrussDensities(T) {
    const tau = Math.max(0, 1 - T / T_CRIT);
    const t13 = Math.pow(tau, 1 / 3);
    const t23 = t13 * t13;
    const t53 = Math.pow(tau, 5 / 3);
    const t163 = Math.pow(tau, 16 / 3);
    const t433 = Math.pow(tau, 43 / 3);
    const t1103 = Math.pow(tau, 110 / 3);

    const rhoF =
      RHO_CRIT *
      (1 +
        WP_B[0] * t13 +
        WP_B[1] * t23 +
        WP_B[2] * t53 +
        WP_B[3] * t163 +
        WP_B[4] * t433 +
        WP_B[5] * t1103);

    const t16 = Math.pow(tau, 1 / 6);
    const t26 = t13;
    const t46 = t23;
    const t86 = Math.pow(tau, 8 / 6);
    const t186 = tau * tau * tau;
    const t376 = Math.pow(tau, 37 / 6);
    const t716 = Math.pow(tau, 71 / 6);
    void t16;

    const lnRhoG =
      WP_C[0] * t26 +
      WP_C[1] * t46 +
      WP_C[2] * t86 +
      WP_C[3] * t186 +
      WP_C[4] * t376 +
      WP_C[5] * t716;
    const rhoG = RHO_CRIT * Math.exp(lnRhoG);

    return { vf: 1 / rhoF, vg: 1 / rhoG };
  }

  /**
   * Região crítica (350 °C < T <= 373,946 °C):
   * Usa densidades exatas de Wagner & Pruss + Clapeyron (h_fg = T * dP/dT * (vg - vf))
   * e interpolação suave com inclinação no ponto de junção (350 °C) e ponto crítico.
   */
  function criticalRegionProps(T, P) {
    if (T >= T_CRIT - 1e-6) {
      const vc = 1 / RHO_CRIT;
      const uc = H_CRIT - P_CRIT_MPA * 1000 * vc;
      return {
        liq: { v: vc, h: H_CRIT, s: S_CRIT, u: uc },
        vap: { v: vc, h: H_CRIT, s: S_CRIT, u: uc },
      };
    }

    const { vf, vg } = wagnerPrussDensities(T);
    const dPdT_kPa = dpSatdT(T) * 1000; // kPa/K
    const hfg = T * dPdT_kPa * (vg - vf); // kJ/kg
    const sfg = hfg / T;

    // Ponto de ancoragem em T0 = 623.15 K (350 °C)
    const T0 = T_R12_MAX;
    const P0 = pSatFromT(T0);
    const liq0 = region1(T0, P0);
    const vap0 = region2(T0, P0);
    const hm0 = 0.5 * (liq0.h + vap0.h);

    // Entalpia média hm(T) varia suavemente de hm0 (em 350 °C) até H_CRIT (em Tc)
    // Usando expoente ~0.85 ajustado para o diâmetro retilíneo da água próximo ao ponto crítico
    const frac = (T - T0) / (T_CRIT - T0);
    const hm = hm0 + (H_CRIT - hm0) * Math.pow(frac, 0.88);
    const hf = hm - 0.5 * hfg;
    const hg = hm + 0.5 * hfg;

    // Entropia média sm(T) varia suavemente de sm0 até S_CRIT
    const sm0 = 0.5 * (liq0.s + vap0.s);
    const sm = sm0 + (S_CRIT - sm0) * Math.pow(frac, 0.88);
    const sf = sm - 0.5 * sfg;
    const sg = sm + 0.5 * sfg;

    const uf = hf - P * 1000 * vf;
    const ug = hg - P * 1000 * vg;

    return {
      liq: { v: vf, h: hf, s: sf, u: uf },
      vap: { v: vg, h: hg, s: sg, u: ug },
    };
  }

  /**
   * Calcula todas as propriedades de saturação a partir da Temperatura em Kelvin.
   */
  function fromKelvin(TK, quality = 1.0) {
    if (TK < 273.15 || TK > T_CRIT) {
      throw new RangeError(
        `Temperatura fora da faixa de saturação (0,00 °C a 373,946 °C).`
      );
    }

    const T_eval = Math.max(TK, T_TRIPLE);
    const P_MPa = pSatFromT(T_eval);

    let liq, vap;
    if (T_eval <= T_R12_MAX) {
      liq = region1(T_eval, P_MPa);
      vap = region2(T_eval, P_MPa);
    } else {
      const crit = criticalRegionProps(T_eval, P_MPa);
      liq = crit.liq;
      vap = crit.vap;
    }

    const x = Math.min(1, Math.max(0, quality));
    const hfg = vap.h - liq.h;
    const sfg = vap.s - liq.s;
    const ufg = vap.u - liq.u;
    const vfg = vap.v - liq.v;

    const mix = {
      v: liq.v + x * vfg,
      h: liq.h + x * hfg,
      s: liq.s + x * sfg,
      u: liq.u + x * ufg,
    };

    return {
      T_K: TK,
      T_C: TK - 273.15,
      T_F: (TK - 273.15) * 1.8 + 32,
      P_MPa: P_MPa,
      P_bar: P_MPa * 10,
      P_kPa: P_MPa * 1000,
      P_psi: P_MPa * 145.0377377,
      P_kgf: P_MPa * 10.19716213,
      P_atm: P_MPa / 0.101325,
      x,
      liq: { ...liq, rho: 1 / liq.v },
      vap: { ...vap, rho: 1 / vap.v },
      evap: { h: hfg, s: sfg, u: ufg, v: vfg },
      mix: { ...mix, rho: 1 / mix.v },
    };
  }

  /**
   * Calcula todas as propriedades de saturação a partir da Pressão em MPa (absoluta).
   */
  function fromMPa(P_MPa, quality = 1.0) {
    if (P_MPa < 0.000611213 || P_MPa > P_CRIT_MPA) {
      throw new RangeError(
        `Pressão fora da faixa de saturação (0,00611 bar abs a 220,64 bar abs).`
      );
    }
    const TK = tSatFromP(P_MPa);
    const res = fromKelvin(TK, quality);
    res.P_MPa = P_MPa;
    res.P_bar = P_MPa * 10;
    res.P_kPa = P_MPa * 1000;
    res.P_psi = P_MPa * 145.0377377;
    res.P_kgf = P_MPa * 10.19716213;
    res.P_atm = P_MPa / 0.101325;
    return res;
  }

  return {
    T_TRIPLE,
    T_CRIT,
    P_TRIPLE_MPA,
    P_CRIT_MPA,
    fromKelvin,
    fromMPa,
    pSatFromT,
    tSatFromP,
  };
})();
