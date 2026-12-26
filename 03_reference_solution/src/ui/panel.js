/**
 * 渲染并绑定右侧展台控制台、3D 热点投影按钮与左下角声学参数浮卡
 */
export function createShowcaseUI(specs, actions) {
  const explodeSlider = document.getElementById('explode-slider');
  const explodeReadout = document.getElementById('status-explode-readout');
  const btnAssemble = document.getElementById('btn-assemble');
  const btnExplodeFull = document.getElementById('btn-explode-full');
  const materialGrid = document.getElementById('material-grid');
  const lightingGrid = document.getElementById('lighting-grid');
  const hotspotGrid = document.getElementById('hotspot-grid');
  const hotspotLayer = document.getElementById('hotspot-layer');
  const btnResetView = document.getElementById('btn-reset-view');
  const btnAutoRotate = document.getElementById('btn-auto-rotate');

  const cardEl = document.getElementById('hotspot-card');
  const cardTitle = document.getElementById('card-title');
  const cardSummary = document.getElementById('card-summary');
  const cardMetrics = document.getElementById('card-metrics');
  const btnCloseCard = document.getElementById('btn-close-card');

  // 写入产品头数据
  document.getElementById('product-name').textContent = specs.product.name;
  document.getElementById('product-sub').textContent = specs.product.subtitle_zh;
  document.getElementById('badge-freq').textContent = specs.product.frequency_response_hz;
  document.getElementById('badge-power').textContent = `${specs.product.total_power_w}W Bi-Amp`;
  document.getElementById('badge-xo').textContent = `${specs.product.crossover_hz} Hz LR4`;

  // 1. 爆炸拆解滑块与快捷按钮
  explodeSlider.addEventListener('input', (e) => {
    const val = Number(e.target.value) / 100;
    actions.onExplodeChange(val);
  });

  btnAssemble.addEventListener('click', () => {
    actions.onExplodeTarget(0);
  });

  btnExplodeFull.addEventListener('click', () => {
    actions.onExplodeTarget(1);
  });

  // 2. 4 套涂装色卡
  const materialButtons = new Map();
  for (const mat of specs.materials) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'swatch-btn';
    btn.dataset.materialId = mat.id;
    btn.innerHTML = `<span class="swatch-chip" style="background:${mat.swatch}"></span><span>${mat.name_zh}</span>`;
    btn.addEventListener('click', () => actions.onMaterialSelect(mat.id));
    materialGrid.appendChild(btn);
    materialButtons.set(mat.id, btn);
  }

  // 3. 3 套影棚灯光
  const lightingButtons = new Map();
  for (const light of specs.lightings) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ctrl-btn';
    btn.dataset.lightingId = light.id;
    btn.textContent = light.name_zh;
    btn.addEventListener('click', () => actions.onLightingSelect(light.id));
    lightingGrid.appendChild(btn);
    lightingButtons.set(light.id, btn);
  }

  // 4. 4 个声学结构热点（面板按钮 + 3D 浮层圆点）
  const hotspotButtons = new Map();
  const hotspotPins = new Map();
  specs.hotspots.forEach((hs, idx) => {
    const panelBtn = document.createElement('button');
    panelBtn.type = 'button';
    panelBtn.className = 'ctrl-btn';
    panelBtn.dataset.hotspotId = hs.id;
    panelBtn.textContent = `${idx + 1}. ${hs.label_zh}`;
    panelBtn.addEventListener('click', () => actions.onHotspotSelect(hs.id));
    hotspotGrid.appendChild(panelBtn);
    hotspotButtons.set(hs.id, panelBtn);

    const pin = document.createElement('button');
    pin.type = 'button';
    pin.className = 'hotspot-pin';
    pin.dataset.hotspotPin = hs.id;
    pin.innerHTML = `<span class="hotspot-num">${idx + 1}</span><span>${hs.label_zh}</span>`;
    pin.addEventListener('click', () => actions.onHotspotSelect(hs.id));
    hotspotLayer.appendChild(pin);
    hotspotPins.set(hs.id, pin);
  });

  // 5. 复位与自动旋转
  btnResetView.addEventListener('click', () => actions.onResetView());
  btnAutoRotate.addEventListener('click', () => actions.onToggleAutoRotate());
  btnCloseCard.addEventListener('click', () => actions.onCloseHotspot());

  // 同步 UI 呈现方法
  function syncExplode(factor) {
    const clamped = Math.max(0, Math.min(1, factor));
    const pct = Math.round(clamped * 100);
    explodeSlider.value = String(pct);
    explodeReadout.textContent = `${pct}%`;
    btnAssemble.classList.toggle('active', clamped <= 0.02);
    btnExplodeFull.classList.toggle('active', clamped >= 0.98);
  }

  function syncMaterial(materialId) {
    for (const [id, btn] of materialButtons.entries()) {
      btn.classList.toggle('active', id === materialId);
    }
  }

  function syncLighting(lightingId) {
    for (const [id, btn] of lightingButtons.entries()) {
      btn.classList.toggle('active', id === lightingId);
    }
  }

  function syncHotspot(hotspotSpec) {
    const activeId = hotspotSpec ? hotspotSpec.id : null;
    for (const [id, btn] of hotspotButtons.entries()) {
      btn.classList.toggle('active', id === activeId);
    }
    for (const [id, pin] of hotspotPins.entries()) {
      pin.classList.toggle('active', id === activeId);
      pin.classList.toggle('dimmed', Boolean(activeId) && id !== activeId);
    }

    if (!hotspotSpec) {
      cardEl.classList.add('hidden');
      return;
    }

    cardTitle.textContent = hotspotSpec.title_zh;
    cardSummary.textContent = hotspotSpec.summary_zh;
    cardMetrics.innerHTML = hotspotSpec.metrics
      .map(
        (m) =>
          `<div class="spec-row"><dt>${m.k}</dt><dd>${m.v}</dd></div>`
      )
      .join('');
    cardEl.classList.remove('hidden');
  }

  function syncAutoRotate(enabled) {
    btnAutoRotate.classList.toggle('active', Boolean(enabled));
    btnAutoRotate.setAttribute('aria-pressed', String(Boolean(enabled)));
  }

  function updateHotspotPinPositions(projectedList) {
    for (const item of projectedList) {
      const pin = hotspotPins.get(item.id);
      if (!pin) continue;
      if (!item.visible) {
        pin.style.opacity = '0';
        pin.style.pointerEvents = 'none';
      } else {
        pin.style.opacity = '1';
        pin.style.pointerEvents = 'auto';
        pin.style.left = `${item.x.toFixed(1)}px`;
        pin.style.top = `${item.y.toFixed(1)}px`;
      }
    }
  }

  return {
    syncExplode,
    syncMaterial,
    syncLighting,
    syncHotspot,
    syncAutoRotate,
    updateHotspotPinPositions
  };
}
