(() => {
  const ATM_BAR = 1.01325;

  const PRESSURE_UNITS = [
    { id: 'bar_g', label: 'bar g (man.)', toMPa: (v) => (v + ATM_BAR) / 10 },
    { id: 'bar_abs', label: 'bar (abs)', toMPa: (v) => v / 10 },
    { id: 'kgf', label: 'kgf/cm² (abs)', toMPa: (v) => v / 10.19716213 },
    { id: 'psi', label: 'psi (abs)', toMPa: (v) => v / 145.0377377 },
    { id: 'kPa', label: 'kPa (abs)', toMPa: (v) => v / 1000 },
    { id: 'MPa', label: 'MPa (abs)', toMPa: (v) => v },
    { id: 'atm', label: 'atm', toMPa: (v) => v * 0.101325 },
  ];

  const TEMP_UNITS = [
    { id: 'C', label: '°C', toK: (v) => v + 273.15 },
    { id: 'F', label: '°F', toK: (v) => (v - 32) / 1.8 + 273.15 },
    { id: 'K', label: 'K', toK: (v) => v },
  ];

  const PRESETS = {
    pressure: [
      { label: '0 bar g', value: '0', unit: 'bar_g' },
      { label: '2 bar g', value: '2', unit: 'bar_g' },
      { label: '5 bar g', value: '5', unit: 'bar_g' },
      { label: '10 bar g', value: '10', unit: 'bar_g' },
      { label: '15 bar g', value: '15', unit: 'bar_g' },
      { label: '100 psi', value: '100', unit: 'psi' },
    ],
    temperature: [
      { label: '100 °C', value: '100', unit: 'C' },
      { label: '120 °C', value: '120', unit: 'C' },
      { label: '150 °C', value: '150', unit: 'C' },
      { label: '180 °C', value: '180', unit: 'C' },
      { label: '200 °C', value: '200', unit: 'C' },
      { label: '250 °C', value: '250', unit: 'C' },
    ],
  };

  const state = {
    mode: 'pressure',
    inputUnit: 'bar_g',
    energyUnit: 'kJ',
    volUnit: 'SI',
    tableMode: 'bar_g',
    lastResult: null,
    deferredInstallPrompt: null,
  };

  // DOM Elements
  const mainInput = document.getElementById('mainInput');
  const mainInputLabel = document.getElementById('mainInputLabel');
  const inputUnitSelect = document.getElementById('inputUnit');
  const presetsRow = document.getElementById('presetsRow');
  const qualitySlider = document.getElementById('qualitySlider');
  const qualityDisplay = document.getElementById('qualityDisplay');
  const qualityButtons = document.querySelectorAll('.quality-quick .chip-btn');
  const errorBanner = document.getElementById('errorBanner');
  const resultsContainer = document.getElementById('resultsContainer');
  const energyUnitSelect = document.getElementById('energyUnit');
  const volUnitSelect = document.getElementById('volUnit');
  const copyResultBtn = document.getElementById('copyResultBtn');
  const toastEl = document.getElementById('toast');

  // Formatação numérica pt-BR
  function fmt(num, decimals = 2) {
    if (!Number.isFinite(num)) return '—';
    return num.toLocaleString('pt-BR', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  }

  function fmtSmartVol(v) {
    if (!Number.isFinite(v)) return '—';
    if (v < 0.01) return fmt(v, 5);
    if (v < 0.1) return fmt(v, 4);
    if (v < 10) return fmt(v, 4);
    return fmt(v, 3);
  }

  function parseInputNumber(raw) {
    if (!raw || !raw.trim()) return NaN;
    const normalized = raw.trim().replace(/\s+/g, '').replace(',', '.');
    return Number(normalized);
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.remove('hidden');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toastEl.classList.add('hidden'), 2200);
  }

  // Conversões de saída
  function convertEnergy(kJkg) {
    if (state.energyUnit === 'kcal') return kJkg / 4.184;
    if (state.energyUnit === 'BTU') return kJkg * 0.429922614;
    return kJkg;
  }

  function convertEntropy(kJkgK) {
    if (state.energyUnit === 'kcal') return kJkgK / 4.184;
    if (state.energyUnit === 'BTU') return kJkgK * 0.238845897;
    return kJkgK;
  }

  function convertVolume(m3kg) {
    if (state.volUnit === 'IMP') return m3kg * 16.0184634; // ft³/lb
    return m3kg;
  }

  function convertDensity(kgm3) {
    if (state.volUnit === 'IMP') return kgm3 * 0.0624279606; // lb/ft³
    return kgm3;
  }

  function energyUnitLabel() {
    if (state.energyUnit === 'kcal') return 'kcal/kg';
    if (state.energyUnit === 'BTU') return 'BTU/lb';
    return 'kJ/kg';
  }

  function entropyUnitLabel() {
    if (state.energyUnit === 'kcal') return 'kcal/(kg·K)';
    if (state.energyUnit === 'BTU') return 'BTU/(lb·°R)';
    return 'kJ/(kg·K)';
  }

  // Atualiza selects de unidade e presets
  function syncInputModeUI() {
    const units = state.mode === 'pressure' ? PRESSURE_UNITS : TEMP_UNITS;
    mainInputLabel.textContent =
      state.mode === 'pressure' ? 'Pressão' : 'Temperatura';

    inputUnitSelect.innerHTML = '';
    units.forEach((u) => {
      const opt = document.createElement('option');
      opt.value = u.id;
      opt.textContent = u.label;
      inputUnitSelect.appendChild(opt);
    });

    if (!units.some((u) => u.id === state.inputUnit)) {
      state.inputUnit = units[0].id;
    }
    inputUnitSelect.value = state.inputUnit;

    presetsRow.innerHTML = '';
    PRESETS[state.mode].forEach((p) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip-btn';
      btn.textContent = p.label;
      btn.addEventListener('click', () => {
        state.inputUnit = p.unit;
        inputUnitSelect.value = p.unit;
        mainInput.value = p.value;
        calculate();
      });
      presetsRow.appendChild(btn);
    });
  }

  function updateQualityUI(q) {
    let tag = 'Mistura';
    if (q === 0) tag = 'Líquido Sat.';
    else if (q === 1) tag = 'Vapor Seco';
    qualityDisplay.textContent = `${fmt(q, 2)} (${tag})`;

    qualityButtons.forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.q) === q);
    });
  }

  function calculate() {
    const val = parseInputNumber(mainInput.value);
    const q = Number(qualitySlider.value);
    updateQualityUI(q);

    if (Number.isNaN(val)) {
      errorBanner.textContent = 'Digite um valor numérico válido.';
      errorBanner.classList.remove('hidden');
      resultsContainer.classList.add('hidden');
      return;
    }

    try {
      let res;
      if (state.mode === 'pressure') {
        const unitObj = PRESSURE_UNITS.find((u) => u.id === state.inputUnit);
        const pMPa = unitObj.toMPa(val);
        res = SteamIF97.fromMPa(pMPa, q);
      } else {
        const unitObj = TEMP_UNITS.find((u) => u.id === state.inputUnit);
        const tK = unitObj.toK(val);
        res = SteamIF97.fromKelvin(tK, q);
      }

      errorBanner.classList.add('hidden');
      resultsContainer.classList.remove('hidden');
      state.lastResult = res;
      renderResults(res);
    } catch (err) {
      errorBanner.textContent = err.message;
      errorBanner.classList.remove('hidden');
      resultsContainer.classList.add('hidden');
      state.lastResult = null;
    }
  }

  function renderResults(res) {
    // Hero
    const heroLabel = document.getElementById('heroLabel');
    const heroValue = document.getElementById('heroValue');
    const heroSub = document.getElementById('heroSub');

    if (state.mode === 'pressure') {
      heroLabel.textContent = 'Temperatura de Saturação';
      heroValue.textContent = `${fmt(res.T_C, 2)} °C`;
      heroSub.textContent = `${fmt(res.T_F, 1)} °F  ·  ${fmt(res.T_K, 2)} K`;
    } else {
      heroLabel.textContent = 'Pressão de Saturação';
      const barG = res.P_bar - ATM_BAR;
      heroValue.textContent = `${fmt(res.P_bar, 3)} bar abs`;
      heroSub.textContent = `${fmt(barG, 3)} bar g  ·  ${fmt(res.P_psi, 2)} psi`;
    }

    // Barra de faixa de saturação (0,01 °C a 373,946 °C)
    const satPct = Math.min(
      100,
      Math.max(0, ((res.T_C - 0.01) / (373.946 - 0.01)) * 100)
    );
    document.getElementById('satFill').style.width = `${satPct.toFixed(1)}%`;
    document.getElementById('satThumb').style.left = `${satPct.toFixed(1)}%`;
    let regimeLabel = 'BAIXA PRESSÃO';
    if (res.P_bar >= 100) regimeLabel = 'ALTA PRESSÃO';
    else if (res.P_bar >= 10) regimeLabel = 'MÉDIA/ALTA PRESSÃO';
    else if (res.P_bar >= 1.01325) regimeLabel = 'PRESSÃO INDUSTRIAL';
    else regimeLabel = 'VÁCUO';
    document.getElementById('satMeterStatus').textContent = regimeLabel;

    // Barra de proporção de entalpia (hf vs hfg)
    const hgSafe = res.vap.h > 0 ? res.vap.h : 1;
    const hfPct = Math.min(100, Math.max(0, (res.liq.h / hgSafe) * 100));
    const hfgPct = Math.max(0, 100 - hfPct);
    document.getElementById('ebHf').style.width = `${hfPct.toFixed(1)}%`;
    document.getElementById('ebHfg').style.width = `${hfgPct.toFixed(1)}%`;
    document.getElementById('pctHf').textContent = `${fmt(hfPct, 0)}%`;
    document.getElementById('pctHfg').textContent = `${fmt(hfgPct, 0)}%`;

    // Unit tags
    document.querySelectorAll('[data-energy-tag]').forEach((el) => {
      el.textContent = energyUnitLabel();
    });
    document.querySelectorAll('[data-entropy-tag]').forEach((el) => {
      el.textContent = entropyUnitLabel();
    });
    document.getElementById('volTag').textContent =
      state.volUnit === 'IMP' ? 'ft³/lb · lb/ft³' : 'm³/kg · kg/m³';

    const eDec = state.energyUnit === 'kJ' ? 1 : 2;

    // Mistura
    const mixCard = document.getElementById('mixtureCard');
    if (res.x < 1) {
      mixCard.classList.remove('hidden');
      document.getElementById('mixBadge').textContent = `x = ${fmt(res.x, 2)}`;
      document.getElementById('mixH').textContent = `${fmt(
        convertEnergy(res.mix.h),
        eDec
      )} ${energyUnitLabel()}`;
      document.getElementById('mixS').textContent = `${fmt(
        convertEntropy(res.mix.s),
        4
      )}`;
      document.getElementById('mixV').textContent = `${fmtSmartVol(
        convertVolume(res.mix.v)
      )}`;
      document.getElementById('mixRho').textContent = `${fmt(
        convertDensity(res.mix.rho),
        3
      )}`;
    } else {
      mixCard.classList.add('hidden');
    }

    // Entalpia
    document.getElementById('valHf').textContent = fmt(
      convertEnergy(res.liq.h),
      eDec
    );
    document.getElementById('valHfg').textContent = fmt(
      convertEnergy(res.evap.h),
      eDec
    );
    document.getElementById('valHg').textContent = fmt(
      convertEnergy(res.vap.h),
      eDec
    );

    // Volume & Densidade
    document.getElementById('valVf').textContent = fmtSmartVol(
      convertVolume(res.liq.v)
    );
    document.getElementById('valVg').textContent = fmtSmartVol(
      convertVolume(res.vap.v)
    );
    const rhoDec = res.vap.rho < 1 ? 4 : 3;
    document.getElementById('valRhog').textContent = `${fmt(
      convertDensity(res.vap.rho),
      rhoDec
    )} ${state.volUnit === 'IMP' ? 'lb/ft³' : 'kg/m³'}`;

    // Entropia
    document.getElementById('valSf').textContent = fmt(
      convertEntropy(res.liq.s),
      4
    );
    document.getElementById('valSfg').textContent = fmt(
      convertEntropy(res.evap.s),
      4
    );
    document.getElementById('valSg').textContent = fmt(
      convertEntropy(res.vap.s),
      4
    );

    // Energia interna
    document.getElementById('valUf').textContent = fmt(
      convertEnergy(res.liq.u),
      eDec
    );
    document.getElementById('valUg').textContent = fmt(
      convertEnergy(res.vap.u),
      eDec
    );

    // Pressões equivalentes
    document.getElementById('eqBarAbs').textContent = fmt(res.P_bar, 3);
    document.getElementById('eqBarG').textContent = fmt(
      res.P_bar - ATM_BAR,
      3
    );
    document.getElementById('eqKgf').textContent = fmt(res.P_kgf, 3);
    document.getElementById('eqPsi').textContent = fmt(res.P_psi, 2);
    document.getElementById('eqKpa').textContent = fmt(res.P_kPa, 1);
    document.getElementById('eqMpa').textContent = fmt(res.P_MPa, 4);
  }

  // Tabela Rápida
  function renderTable() {
    const tbody = document.getElementById('steamTableBody');
    const th1 = document.getElementById('thCol1');
    const th2 = document.getElementById('thCol2');
    tbody.innerHTML = '';

    let points = [];
    if (state.tableMode === 'bar_g') {
      th1.textContent = 'P (bar g)';
      th2.textContent = 'T (°C)';
      const vals = [
        0, 0.5, 1, 1.5, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16, 18, 20, 25, 30,
        40, 50, 60, 80, 100,
      ];
      points = vals.map((bg) => ({
        inputVal: bg,
        res: SteamIF97.fromMPa((bg + ATM_BAR) / 10, 1),
        col1: fmt(bg, bg % 1 === 0 ? 0 : 1),
        col2Fn: (r) => fmt(r.T_C, 1),
      }));
    } else if (state.tableMode === 'bar_abs') {
      th1.textContent = 'P (bar abs)';
      th2.textContent = 'T (°C)';
      const vals = [
        0.1, 0.5, 1, 1.01325, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50,
        60, 80, 100, 150, 200,
      ];
      points = vals.map((ba) => ({
        inputVal: ba,
        res: SteamIF97.fromMPa(ba / 10, 1),
        col1: fmt(ba, ba === 1.01325 ? 3 : ba < 1 ? 1 : 0),
        col2Fn: (r) => fmt(r.T_C, 1),
      }));
    } else {
      th1.textContent = 'T (°C)';
      th2.textContent = 'P (bar abs)';
      const vals = [
        20, 40, 60, 80, 100, 110, 120, 130, 140, 150, 160, 170, 180, 190, 200,
        220, 240, 260, 280, 300, 320, 350,
      ];
      points = vals.map((tc) => ({
        inputVal: tc,
        res: SteamIF97.fromKelvin(tc + 273.15, 1),
        col1: fmt(tc, 0),
        col2Fn: (r) => fmt(r.P_bar, 2),
      }));
    }

    points.forEach((pt) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${pt.col1}</td>
        <td>${pt.col2Fn(pt.res)}</td>
        <td>${fmt(pt.res.liq.h, 1)}</td>
        <td>${fmt(pt.res.evap.h, 1)}</td>
        <td>${fmt(pt.res.vap.h, 1)}</td>
        <td>${fmtSmartVol(pt.res.vap.v)}</td>
      `;
      tr.addEventListener('click', () => {
        if (state.tableMode === 'temp_c') {
          setMode('temperature');
          state.inputUnit = 'C';
        } else {
          setMode('pressure');
          state.inputUnit = state.tableMode === 'bar_g' ? 'bar_g' : 'bar_abs';
        }
        inputUnitSelect.value = state.inputUnit;
        mainInput.value = String(pt.inputVal).replace('.', ',');
        calculate();
        switchTab('calc');
      });
      tbody.appendChild(tr);
    });
  }

  function setMode(mode) {
    state.mode = mode;
    document.querySelectorAll('[data-mode]').forEach((b) => {
      const active = b.dataset.mode === mode;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', String(active));
    });
    if (mode === 'pressure') {
      state.inputUnit = 'bar_g';
      if (state.lastResult) {
        mainInput.value = fmt(state.lastResult.P_bar - ATM_BAR, 2);
      }
    } else {
      state.inputUnit = 'C';
      if (state.lastResult) {
        mainInput.value = fmt(state.lastResult.T_C, 2);
      }
    }
    syncInputModeUI();
  }

  function switchTab(tabId) {
    document.querySelectorAll('.tab-panel').forEach((p) => {
      p.classList.toggle('active', p.id === `tab-${tabId}`);
    });
    document.querySelectorAll('.nav-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === tabId);
    });
  }

  // Tema claro/escuro
  function initTheme() {
    const saved = localStorage.getItem('vapor_theme') || 'dark';
    applyTheme(saved);
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('vapor_theme', theme);
    const isLight = theme === 'light';
    document.getElementById('themeIconSun').classList.toggle('hidden', !isLight);
    document.getElementById('themeIconMoon').classList.toggle('hidden', isLight);
    document
      .querySelector('meta[name="theme-color"]')
      .setAttribute('content', isLight ? '#ffffff' : '#0f172a');
  }

  // Event Listeners
  document.querySelectorAll('[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setMode(btn.dataset.mode);
      calculate();
    });
  });

  mainInput.addEventListener('input', calculate);
  inputUnitSelect.addEventListener('change', () => {
    state.inputUnit = inputUnitSelect.value;
    calculate();
  });

  qualitySlider.addEventListener('input', calculate);
  qualityButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      qualitySlider.value = btn.dataset.q;
      calculate();
    });
  });

  energyUnitSelect.addEventListener('change', () => {
    state.energyUnit = energyUnitSelect.value;
    if (state.lastResult) renderResults(state.lastResult);
  });

  volUnitSelect.addEventListener('change', () => {
    state.volUnit = volUnitSelect.value;
    if (state.lastResult) renderResults(state.lastResult);
  });

  copyResultBtn.addEventListener('click', async () => {
    const r = state.lastResult;
    if (!r) return;
    const eUnit = energyUnitLabel();
    const lines = [
      `Vapor Saturado (IAPWS-IF97)`,
      `P = ${fmt(r.P_bar, 3)} bar abs (${fmt(r.P_bar - ATM_BAR, 3)} bar g)`,
      `T = ${fmt(r.T_C, 2)} °C (${fmt(r.T_F, 1)} °F)`,
      `hf = ${fmt(convertEnergy(r.liq.h), 1)} ${eUnit}`,
      `hfg = ${fmt(convertEnergy(r.evap.h), 1)} ${eUnit}`,
      `hg = ${fmt(convertEnergy(r.vap.h), 1)} ${eUnit}`,
      `vg = ${fmtSmartVol(convertVolume(r.vap.v))} ${
        state.volUnit === 'IMP' ? 'ft³/lb' : 'm³/kg'
      }`,
      `ρg = ${fmt(convertDensity(r.vap.rho), 3)} ${
        state.volUnit === 'IMP' ? 'lb/ft³' : 'kg/m³'
      }`,
    ];
    if (r.x < 1) {
      lines.push(`Título x = ${fmt(r.x, 2)} | h = ${fmt(convertEnergy(r.mix.h), 1)} ${eUnit}`);
    }
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      showToast('Resultados copiados!');
    } catch {
      showToast('Não foi possível copiar.');
    }
  });

  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  document.querySelectorAll('[data-table-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.tableMode = btn.dataset.tableMode;
      document
        .querySelectorAll('[data-table-mode]')
        .forEach((b) => b.classList.toggle('active', b === btn));
      renderTable();
    });
  });

  document.getElementById('themeToggle').addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-theme') || 'dark';
    applyTheme(cur === 'dark' ? 'light' : 'dark');
  });

  // PWA Install Prompt
  const pwaInstallBtn = document.getElementById('pwaInstallBtn');
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredInstallPrompt = e;
    pwaInstallBtn.classList.remove('hidden');
  });

  pwaInstallBtn.addEventListener('click', async () => {
    if (!state.deferredInstallPrompt) return;
    state.deferredInstallPrompt.prompt();
    await state.deferredInstallPrompt.userChoice;
    state.deferredInstallPrompt = null;
    pwaInstallBtn.classList.add('hidden');
  });

  // Registrar Service Worker
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  // Inicialização
  initTheme();
  syncInputModeUI();
  calculate();
  renderTable();
})();
