/**
 * Custom Models Settings UI patch for Antigravity Android.
 * Injects a "Custom Models" nav item into Settings and renders the local
 * Add-Model proxy controls + embedded /_addon/ manager iframe.
 */
(function () {
  if (window.__agCustomModelsPatchInstalled) return;
  window.__agCustomModelsPatchInstalled = true;

  var NAV_ID = 'ag-custom-models-nav-item';
  var MODAL_ID = 'ag-custom-models-modal';

  function getToken() {
    return window.__AG_NATIVE_BRIDGE_TOKEN__ || '';
  }

  function getStatus() {
    try {
      if (window.Android && typeof window.Android.getModelProxyStatus === 'function') {
        var raw = window.Android.getModelProxyStatus(getToken());
        if (raw) return JSON.parse(raw);
      }
    } catch (_) {}
    return {
      enabled: false,
      nodeAvailable: false,
      running: false,
      port: 0,
      managerUrl: '',
      lastError: 'Android bridge unavailable'
    };
  }

  function closeModal() {
    var el = document.getElementById(MODAL_ID);
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }

  function openModal() {
    closeModal();
    var status = getStatus();
    var isLight = document.documentElement.classList.contains('light');
    var bg = isLight ? '#ffffff' : '#111318';
    var fg = isLight ? '#0f172a' : '#e7e9ed';
    var muted = isLight ? '#64748b' : '#94a3b8';
    var border = isLight ? '#e2e8f0' : '#262b36';
    var cardBg = isLight ? '#f8fafc' : '#181c24';

    var overlay = document.createElement('div');
    overlay.id = MODAL_ID;
    overlay.style.cssText = [
      'position:fixed', 'inset:0', 'z-index:2147483000',
      'background:rgba(0,0,0,0.65)', 'display:flex', 'align-items:center',
      'justify-content:center', 'padding:12px', 'box-sizing:border-box'
    ].join(';');

    var panel = document.createElement('div');
    panel.style.cssText = [
      'width:100%', 'max-width:960px', 'height:90vh', 'max-height:860px',
      'background:' + bg, 'color:' + fg, 'border:1px solid ' + border,
      'border-radius:12px', 'display:flex', 'flex-direction:column',
      'overflow:hidden', 'box-shadow:0 20px 50px rgba(0,0,0,0.45)',
      'font-family:system-ui,-apple-system,sans-serif'
    ].join(';');

    // Header
    var header = document.createElement('div');
    header.style.cssText = [
      'display:flex', 'align-items:center', 'justify-content:space-between',
      'padding:12px 16px', 'border-bottom:1px solid ' + border, 'gap:12px',
      'flex-wrap:wrap', 'background:' + cardBg
    ].join(';');

    var titleWrap = document.createElement('div');
    titleWrap.style.cssText = 'display:flex;align-items:center;gap:10px;flex-wrap:wrap;';

    var title = document.createElement('strong');
    title.textContent = 'Custom Models';
    title.style.fontSize = '15px';

    var badge = document.createElement('span');
    var statusText = status.running
      ? ('Running on 127.0.0.1:' + status.port)
      : (!status.enabled ? 'Disabled' : (!status.nodeAvailable ? 'Node.js missing' : 'Stopped'));
    var badgeColor = status.running ? '#10b981' : (status.enabled ? '#f59e0b' : '#64748b');
    badge.textContent = statusText;
    badge.style.cssText = [
      'font-size:12px', 'padding:2px 8px', 'border-radius:999px',
      'background:' + badgeColor + '22', 'color:' + badgeColor,
      'border:1px solid ' + badgeColor + '55'
    ].join(';');

    titleWrap.appendChild(title);
    titleWrap.appendChild(badge);

    var controls = document.createElement('div');
    controls.style.cssText = 'display:flex;align-items:center;gap:8px;';

    var toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.textContent = status.enabled ? 'Disable Proxy' : 'Enable Proxy';
    toggleBtn.style.cssText = [
      'padding:6px 12px', 'border-radius:8px', 'border:1px solid ' + border,
      'background:' + bg, 'color:' + fg, 'font-size:12px', 'cursor:pointer'
    ].join(';');
    toggleBtn.onclick = function () {
      if (window.Android && typeof window.Android.setModelProxyEnabled === 'function') {
        window.Android.setModelProxyEnabled(getToken(), !status.enabled);
        if (typeof window.Android.restartCoreForAccountSwitch === 'function') {
          window.Android.restartCoreForAccountSwitch(getToken());
        }
        closeModal();
      }
    };

    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = 'Close';
    closeBtn.style.cssText = [
      'padding:6px 12px', 'border-radius:8px', 'border:1px solid ' + border,
      'background:transparent', 'color:' + muted, 'font-size:12px', 'cursor:pointer'
    ].join(';');
    closeBtn.onclick = closeModal;

    controls.appendChild(toggleBtn);
    controls.appendChild(closeBtn);
    header.appendChild(titleWrap);
    header.appendChild(controls);
    panel.appendChild(header);

    // Body
    var body = document.createElement('div');
    body.style.cssText = 'flex:1;display:flex;flex-direction:column;min-height:0;';

    if (status.running && status.managerUrl) {
      var iframe = document.createElement('iframe');
      iframe.src = status.managerUrl;
      iframe.style.cssText = 'width:100%;height:100%;border:0;flex:1;background:' + bg + ';';
      body.appendChild(iframe);
    } else {
      var msgBox = document.createElement('div');
      msgBox.style.cssText = 'padding:24px;line-height:1.5;font-size:14px;color:' + muted + ';';
      if (!status.nodeAvailable) {
        msgBox.innerHTML =
          '<p style="color:' + fg + ';margin-top:0"><strong>Node.js is required for Custom Models</strong></p>' +
          '<p>Install Node.js in the built-in terminal and restart Antigravity:</p>' +
          '<pre style="padding:10px 12px;border-radius:8px;background:' + cardBg + ';color:' + fg + ';border:1px solid ' + border + ';overflow:auto">pkg update && pkg install nodejs</pre>';
      } else if (!status.enabled) {
        msgBox.innerHTML =
          '<p style="color:' + fg + ';margin-top:0"><strong>Custom Models proxy is disabled</strong></p>' +
          '<p>Click <strong>Enable Proxy</strong> above to restart Antigravity with external OpenAI, Anthropic, Ollama, and OpenRouter model support.</p>';
      } else {
        msgBox.innerHTML =
          '<p style="color:' + fg + ';margin-top:0"><strong>Model proxy is not running</strong></p>' +
          '<p>' + String(status.lastError || 'Check Core logs for details.').replace(/</g, '&lt;') + '</p>';
      }
      body.appendChild(msgBox);
    }

    panel.appendChild(body);
    overlay.appendChild(panel);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeModal();
    });
    document.body.appendChild(overlay);
  }

  function injectNavItem() {
    if (document.getElementById(NAV_ID)) return;
    var accountItem = document.querySelector('[data-testid="settings-nav-item-Account"]');
    if (!accountItem || !accountItem.parentElement) return;

    var btn = document.createElement('button');
    btn.id = NAV_ID;
    btn.type = 'button';
    btn.className = accountItem.className || '';
    btn.setAttribute('data-testid', 'settings-nav-item-CustomModels');
    btn.style.cssText = 'display:flex;align-items:center;gap:8px;width:100%;text-align:left;cursor:pointer;';
    btn.innerHTML = '<span style="font-size:14px;line-height:1">⚡</span><span>Custom Models</span>';
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      openModal();
    });

    if (accountItem.nextSibling) {
      accountItem.parentElement.insertBefore(btn, accountItem.nextSibling);
    } else {
      accountItem.parentElement.appendChild(btn);
    }
  }

  var observer = new MutationObserver(function () {
    injectNavItem();
  });
  observer.observe(document.documentElement || document.body, { childList: true, subtree: true });
  injectNavItem();

  window.__agCustomModels = {
    open: openModal,
    close: closeModal,
    getStatus: getStatus
  };
})();

