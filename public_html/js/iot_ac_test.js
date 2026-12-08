/* ══════════════════════════════════════════════════════════════
   iot_ac_test.js — სატესტო IoT/BMS ჩანართი კონდიციონერებისთვის (XYE, ESP32)
   ──────────────────────────────────────────────────────────────
   • ჩანაცვლებს asset_view.js-ის _avRenderIot()-ს — თავად asset_view.js არ იცვლება
   • მონაცემები: ac_status (ახლანდელი), ac_telemetry (ისტორია), device_commands (მართვა), device_log
   • ბმა აგრეგატთან: დროებითი ცხრილი iot_ac_test (asset_id → device_id / port / addr)
   ამოსაღებად: index.html-იდან ამ ფაილის <script> ხაზის წაშლა + drop table iot_ac_test
   ══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const REFRESH_MS = 10000;   // ცოცხალი მონაცემები
  const HIST_EVERY = 6;       // ისტორია და ბრძანებები — ყოველ მე-6 განახლებაზე (≈ 1 წთ)

  const S = { timer: null, tick: 0, assetId: null, link: null, row: null, setTemp: null, cmdBusy: false };

  const MODE = { off: 'გამორთული', auto: 'ავტო', cool: 'გაგრილება', heat: 'გათბობა', dry: 'გაშრობა', fan: 'ვენტილაცია', unknown: '?' };
  const FAN  = { auto: 'ავტო', low: 'დაბალი', medium: 'საშუალო', high: 'მაღალი', unknown: '?' };
  const RAW_HINT = {
    0: 'დასაწყისი', 1: 'ბრძანება', 4: 'მისამართი', 8: 'რეჟიმი', 9: 'ვენტ.', 10: 'მით. °C',
    11: 'T1', 12: 'T2A', 13: 'T2B', 14: 'T3', 19: 'კომპრ.', 22: 'შეცდ. L', 23: 'შეცდ. H',
    24: 'დაცვა L', 25: 'დაცვა H', 30: 'CRC', 31: 'დასასრ.'
  };

  /* ── დამხმარეები ── */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (v, d = 1) => (v == null || v === '' || isNaN(v)) ? '—' : Number(v).toFixed(d);
  const $ = id => document.getElementById(id);

  function ago(ts) {
    if (!ts) return '—';
    const s = Math.max(0, Math.round((Date.now() - new Date(ts).getTime()) / 1000));
    if (s < 60) return s + ' წმ წინ';
    if (s < 3600) return Math.round(s / 60) + ' წთ წინ';
    if (s < 86400) return Math.round(s / 3600) + ' სთ წინ';
    return Math.round(s / 86400) + ' დღის წინ';
  }
  function fmtTime(ts) {
    if (!ts) return '—';
    const d = new Date(ts);
    return d.toLocaleString('ka-GE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }

  function injectCss() {
    if ($('iac-css')) return;
    const st = document.createElement('style');
    st.id = 'iac-css';
    st.textContent = `
.iac-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;flex-wrap:wrap}
.iac-title{font-size:13px;font-weight:700;color:#0f172a}
.iac-sub{font-size:11px;color:#64748b}
.iac-badge{display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:700;padding:3px 8px;border-radius:999px}
.iac-badge.on{background:#dcfce7;color:#166534}.iac-badge.off{background:#fee2e2;color:#991b1b}.iac-badge.stale{background:#fef3c7;color:#92400e}
.iac-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:8px;margin-bottom:12px}
.iac-cell{background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:9px}
.iac-l{font-size:9px;color:#94a3b8;font-weight:700;text-transform:uppercase;letter-spacing:.05em;margin-bottom:3px}
.iac-v{font-size:18px;font-weight:700;color:#0f172a}.iac-u{font-size:10px;color:#94a3b8;margin-left:2px}
.iac-v.warn{color:#b45309}.iac-v.bad{color:#b91c1c}
.iac-ctrl{display:flex;flex-direction:column;gap:10px}
.iac-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.iac-row .iac-l{min-width:88px;margin:0}
.iac-btn{border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-size:12px;font-weight:600;padding:6px 11px;border-radius:7px;cursor:pointer}
.iac-btn:hover{border-color:#1D9E75;color:#1D9E75}
.iac-btn.act{background:#1D9E75;border-color:#1D9E75;color:#fff}
.iac-btn.red{border-color:#fca5a5;color:#b91c1c}.iac-btn.red.act{background:#dc2626;border-color:#dc2626;color:#fff}
.iac-btn:disabled{opacity:.45;cursor:not-allowed}
.iac-temp{font-size:20px;font-weight:700;min-width:58px;text-align:center}
.iac-msg{font-size:11px;color:#475569;background:#f8fafc;border:1px solid #e2e8f0;border-radius:7px;padding:8px;white-space:pre-wrap;max-height:220px;overflow:auto;font-family:ui-monospace,Menlo,Consolas,monospace}
.iac-raw{display:grid;grid-template-columns:repeat(8,1fr);gap:4px}
.iac-rb{background:#f8fafc;border:1px solid #e2e8f0;border-radius:5px;padding:4px;text-align:center}
.iac-rb.k{background:#ecfdf5;border-color:#a7f3d0}
.iac-rb i{display:block;font-style:normal;font-size:8px;color:#94a3b8}
.iac-rb b{display:block;font-size:12px;font-family:ui-monospace,Menlo,Consolas,monospace;color:#0f172a}
.iac-rb s{display:block;text-decoration:none;font-size:8px;color:#059669;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.iac-tbl{width:100%;border-collapse:collapse;font-size:11px}
.iac-tbl th{text-align:left;color:#94a3b8;font-weight:700;font-size:9px;text-transform:uppercase;padding:4px 6px;border-bottom:1px solid #e2e8f0}
.iac-tbl td{padding:4px 6px;border-bottom:1px solid #f1f5f9;color:#0f172a;vertical-align:top}
.iac-in{border:1px solid #cbd5e1;border-radius:6px;padding:5px 8px;font-size:12px}
.iac-note{font-size:10px;color:#94a3b8;margin-top:6px}
.iac-legend{display:flex;gap:12px;font-size:10px;color:#64748b;margin-top:4px}
.iac-legend span::before{content:'';display:inline-block;width:10px;height:3px;margin-right:4px;vertical-align:middle;background:var(--c)}
`;
    document.head.appendChild(st);
  }

  function stop() { if (S.timer) { clearInterval(S.timer); S.timer = null; } }

  function stillVisible() {
    const tc = $('av-tc-iot');
    const a = window._av && window._av.currentAsset;
    return tc && !tc.classList.contains('av-hidden') && a && a.id === S.assetId;
  }

  /* ══════════════ მთავარი რენდერი (asset_view.js ამას იძახებს) ══════════════ */
  async function render() {
    injectCss();
    stop();
    const tc = $('av-tc-iot');
    const a = window._av && window._av.currentAsset;
    if (!tc || !a) return;
    S.assetId = a.id; S.link = null; S.row = null; S.setTemp = null; S.tick = 0;
    tc.innerHTML = `<div class="iac-sub">იტვირთება…</div>`;

    const { data: link, error } = await _supabase.from('iot_ac_test').select('*').eq('asset_id', a.id).maybeSingle();
    if (error) {
      tc.innerHTML = `<div class="av-tcard"><div class="av-tcard-h">IoT / BMS (ტესტი)</div>
        <div class="iac-msg">ცხრილი iot_ac_test ვერ წავიკითხე: ${esc(error.message)}\n\nგაუშვი Supabase-ში: supabase_iot_ac_test.sql</div></div>`;
      return;
    }
    if (!link) return renderLinkForm(tc, a);
    S.link = link;
    renderLive(tc, a);
    await refresh(true);
    S.timer = setInterval(() => {
      if (!stillVisible()) { stop(); return; }
      S.tick++;
      refresh(S.tick % HIST_EVERY === 0);
    }, REFRESH_MS);
  }

  /* ── ბმის ფორმა: რომელი კონდიციონერია ეს აგრეგატი ── */
  async function renderLinkForm(tc, a) {
    const { data: units, error } = await _supabase.from('ac_status')
      .select('device_id,port,addr,online,mode,set_c,t1_c,updated_at').order('device_id').order('port').order('addr');
    const opts = (units || []).map(u => {
      const v = `${u.device_id}|${u.port}|${u.addr}`;
      const t = `${u.device_id} · პორტი ${u.port} · მის. ${u.addr} — ${u.online ? '✓' : '✗'} ${MODE[u.mode] || u.mode || ''} · ოთახი ${num(u.t1_c)}°C · ${ago(u.updated_at)}`;
      return `<option value="${esc(v)}">${esc(t)}</option>`;
    }).join('');
    tc.innerHTML = `
    <div class="av-tcard">
      <div class="av-tcard-h">IoT / BMS (ტესტი) — კონდიციონერის მიბმა</div>
      <div class="iac-sub" style="margin-bottom:10px">ეს აგრეგატი ჯერ არცერთ კონტროლერს არ არის მიბმული. აირჩიე ESP32-ის ნაპოვნი კონდიციონერი:</div>
      ${error ? `<div class="iac-msg">ac_status ვერ წავიკითხე: ${esc(error.message)}\nგაუშვი supabase_v09_ac_tables.sql</div>` : ''}
      <div class="iac-row" style="margin-bottom:8px">
        <select id="iac-pick" class="iac-in" style="flex:1;min-width:240px">
          ${opts || '<option value="">ac_status ცარიელია — ESP32-მა ჯერ არაფერი ჩაწერა</option>'}
        </select>
        <button class="iac-btn act" id="iac-link-btn">მიბმა</button>
      </div>
      <div class="iac-note">ან ხელით: device_id / პორტი / მისამართი</div>
      <div class="iac-row" style="margin-top:6px">
        <input id="iac-dev" class="iac-in" value="esp32-gen-01" style="width:140px">
        <input id="iac-port" class="iac-in" type="number" min="1" max="2" value="1" style="width:70px">
        <input id="iac-addr" class="iac-in" type="number" min="0" max="63" value="0" style="width:70px">
        <button class="iac-btn" id="iac-link-man">მიბმა ხელით</button>
      </div>
    </div>`;
    const save = async (device_id, port, addr) => {
      if (!device_id || !(port >= 1 && port <= 2) || !(addr >= 0 && addr <= 63)) { alert('შეამოწმე მნიშვნელობები'); return; }
      const { error: e } = await _supabase.from('iot_ac_test').upsert({ asset_id: a.id, device_id, port, addr });
      if (e) { alert('ვერ შევინახე: ' + e.message); return; }
      render();
    };
    $('iac-link-btn').onclick = () => {
      const v = $('iac-pick').value; if (!v) return;
      const [d, p, ad] = v.split('|'); save(d, +p, +ad);
    };
    $('iac-link-man').onclick = () => save($('iac-dev').value.trim(), +$('iac-port').value, +$('iac-addr').value);
  }

  /* ── ცოცხალი ჩანართის ჩონჩხი ── */
  function renderLive(tc, a) {
    const L = S.link;
    const modeBtns = ['cool', 'heat', 'dry', 'fan', 'auto'].map(m => `<button class="iac-btn" data-mode="${m}">${MODE[m]}</button>`).join('');
    const fanBtns  = ['auto', 'low', 'medium', 'high'].map(f => `<button class="iac-btn" data-fan="${f}">${FAN[f]}</button>`).join('');
    tc.innerHTML = `
    <div class="iac-head">
      <div>
        <div class="iac-title">${esc(a.name || 'კონდიციონერი')} — ცოცხალი მდგომარეობა</div>
        <div class="iac-sub">${esc(L.device_id)} · პორტი ${L.port} · XYE მისამართი ${L.addr} · განახლება ყოველ ${REFRESH_MS / 1000} წმ</div>
      </div>
      <div class="iac-row">
        <span id="iac-badge" class="iac-badge stale">…</span>
        <span id="iac-ago" class="iac-sub"></span>
        <button class="iac-btn" id="iac-unlink" title="ბმის მოხსნა">მოხსნა</button>
      </div>
    </div>

    <div class="iac-grid">
      ${cell('mode', 'რეჟიმი')}${cell('set', 'მითითებული', '°C')}${cell('t1', 'ოთახი (T1)', '°C')}
      ${cell('fan', 'ვენტილატორი')}${cell('comp', 'კომპრესორი')}${cell('t2a', 'მილი T2A', '°C')}
      ${cell('t2b', 'მილი T2B', '°C')}${cell('t3', 'გარე T3', '°C')}${cell('err', 'შეცდომა')}${cell('prot', 'დაცვა')}
    </div>

    <div class="av-tcard">
      <div class="av-tcard-h">მართვა <span class="iac-sub" style="text-transform:none;letter-spacing:0">ESP32 ბრძანებას ≤ 30 წმ-ში აიღებს</span></div>
      <div class="iac-ctrl">
        <div class="iac-row"><div class="iac-l">კვება</div>
          <button class="iac-btn" id="iac-on">ჩართვა</button>
          <button class="iac-btn red" id="iac-off">გამორთვა</button>
        </div>
        <div class="iac-row"><div class="iac-l">რეჟიმი</div>${modeBtns}</div>
        <div class="iac-row"><div class="iac-l">ტემპერატურა</div>
          <button class="iac-btn" id="iac-tm">−</button>
          <div class="iac-temp" id="iac-tv">—</div>
          <button class="iac-btn" id="iac-tp">+</button>
          <button class="iac-btn act" id="iac-tset">დაყენება</button>
        </div>
        <div class="iac-row"><div class="iac-l">ვენტილატორი</div>${fanBtns}</div>
        <div id="iac-cmdmsg" class="iac-msg" style="display:none"></div>
        <div class="iac-note">ავტო რეჟიმის ჩაწერა ამ კონდიციონერზე ჯერ დაუდასტურებელია. ბრძანების შემდეგ ESP32 ხელახლა კითხულობს და აჩვენებს, შეიცვალა თუ არა.</div>
      </div>
    </div>

    <div class="av-tcard">
      <div class="av-tcard-h">ისტორია · 24 სთ <span class="iac-sub" id="iac-hn" style="text-transform:none;letter-spacing:0"></span></div>
      <div id="iac-chart"></div>
      <div class="iac-legend"><span style="--c:#1D9E75">ოთახი T1</span><span style="--c:#94a3b8">მითითებული</span><span style="--c:#f59e0b">მილი T2A</span></div>
    </div>

    <div class="av-tcard">
      <div class="av-tcard-h">ნედლი XYE კადრი (32 ბაიტი) <span class="iac-sub" style="text-transform:none;letter-spacing:0">მწვანე — გაშიფრული ბაიტები</span></div>
      <div id="iac-raw" class="iac-raw"></div>
    </div>

    <div class="av-tcard">
      <div class="av-tcard-h">ბრძანებების ჟურნალი</div>
      <div id="iac-cmds"></div>
    </div>

    <div class="av-tcard">
      <div class="av-tcard-h">ESP32 კონტროლერი</div>
      <div id="iac-espinfo" class="iac-sub">—</div>
    </div>`;

    $('iac-unlink').onclick = async () => {
      if (!confirm('ბმის მოხსნა ამ აგრეგატიდან?')) return;
      await _supabase.from('iot_ac_test').delete().eq('asset_id', S.assetId);
      render();
    };
    $('iac-on').onclick  = () => sendCmd('power', 'on', 'ჩართვა');
    $('iac-off').onclick = () => sendCmd('power', 'off', 'გამორთვა');
    tc.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => sendCmd('mode', b.dataset.mode, 'რეჟიმი: ' + MODE[b.dataset.mode]));
    tc.querySelectorAll('[data-fan]').forEach(b => b.onclick = () => sendCmd('fan', b.dataset.fan, 'ვენტილატორი: ' + FAN[b.dataset.fan]));
    $('iac-tm').onclick = () => stepTemp(-1);
    $('iac-tp').onclick = () => stepTemp(+1);
    $('iac-tset').onclick = () => { if (S.setTemp != null) sendCmd('temp', String(S.setTemp), 'ტემპერატურა: ' + S.setTemp + '°C'); };
  }

  function cell(id, label, unit) {
    return `<div class="iac-cell"><div class="iac-l">${label}</div><div class="iac-v" id="iac-${id}">—${unit ? `<span class="iac-u">${unit}</span>` : ''}</div></div>`;
  }
  function setCell(id, val, unit, cls) {
    const el = $('iac-' + id); if (!el) return;
    el.className = 'iac-v' + (cls ? ' ' + cls : '');
    el.innerHTML = esc(val) + (unit ? `<span class="iac-u">${unit}</span>` : '');
  }
  function stepTemp(d) {
    if (S.setTemp == null) S.setTemp = (S.row && S.row.set_c) ? Number(S.row.set_c) : 24;
    S.setTemp = Math.min(30, Math.max(16, S.setTemp + d));
    $('iac-tv').textContent = S.setTemp + '°';
  }

  /* ── მონაცემების განახლება ── */
  async function refresh(full) {
    const L = S.link; if (!L) return;
    const { data: r, error } = await _supabase.from('ac_status').select('*')
      .eq('device_id', L.device_id).eq('port', L.port).eq('addr', L.addr).maybeSingle();
    if (!stillVisible()) return;
    if (error) { $('iac-badge').className = 'iac-badge off'; $('iac-badge').textContent = 'შეცდომა'; $('iac-ago').textContent = error.message; return; }
    S.row = r;
    paintStatus(r);
    if (full) { loadHistory(); loadCmds(); loadDevice(); }
  }

  function paintStatus(r) {
    const badge = $('iac-badge');
    if (!r) {
      badge.className = 'iac-badge off'; badge.textContent = 'მონაცემი არ არის';
      $('iac-ago').textContent = 'ac_status-ში ეს კონდიციონერი ჯერ არ ჩაწერილა';
      return;
    }
    const age = (Date.now() - new Date(r.updated_at).getTime()) / 1000;
    if (!r.online)     { badge.className = 'iac-badge off';   badge.textContent = '✗ არ პასუხობს'; }
    else if (age > 90) { badge.className = 'iac-badge stale'; badge.textContent = '⚠ ESP32 დუმს'; }
    else               { badge.className = 'iac-badge on';    badge.textContent = '● ონლაინ'; }
    $('iac-ago').textContent = 'განახლდა ' + ago(r.updated_at);

    setCell('mode', MODE[r.mode] || r.mode || '—');
    setCell('set', num(r.set_c, 0), '°C');
    setCell('t1', num(r.t1_c), '°C');
    setCell('fan', FAN[r.fan] || r.fan || '—');
    setCell('comp', r.compressor ? 'ჩართ.' : 'გამორთ.', '', r.compressor ? '' : 'warn');
    setCell('t2a', num(r.t2a_c), '°C');
    setCell('t2b', num(r.t2b_c), '°C');
    setCell('t3', num(r.t3_c), '°C');
    setCell('err', r.error_code ? '0x' + Number(r.error_code).toString(16).toUpperCase().padStart(4, '0') : 'არა', '', r.error_code ? 'bad' : '');
    setCell('prot', r.protect ? '0x' + Number(r.protect).toString(16).toUpperCase().padStart(4, '0') : 'არა', '', r.protect ? 'warn' : '');

    /* მართვის ღილაკების მონიშვნა */
    const on = r.mode && r.mode !== 'off';
    $('iac-on').classList.toggle('act', !!on);
    $('iac-off').classList.toggle('act', !on);
    document.querySelectorAll('#av-tc-iot [data-mode]').forEach(b => b.classList.toggle('act', b.dataset.mode === r.mode));
    document.querySelectorAll('#av-tc-iot [data-fan]').forEach(b => b.classList.toggle('act', b.dataset.fan === r.fan));
    if (S.setTemp == null && r.set_c != null) S.setTemp = Number(r.set_c);
    if (S.setTemp != null) $('iac-tv').textContent = S.setTemp + '°';
    paintRaw(r.raw);
  }

  function paintRaw(raw) {
    const box = $('iac-raw'); if (!box) return;
    const bytes = (raw || '').trim().split(/\s+/).filter(Boolean);
    if (bytes.length !== 32) { box.innerHTML = '<div class="iac-sub">ნედლი კადრი არ არის</div>'; return; }
    box.innerHTML = bytes.map((h, i) => {
      const v = parseInt(h, 16), hint = RAW_HINT[i];
      let dec = String(v);
      if ([11, 12, 13, 14].includes(i)) dec = v === 255 ? '—' : ((v - 40) / 2).toFixed(1) + '°';
      if (i === 10) dec = (v & 0xBF) + '°';
      return `<div class="iac-rb${hint ? ' k' : ''}" title="ბაიტი ${i}: 0x${h} = ${v}"><i>${i}</i><b>${h}</b><s>${hint ? esc(hint) + ' · ' + dec : v}</s></div>`;
    }).join('');
  }

  /* ── ისტორია (ac_telemetry, 24 სთ) — მარტივი SVG გრაფიკი ── */
  async function loadHistory() {
    const L = S.link;
    const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const { data, error } = await _supabase.from('ac_telemetry').select('ts,t1_c,set_c,t2a_c,mode')
      .eq('device_id', L.device_id).eq('port', L.port).eq('addr', L.addr).gte('ts', since).order('ts');
    if (!stillVisible()) return;
    const box = $('iac-chart');
    if (error) { box.innerHTML = `<div class="iac-sub">${esc(error.message)}</div>`; return; }
    $('iac-hn').textContent = (data || []).length + ' წერტილი';
    if (!data || data.length < 2) { box.innerHTML = '<div class="iac-sub">ჯერ საკმარისი ისტორია არ არის (ESP32 5 წუთში ერთხელ წერს)</div>'; return; }
    const W = 600, H = 140, P = 22;
    const t0 = new Date(data[0].ts).getTime(), t1 = new Date(data[data.length - 1].ts).getTime() || t0 + 1;
    const vals = data.flatMap(d => [d.t1_c, d.set_c, d.t2a_c]).filter(v => v != null).map(Number);
    let lo = Math.floor(Math.min(...vals) - 1), hi = Math.ceil(Math.max(...vals) + 1);
    if (hi - lo < 4) { hi += 2; lo -= 2; }
    const x = t => P + (W - 2 * P) * (new Date(t).getTime() - t0) / Math.max(1, t1 - t0);
    const y = v => H - P - (H - 2 * P) * (Number(v) - lo) / (hi - lo);
    const line = (k, c, dash) => {
      const pts = data.filter(d => d[k] != null).map(d => `${x(d.ts).toFixed(1)},${y(d[k]).toFixed(1)}`).join(' ');
      return pts ? `<polyline points="${pts}" fill="none" stroke="${c}" stroke-width="2" ${dash ? 'stroke-dasharray="4 3"' : ''} vector-effect="non-scaling-stroke"/>` : '';
    };
    const grid = [lo, (lo + hi) / 2, hi].map(v => `<line x1="${P}" x2="${W - P}" y1="${y(v)}" y2="${y(v)}" stroke="#e2e8f0"/><text x="2" y="${y(v) + 3}" font-size="9" fill="#94a3b8">${v.toFixed(0)}°</text>`).join('');
    const tl = t => new Date(t).toLocaleTimeString('ka-GE', { hour: '2-digit', minute: '2-digit' });
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto">${grid}
      ${line('t2a_c', '#f59e0b')}${line('set_c', '#94a3b8', true)}${line('t1_c', '#1D9E75')}
      <text x="${P}" y="${H - 4}" font-size="9" fill="#94a3b8">${tl(data[0].ts)}</text>
      <text x="${W - P}" y="${H - 4}" font-size="9" fill="#94a3b8" text-anchor="end">${tl(data[data.length - 1].ts)}</text></svg>`;
  }

  /* ── ბრძანებების ჟურნალი (ამ კონდიციონერის) ── */
  async function loadCmds() {
    const L = S.link;
    const { data } = await _supabase.from('device_commands').select('id,cmd,status,created_at,done_at,result')
      .eq('device_id', L.device_id).like('cmd', `ac ${L.port} ${L.addr} %`).order('id', { ascending: false }).limit(8);
    if (!stillVisible()) return;
    const box = $('iac-cmds');
    if (!data || !data.length) { box.innerHTML = '<div class="iac-sub">ბრძანებები ჯერ არ გაგზავნილა</div>'; return; }
    box.innerHTML = `<table class="iac-tbl"><tr><th>#</th><th>ბრძანება</th><th>სტატუსი</th><th>დრო</th><th>შედეგი</th></tr>
      ${data.map(c => {
        const res = (c.result || '').split('\n').filter(l => /შესრულდა|დადასტურ|✗|⚠/.test(l)).slice(-1)[0] || '';
        return `<tr><td>${c.id}</td><td>${esc(c.cmd.replace(`ac ${L.port} ${L.addr} `, ''))}</td><td>${esc(c.status)}</td><td>${fmtTime(c.created_at)}</td><td>${esc(res.trim())}</td></tr>`;
      }).join('')}</table>`;
  }

  /* ── ESP32-ის ბოლო სიცოცხლის ნიშანი ── */
  async function loadDevice() {
    const L = S.link;
    const { data } = await _supabase.from('device_log').select('ts,fw,kind').eq('device_id', L.device_id).order('ts', { ascending: false }).limit(1);
    if (!stillVisible()) return;
    const d = data && data[0];
    $('iac-espinfo').innerHTML = d
      ? `${esc(L.device_id)} · firmware v${esc(d.fw)} · ბოლო ჩანაწერი ჟურნალში: ${fmtTime(d.ts)} (${ago(d.ts)})`
      : `${esc(L.device_id)} · ჟურნალში ჩანაწერი არ არის`;
  }

  /* ── ბრძანების გაგზავნა და შესრულების თვალყური ── */
  async function sendCmd(what, val, label) {
    if (S.cmdBusy) { alert('წინა ბრძანება ჯერ სრულდება'); return; }
    const L = S.link;
    if (!confirm(`${label}\n\nგავაგზავნო კონდიციონერზე? (${L.device_id}, პორტი ${L.port}, მის. ${L.addr})`)) return;
    const cmd = `ac ${L.port} ${L.addr} ${what} ${val}`;
    const box = $('iac-cmdmsg');
    box.style.display = 'block';
    box.textContent = `⏳ ${label} — იგზავნება…`;
    S.cmdBusy = true;
    setBtns(false);
    try {
      const { data, error } = await _supabase.from('device_commands').insert({ device_id: L.device_id, cmd }).select('id').single();
      if (error) { box.textContent = '✗ ვერ გაიგზავნა: ' + error.message; return; }
      const id = data.id, t0 = Date.now();
      while (Date.now() - t0 < 120000) {
        await new Promise(r => setTimeout(r, 2000));
        const { data: c } = await _supabase.from('device_commands').select('status,result').eq('id', id).single();
        if (!c) continue;
        const sec = Math.round((Date.now() - t0) / 1000);
        if (c.status === 'new')     box.textContent = `⏳ ${label} — რიგშია, ESP32 ჯერ არ აუღია (${sec} წმ)`;
        if (c.status === 'running') box.textContent = `⚙ ${label} — ESP32 ასრულებს (${sec} წმ)`;
        if (c.status === 'done') {
          box.textContent = `${label} — დასრულდა (#${id}, ${sec} წმ)\n\n${(c.result || '').trim()}`;
          await refresh(true);
          return;
        }
      }
      box.textContent = `⚠ ${label} — 2 წუთში არ შესრულდა. ESP32 ონლაინ არის? (ბრძანება #${id} რიგში რჩება)`;
    } finally {
      S.cmdBusy = false;
      setBtns(true);
    }
  }
  function setBtns(en) { document.querySelectorAll('#av-tc-iot .iac-ctrl .iac-btn').forEach(b => b.disabled = !en); }

  /* asset_view.js-ის ჩანართის ჩანაცვლება */
  window._avRenderIot = render;
  // eslint-disable-next-line no-global-assign
  _avRenderIot = render;
})();