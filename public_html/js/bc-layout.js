/* BECOOL CMMS — ახალი განლაგების სკრიპტი. არსებულ ფუნქციებს იყენებს, მათ არ ცვლის. იტვირთება ყველა სხვა სკრიპტის შემდეგ. */
(function () {
    var LS = { get: function (k, d) { try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
               set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
    var TITLES = { customers: 'მომხმარებლები', card: 'ბარათი', overview: 'მთავარი', map: 'ლაივ რუკა', branches: 'ფილიალები', systems: 'სისტემები', nodes: 'კვანძები', assets: 'აგრეგატები', components: 'კომპონენტები', other: 'სხვა', services: 'სერვისები', iot: 'IoT / BMS', analytics: 'ანალიტიკა', calendar: 'კალენდარი' };
    var TABS = ['overview', 'map', 'branches', 'assets', 'services'];
    var AGG = ['systems', 'nodes', 'components', 'other'];
    var EMPTY = ['iot', 'analytics'];
    var SYS = ['systems', 'nodes', 'assets', 'components', 'other'];
    var st = { page: 'customers', inBranch: false, br: null };

    function cust() { try { return (window._nav && window._nav.customer) || null; } catch (e) { return null; } }
    function branch() { try { return (window._nav && window._nav.branch) || null; } catch (e) { return null; } }
    function show(id) { document.querySelectorAll('.view-section').forEach(function (s) { s.classList.remove('active'); }); var el = document.getElementById(id); if (el) el.classList.add('active'); window.scrollTo(0, 0); }
    function toast(t) {
        var el = document.getElementById('bc-toast');
        if (!el) { el = document.createElement('div'); el.id = 'bc-toast'; el.setAttribute('role', 'alert'); el.onclick = function () { el.style.display = 'none'; }; document.body.appendChild(el); }
        el.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 8v5M12 16h.01"/></svg>';
        var sp = document.createElement('span'); sp.textContent = t; el.appendChild(sp);
        el.style.display = 'none'; void el.offsetWidth; el.style.display = 'flex';
        clearTimeout(toast._t); toast._t = setTimeout(function () { el.style.display = 'none'; }, 2800);
    }
    function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; }); }
    function waitFor(cond, cb, ms) { var t0 = Date.now(); (function tick() { var ok = false; try { ok = cond(); } catch (e) {} if (ok) { cb(); return; } if (Date.now() - t0 < (ms || 7000)) setTimeout(tick, 80); })(); }
    function initials(n) { return String(n || '').replace(/[„“"']/g, '').trim().split(/\s+/).map(function (w) { return w[0] || ''; }).join('').slice(0, 2).toUpperCase() || 'BC'; }
    function parseCall(attr) { if (!attr) return null; try { return JSON.parse(attr.slice(attr.indexOf('(') + 1, attr.lastIndexOf(')'))); } catch (e) { return null; } }

    /* ---------- მენიუს მდგომარეობა ---------- */
    function render() {
        var c = cust();
        document.body.classList.toggle('bc-page-card', st.page === 'card');
        document.querySelectorAll('#bc-side .bc-nv[data-bc]').forEach(function (b) {
            var p = b.getAttribute('data-bc');
            b.classList.toggle('on', !st.inBranch && (p === st.page || (p === 'sysgroup' && SYS.indexOf(st.page) > -1 && document.body.classList.contains('bc-col'))));
            b.classList.toggle('dim', !c && p !== 'customers' && p !== 'calendar' && p !== 'sysgroup');
        });
        var ctx = document.getElementById('bc-ctx');
        if (ctx) {
            ctx.style.display = c ? 'flex' : 'none';
            ctx.classList.toggle('on', st.page === 'card');
            if (c) {
                document.getElementById('bc-ctx-name').textContent = c.name || '—';
                var av = document.getElementById('bc-ctx-av'); av.textContent = '';
                if (c.image_url) { var im = document.createElement('img'); im.src = c.image_url; im.alt = ''; av.appendChild(im); } else av.textContent = initials(c.name);
            }
        }
        var bx = document.getElementById('bc-bctx'), sb = st.br;
        if (bx) {
            bx.style.display = (c && sb) ? 'flex' : 'none';
            bx.classList.toggle('on', !!st.inBranch);
            if (c && sb) {
                document.getElementById('bc-bctx-name').textContent = sb.name || '—';
                var bav = document.getElementById('bc-bctx-av'); bav.textContent = '';
                if (sb.image_url) { var bim = document.createElement('img'); bim.src = sb.image_url; bim.alt = ''; bav.appendChild(bim); } else bav.textContent = initials(sb.name);
            }
        }
        renderCrumbs();
        renderPins();
    }
    function renderCrumbs() {
        var el = document.getElementById('bc-crumbs'); if (!el) return;
        var c = cust(), b = branch(), items = [];
        if (st.page === 'calendar') items.push({ t: 'კალენდარი' });
        else {
            items.push({ t: 'მომხმარებლები', f: function () { bcGo('customers'); } });
            if (c && st.page !== 'customers') {
                items.push({ t: c.name || '—', f: function () { bcGo('card'); } });
                if (SYS.indexOf(st.page) > -1) items.push({ t: 'სისტემები და აგრეგატები' });
                if (st.page !== 'overview') items.push({ t: TITLES[st.page] || '', f: (TABS.indexOf(st.page) > -1 ? function () { bcGo(st.page); } : null) });
                if (st.inBranch && b) items.push({ t: b.name || '—', f: function () { viewBranchDashboard(b); } });
            }
        }
        el.textContent = '';
        items.forEach(function (it, i) {
            if (i) { var s = document.createElement('span'); s.className = 'sep'; s.textContent = '/'; el.appendChild(s); }
            var btn = document.createElement('button'); btn.type = 'button'; btn.textContent = it.t;
            if (i === items.length - 1) btn.className = 'last';
            if (it.f) btn.onclick = it.f; else btn.style.cursor = 'default';
            el.appendChild(btn);
        });
    }
    function setPage(p, inBranch) { st.page = p; st.inBranch = !!inBranch; render(); }

    /* ---------- ნავიგაცია: არსებულ ფუნქციებს იძახებს ---------- */
    window.bcGo = function (p) {
        if (p === 'customers') { showCustomers(); setPage('customers'); return; }
        if (p === 'calendar') { show('bc-calendar-view'); bcCalRender(); setPage('calendar'); return; }
        var c = cust();
        if (!c) { showCustomers(); setPage('customers'); toast('ჯერ აირჩიე მომხმარებელი'); return; }
        if (AGG.indexOf(p) > -1) { show('bc-agg-view'); setPage(p); bcAggLoad(p); return; }
        if (EMPTY.indexOf(p) > -1) {
            document.getElementById('bc-soon-title').textContent = TITLES[p] + ' · ' + (c.name || '');
            var sb0 = document.querySelector('#bc-soon-view .bc-soonbox'); if (sb0) sb0.style.display = 'none';
            show('bc-soon-view'); setPage(p); return;
        }
        var bv = document.getElementById('branch-view');
        if (!bv.classList.contains('active') || st.inBranch) backToCustomer();
        if (p === 'card') { setPage('card'); window.scrollTo(0, 0); return; }
        switchBranchTab(p, document.getElementById('tab-' + p));
        setPage(p);
    };
    window.bcClearCustomer = function () {
        try { if (window._nav) { window._nav.customer = null; window._nav.branch = null; } } catch (e) {}
        st.br = null;
        showCustomers(); setPage('customers');
    };
    window.bcOpenBranch = function () { if (st.br) viewBranchDashboard(st.br); };
    window.bcClearBranch = function () {
        st.br = null;
        try { if (window._nav) window._nav.branch = null; } catch (e) {}
        bcGo('branches');
    };
    window.bcToggleSys = function () {
        if (document.body.classList.contains('bc-col')) { bcToggleSide(); document.getElementById('bc-sys').classList.remove('bc-sys-closed'); return; }
        var s = document.getElementById('bc-sys'); s.classList.toggle('bc-sys-closed'); LS.set('bc_sys_closed', s.classList.contains('bc-sys-closed'));
    };
    window.bcToggleSide = function () {
        var col = document.body.classList.toggle('bc-col'); LS.set('bc_side_col', col);
        render();
    };
    window.bcGlobalSearch = function (q) {
        showCustomers(); setPage('customers');
        var i = document.getElementById('bc-cust-q'); if (i) { i.value = q; bcApplyCustomers(); }
    };

    /* არსებული ფუნქციების „მოსმენა“ — ისინი ისე მუშაობს, როგორც იყო, ჩვენ მხოლოდ მენიუს ვანახლებთ */
    function after(name, fn) {
        var orig = window[name]; if (typeof orig !== 'function') return;
        window[name] = function () { var r = orig.apply(this, arguments); try { fn.apply(null, arguments); } catch (e) {} return r; };
    }
    after('showCustomers', function () { if (st.page !== 'customers') setPage('customers'); });
    after('viewBranches', function (c) { if (st.br && (!c || st.br.customer_id !== c.id)) st.br = null; setPage('overview'); });
    after('backToCustomer', function () { setPage('overview'); });
    after('switchBranchTab', function (n) { if (TITLES[n]) setPage(n); });
    after('viewBranchDashboard', function (b) { if (b) st.br = b; setPage('branches', true); });
    after('viewAssets', function (b) { if (b) st.br = b; setPage('assets', true); });
    /* (5) ფილიალის სათაურის აკეცვისას ამინდი რჩება ხილული (KPI ზოლი იმალება, როგორც იყო) */
    after('toggleBdcDetails', function () { var w = document.getElementById('bdc-weather-strip'); if (w) w.style.display = ''; });

    function before(name, fn) {
        var orig = window[name]; if (typeof orig !== 'function') return;
        window[name] = function () { try { fn.apply(null, arguments); } catch (e) {} return orig.apply(this, arguments); };
    }

    /* აგრეგატების კატეგორიები: ჩამოსაშლელი სიები ერთდროულად მხოლოდ ერთი ღიაა */
    function closeCats(except) { document.querySelectorAll('#bdcp-assets .av-cat.open').forEach(function (x) { if (x !== except) x.classList.remove('open'); }); }

    /* (7) კატეგორიაზე დაჭერისას — ჯერ ამ კატეგორიის ყველა აგრეგატი ჩანს, ქვეტიპის არჩევამდე */
    var catSel = null;
    function clearCatSel() { catSel = null; document.querySelectorAll('#bdcp-assets .av-cat.bc-cat-on').forEach(function (x) { x.classList.remove('bc-cat-on'); }); }
    if (typeof window._avShowListPanel === 'function') {
        var origList = window._avShowListPanel;
        window._avShowListPanel = function () {
            if (!catSel || !window._av) return origList.apply(this, arguments);
            var all = window._av.branchAssets || [], ct = window._av.currentType, r;
            var sub = all.filter(function (a) { return catSel.types.indexOf(String(a.asset_type || '').toLowerCase()) > -1; });
            window._av.branchAssets = sub; window._av.currentType = 'ALL';
            try { r = origList.apply(this, arguments); } finally { window._av.branchAssets = all; window._av.currentType = ct; }
            var t = document.getElementById('av-list-title'), su = document.getElementById('av-list-sub'), g = document.getElementById('av-cards-grid');
            if (t) t.textContent = catSel.label;
            if (su) su.textContent = sub.length + ' აგრეგატი';
            if (g && !sub.length) { g.textContent = ''; var e = document.createElement('div'); e.className = 'av-empty'; e.textContent = catSel.label + ' — ჩანაწერები არ არის'; g.appendChild(e); }
            return r;
        };
    }
    after('avToggleCat', function (el) {
        closeCats(el);
        if (!el || !window._av) return;
        var types = Array.prototype.map.call(el.parentNode.querySelectorAll('.av-sub .av-item'), function (i) { return String(i.getAttribute('data-type') || '').toLowerCase(); });
        clearCatSel();
        catSel = { label: el.textContent.replace(/\s+/g, ' ').trim(), types: types };
        el.classList.add('bc-cat-on');
        document.querySelectorAll('#bdcp-assets .av-item.active').forEach(function (i) { i.classList.remove('active'); });
        window._av.currentAsset = null;
        window._avShowListPanel();
    });
    before('avSelectType', clearCatSel);
    before('injectAssetViewHTML', clearCatSel);
    after('avSelectType', function () { closeCats(null); });
    after('injectAssetViewHTML', function () { closeCats(null); });
    document.addEventListener('click', function (e) { if (!e.target.closest || !e.target.closest('#bdcp-assets .av-cat-wrap')) closeCats(null); });

    /* ---------- აპინვა: მომხმარებელი, ფილიალი, აგრეგატი, სერვისი (სულ მაქს. 5, ინახება ამ ბრაუზერში) ---------- */
    var STAR = '<svg viewBox="0 0 24 24" stroke-width="1.6" stroke-linejoin="round"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>';
    var TYPE_ICON = {
        customer: '<path d="M16 20v-2a4 4 0 0 0-8 0v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8"/>',
        branch: '<path d="M4 21V5l8-3 8 3v16M9 21v-4h6v4"/>',
        asset: '<path d="M21 8l-9-5-9 5 9 5 9-5zM3 8v8l9 5 9-5V8"/>',
        service: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>'
    };
    function pins() { return LS.get('bc_pins', []).map(function (p) { if (!p.type) p.type = 'customer'; return p; }); }
    function pkey(type, id) { return type + ':' + id; }
    function isPinned(type, id) { return pins().some(function (p) { return pkey(p.type, p.id) === pkey(type, id); }); }
    function afterPinChange(p, type) {
        LS.set('bc_pins', p); decorateAll(); renderPins(); bcApplyCustomers(); applyBranchOrder();
        if (type === 'branch') refreshBranchLists();
    }
    function removePin(type, id) { afterPinChange(pins().filter(function (x) { return pkey(x.type, x.id) !== pkey(type, id); }), type); }
    function togglePin(type, obj, name) {
        var p = pins();
        if (isPinned(type, obj.id)) p = p.filter(function (x) { return pkey(x.type, x.id) !== pkey(type, obj.id); });
        else {
            var rec = { type: type, id: obj.id, name: name, data: obj };
            var c = cust(); if (c) rec.cust = c;
            if ((type === 'asset' || type === 'service') && st.br && (!obj.branch_id || obj.branch_id === st.br.id)) rec.br = st.br;
            p.push(rec);
        }
        afterPinChange(p, type);
    }
    /* (1) აპინული ფილიალები სიის თავში — დალაგება ხდება მონაცემებზე, სიის დახატვამდე
       (ფილიალების გვერდიც და „მთავარი“-ს ფილიალების სიაც) */
    function pinSortBranches(d) {
        if (!Array.isArray(d)) return d;
        var a = [], r = [];
        d.forEach(function (b) { (b && isPinned('branch', b.id) ? a : r).push(b); });
        return a.concat(r);
    }
    var BR_SORTED = false;
    ['_renderBranches', '_renderOverviewBranchList'].forEach(function (n) {
        var o = window[n]; if (typeof o !== 'function') return;
        if (n === '_renderBranches') BR_SORTED = true;
        window[n] = function (d) { return o.call(this, pinSortBranches(d)); };
    });
    function visible(id) { var e = document.getElementById(id); return !!e && !e.classList.contains('hidden') && !!e.offsetParent; }
    function refreshBranchLists() {
        try { if (visible('panel-branches') && typeof _filterBranches === 'function' && document.getElementById('br-sort')) _filterBranches(); } catch (e) {}
        try { if (visible('panel-overview') && typeof _filterOverviewBranches === 'function') _filterOverviewBranches(); } catch (e) {}
    }
    /* (9) აპინულზე დაჭერა: ჯერ შესაბამისი მომხმარებელი და ფილიალი იხსნება, მერე თავად ჩანაწერი */
    function fetchOne(table, id) {
        return _supabase.from(table).select('*').eq('id', id).maybeSingle().then(function (r) { return (r && r.data) || null; }, function () { return null; });
    }
    function needBranch(x) {
        if (x.type === 'branch') return Promise.resolve(x.data);
        if (x.br) return Promise.resolve(x.br);
        var d = x.data || {}, tbl = { service: 'service_logs', asset: 'assets' }[x.type];
        /* ფილიალის სერვისების სიაში branch_id არ მოდის — ასეთ დროს ბაზიდან ვიგებთ */
        var getBid = d.branch_id ? Promise.resolve(d.branch_id) : (tbl && d.id ? fetchOne(tbl, d.id).then(function (r) { return r && r.branch_id; }) : Promise.resolve(null));
        return getBid.then(function (bid) {
            if (!bid) return null;
            if (st.br && st.br.id === bid) return st.br;
            return fetchOne('branches', bid);
        }).then(function (b) {
            if (b) { var p = pins(), ch = false; p.forEach(function (q) { if (q.type === x.type && q.id === x.id && !q.br) { q.br = b; ch = true; } }); if (ch) LS.set('bc_pins', p); }
            return b;
        });
    }
    function needCustomer(cid, x) {
        var c = cust();
        if (c && c.id === cid) return Promise.resolve(c);
        if (x.cust && x.cust.id === cid) return Promise.resolve(x.cust);
        return cid ? fetchOne('customers', cid) : Promise.resolve(null);
    }
    function bdcTabBtn(txt) { return Array.prototype.filter.call(document.querySelectorAll('#bdc-nav .bdc-tab'), function (t) { return t.textContent.indexOf(txt) > -1; })[0] || null; }
    function enterBranch(c, b) {
        var cc = cust();
        if (!cc || cc.id !== c.id) viewBranches(c);
        var bd = document.getElementById('branch-dashboard-view');
        if (!(bd && bd.classList.contains('active') && window._nav && window._nav.branch && window._nav.branch.id === b.id)) viewBranchDashboard(b);
        else { st.br = b; setPage('branches', true); }
    }
    window.bcOpenAssetIn = function (a, b, c) {
        enterBranch(c, b);
        if (window._av) window._av.branchAssets = [];
        switchBdcTab('assets', bdcTabBtn('აგრეგ'));
        waitFor(function () { return window._av && (window._av.branchAssets || []).some(function (q) { return q.id === a.id; }) && document.getElementById('av-detail-panel'); },
            function () { var fresh = window._av.branchAssets.filter(function (q) { return q.id === a.id; })[0] || a; avOpenAsset(fresh); });
    };
    function openPin(x) {
        if (x.type === 'customer') { viewBranches(x.data); return; }
        needBranch(x).then(function (b) {
            if (!b) { toast('ჩანაწერი ვერ მოიძებნა'); return null; }
            return needCustomer(b.customer_id || (x.cust && x.cust.id), x).then(function (c) {
                if (!c) { toast('ჩანაწერი ვერ მოიძებნა'); return; }
                if (x.type === 'branch') { enterBranch(c, b); return; }
                if (x.type === 'asset') { bcOpenAssetIn(x.data, b, c); return; }
                if (x.type === 'service') {
                    enterBranch(c, b);
                    switchBdcTab('service', bdcTabBtn('სერვ'));
                    setTimeout(function () { if (typeof activeAsset === 'undefined') window.activeAsset = null; editServiceLog(x.data); }, 150);
                }
            });
        });
    }
    function renderPins() {
        var box = document.getElementById('bc-pins'); if (!box) return;
        var p = pins(); box.textContent = '';
        document.getElementById('bc-pin-count').textContent = p.length ? String(p.length) : '';
        if (!p.length) { var e = document.createElement('div'); e.className = 'bc-pinempty'; e.textContent = '★ ღილაკით მონიშნე ბარათზე'; box.appendChild(e); return; }
        p.forEach(function (x) {
            var b = document.createElement('button'); b.className = 'bc-nv'; b.type = 'button';
            b.innerHTML = '<span class="bc-pintype"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (TYPE_ICON[x.type] || TYPE_ICON.customer) + '</svg></span>';
            var t = document.createElement('span'); t.className = 'bc-lbl'; t.style.cssText = 'overflow:hidden;text-overflow:ellipsis'; t.textContent = x.name; b.appendChild(t);
            var u = document.createElement('span'); u.className = 'bc-unpin bc-lbl'; u.setAttribute('role', 'button'); u.setAttribute('aria-label', 'აპინვის მოხსნა'); u.title = 'აპინვის მოხსნა'; u.textContent = '×';
            u.onclick = function (ev) { ev.stopPropagation(); removePin(x.type, x.id); };
            b.appendChild(u);
            b.onclick = function () { openPin(x); };
            box.appendChild(b);
        });
    }
    function paintStar(btn, on) { var svg = btn.querySelector('svg'); svg.style.fill = on ? '#F59E0B' : 'none'; svg.style.stroke = on ? '#F59E0B' : '#94A3B8'; }
    function addStar(host, cls, type, obj, name, beforeEl) {
        var b = host.querySelector(':scope > .bc-pin, :scope > .bc-pin-inline');
        if (!b) {
            b = document.createElement('button'); b.type = 'button'; b.className = cls; b.setAttribute('aria-label', 'აპინვა'); b.innerHTML = STAR;
            b.onclick = function (ev) { ev.stopPropagation(); togglePin(type, obj, name); };
            if (beforeEl) host.insertBefore(b, beforeEl); else host.appendChild(b);
        }
        paintStar(b, isPinned(type, obj.id));
    }
    /* (4, 6, 8) აპინული ყოველთვის სიის თავში; დანარჩენი — თავდაპირველი რიგით (აპინვის მოხსნისას თავის ადგილს უბრუნდება) */
    function pinFirst(box, items, type, dataOf) {
        if (!box || items.length < 2) return;
        items.forEach(function (el, i) { if (el._bcIdx === undefined) el._bcIdx = i; });
        var want = items.slice().sort(function (a, b) {
            var da = dataOf(a), db = dataOf(b);
            var pa = da && isPinned(type, da.id) ? 1 : 0, pb = db && isPinned(type, db.id) ? 1 : 0;
            return (pb - pa) || (a._bcIdx - b._bcIdx);
        });
        if (want.some(function (el, i) { return el !== items[i]; })) want.forEach(function (el) { box.appendChild(el); });
    }
    function cardData(card) { if (card._bc === undefined) card._bc = parseCall(card.getAttribute('onclick')); return card._bc; }
    function decorateAll() {
        var cl = document.getElementById('customers-list');
        if (cl) Array.prototype.forEach.call(cl.children, function (card) { var c = cardData(card); if (c) addStar(card, 'bc-pin', 'customer', c, c.name || '—'); });
        var bl = document.getElementById('branches-list');
        if (bl) Array.prototype.forEach.call(bl.children, function (card) {
            var b = cardData(card); if (!b) return;
            var ed = card.querySelector('button[onclick*="openBranchModal"]');
            if (ed && ed.parentNode) addStar(ed.parentNode, 'bc-pin-inline', 'branch', b, b.name || '—', ed);
            else addStar(card, 'bc-pin', 'branch', b, b.name || '—');
        });
        document.querySelectorAll('.av-card').forEach(function (card) {
            var a = cardData(card), act = card.querySelector('.av-card-actions');
            if (a && act) addStar(act, 'bc-pin-inline', 'asset', a, a.name || 'აგრეგატი');
        });
        var grid = document.getElementById('av-cards-grid');
        if (grid) pinFirst(grid, Array.prototype.filter.call(grid.children, function (x) { return x.classList.contains('av-card') && cardData(x); }), 'asset', cardData);
        var seen = [];
        document.querySelectorAll('td[onclick^="_openSvcRow("]').forEach(function (td) {
            var tr = td.parentElement; if (!tr || seen.indexOf(tr) > -1) return; seen.push(tr);
            if (tr._bcS === undefined) tr._bcS = parseCall(td.getAttribute('onclick'));
            var sv = tr._bcS; if (!sv || !tr.lastElementChild) return;
            var nm = (sv.service_type || 'სერვისი') + ' · ' + (sv.service_date ? new Date(sv.service_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : '') + (sv._assetName ? ' · ' + sv._assetName : '');
            addStar(tr.lastElementChild, 'bc-pin-inline', 'service', sv, nm);
        });
        var bodies = [];
        seen.forEach(function (tr) { if (bodies.indexOf(tr.parentNode) < 0) bodies.push(tr.parentNode); });
        bodies.forEach(function (tb) { pinFirst(tb, Array.prototype.filter.call(tb.children, function (tr) { return tr._bcS; }), 'service', function (tr) { return tr._bcS; }); });
    }

    /* ---------- მომხმარებლები: ძებნა, ფილტრი, სორტირება, ხედი ---------- */
    var obsC = null, obsB = null;
    window.bcApplyCustomers = function () {
        var list = document.getElementById('customers-list'); if (!list) return;
        if (obsC) obsC.disconnect();
        decorateAll();
        var q = (document.getElementById('bc-cust-q').value || '').toLowerCase().trim();
        var f = document.getElementById('bc-cust-filter').value;
        var so = document.getElementById('bc-cust-sort').value;
        var cards = Array.prototype.slice.call(list.children).filter(function (x) { return cardData(x); });
        var shown = 0;
        cards.forEach(function (card) {
            var c = cardData(card);
            var text = Object.keys(c).map(function (k) { return typeof c[k] === 'string' && k.indexOf('url') < 0 ? c[k] : ''; }).join(' ').toLowerCase();
            var ok = (!q || text.indexOf(q) > -1) && (f === 'all' || (f === 'pinned' ? isPinned('customer', c.id) : c.customer_type === f));
            card.style.display = ok ? '' : 'none'; if (ok) shown++;
        });
        var sorted = cards.slice().sort(function (a, b) {
            var x = cardData(a), y = cardData(b);
            if (so === 'name_desc') return String(y.name || '').localeCompare(String(x.name || ''), 'ka');
            if (so === 'new') return String(y.created_at || '').localeCompare(String(x.created_at || ''));
            if (so === 'old') return String(x.created_at || '').localeCompare(String(y.created_at || ''));
            return String(x.name || '').localeCompare(String(y.name || ''), 'ka');
        });
        if (sorted.some(function (c, i) { return c !== cards[i]; })) sorted.forEach(function (card) { list.appendChild(card); });
        var cnt = document.getElementById('bc-cust-count'); if (cnt) cnt.textContent = cards.length ? shown + '/' + cards.length : '';
        if (obsC) obsC.observe(list, { childList: true });
    };
    /* ფილიალები: აპინული ფილიალები სიის დასაწყისში */
    function applyBranchOrder() {
        var list = document.getElementById('branches-list'); if (!list) return;
        if (obsB) obsB.disconnect();
        decorateAll();
        if (!BR_SORTED) pinFirst(list, Array.prototype.slice.call(list.children).filter(function (x) { return cardData(x); }), 'branch', cardData);
        if (obsB) obsB.observe(list, { childList: true });
    }
    window.bcCustView = function (v) {
        var list = document.getElementById('customers-list'); if (list) list.classList.toggle('bc-rows', v === 'rows');
        document.getElementById('bc-cust-cards').classList.toggle('on', v !== 'rows');
        document.getElementById('bc-cust-rows').classList.toggle('on', v === 'rows');
        LS.set('bc_cust_view', v);
    };
    window.bcBranchView = function (v) {
        var list = document.getElementById('branches-list'); if (list) list.classList.toggle('bc-grid', v === 'grid');
        document.getElementById('bc-br-grid').classList.toggle('on', v === 'grid');
        document.getElementById('bc-br-rows').classList.toggle('on', v !== 'grid');
        LS.set('bc_br_view', v);
    };

    /* ---------- (2) მომხმარებლის გაერთიანებული გვერდები: ყველა ფილიალის მონაცემი ერთად ---------- */
    var KIND = { systems: 'system', nodes: 'node', components: 'component' };
    var agg = { p: null, seq: 0, branches: [], rows: [], extra: null };
    function fmtDate(d) { return d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'; }
    function stBadge(sv) {
        var m = { Operational: ['ok', 'OK'], Maintenance_Required: ['mt', 'Maint.'], Down: ['dn', 'Down'] }[sv];
        return '<span class="bc-st ' + (m ? m[0] : '') + '">' + esc(m ? m[1] : (sv || '—')) + '</span>';
    }
    function aggNote(t) { var n = document.getElementById('bc-agg-note'); n.textContent = t || ''; n.style.display = t ? 'block' : 'none'; }
    function aggBody(html) { document.getElementById('bc-agg-body').innerHTML = html; }
    window.bcAggLoad = function (p) {
        var c = cust(); if (!c) return;
        var my = ++agg.seq; agg.p = p; agg.rows = []; agg.extra = null;
        document.getElementById('bc-agg-title').textContent = TITLES[p] + ' · ' + (c.name || '');
        document.getElementById('bc-agg-count').textContent = '';
        document.getElementById('bc-agg-q').value = '';
        aggNote(''); aggBody('<div class="bc-agg-empty">იტვირთება…</div>');
        _supabase.from('branches').select('*').eq('customer_id', c.id).order('name').then(function (rb) {
            if (my !== agg.seq) return;
            agg.branches = (rb && rb.data) || [];
            var sel = document.getElementById('bc-agg-branch'), keep = sel.value;
            sel.innerHTML = '<option value="">ყველა ფილიალი</option>' + agg.branches.map(function (b) { return '<option value="' + esc(b.id) + '">' + esc(b.name) + '</option>'; }).join('');
            sel.value = agg.branches.some(function (b) { return b.id === keep; }) ? keep : '';
            var ids = agg.branches.map(function (b) { return b.id; });
            if (!ids.length) { aggBody('<div class="bc-agg-empty">ამ მომხმარებელს ფილიალი არ აქვს</div>'); return; }
            var qa = _supabase.from('assets').select('*').in('branch_id', ids).order('name');
            if (p === 'analytics') {
                return Promise.all([qa, _supabase.from('service_logs').select('id,branch_id,service_date,service_type').in('branch_id', ids)]).then(function (r) {
                    if (my !== agg.seq) return;
                    agg.rows = (r[0] && r[0].data) || []; agg.extra = (r[1] && r[1].data) || [];
                    bcAggRender();
                });
            }
            return qa.then(function (ra) {
                if (my !== agg.seq) return;
                if (ra && ra.error) { aggBody('<div class="bc-agg-empty">შეცდომა: ' + esc(ra.error.message) + '</div>'); return; }
                var all = (ra && ra.data) || [];
                if (KIND[p]) {
                    var hasKind = all.some(function (a) { return Object.prototype.hasOwnProperty.call(a, 'kind'); });
                    if (all.length && !hasKind) aggNote('ბაზაში ჯერ არ არის ველი, რომელიც ჩანაწერს „' + TITLES[p] + '“-ად მონიშნავს (assets.kind). იერარქიის ცვლილების შემდეგ აქ ავტომატურად გამოჩნდება ამ მომხმარებლის ყველა ფილიალის ' + TITLES[p] + '.');
                    agg.rows = all.filter(function (a) { return a.kind === KIND[p]; });
                    return bcAggRender();
                }
                if (p === 'other') { agg.rows = all.filter(function (a) { return a.asset_type === 'Other'; }); return bcAggRender(); }
                if (p === 'iot') {
                    agg.rows = all.filter(function (a) { return a.asset_type === 'Generator'; });
                    aggNote('IoT-ზე ამჟამად მიერთებულია გენერატორები — აქ ჩანს ამ მომხმარებლის ყველა ფილიალის გენერატორი და მისი ბოლო მდგომარეობა.');
                    var gid = agg.rows.map(function (a) { return a.id; });
                    if (!gid.length) return bcAggRender();
                    return _supabase.from('generator_status').select('*').in('asset_id', gid).then(function (rs) {
                        if (my !== agg.seq) return;
                        var m = {}; ((rs && rs.data) || []).forEach(function (x) { m[x.asset_id] = x; });
                        agg.extra = m; bcAggRender();
                    }, function () { bcAggRender(); });
                }
            });
        }, function () { aggBody('<div class="bc-agg-empty">ჩატვირთვა ვერ მოხერხდა</div>'); });
    };
    function brOf(id) { return agg.branches.filter(function (b) { return b.id === id; })[0] || null; }
    window.bcAggOpen = function (i) {
        var r = agg.view && agg.view[i]; if (!r) return;
        var c = cust(), b = brOf(agg.p === 'analytics' ? r.id : r.branch_id); if (!c || !b) return;
        if (agg.p === 'analytics') { viewBranchDashboard(b); return; }
        if (agg.p === 'iot') { enterBranch(c, b); switchBdcTab('iot', bdcTabBtn('IoT')); return; }
        bcOpenAssetIn(r, b, c);
    };
    window.bcAggRender = function () {
        var p = agg.p; if (!p) return;
        var bf = document.getElementById('bc-agg-branch').value, q = (document.getElementById('bc-agg-q').value || '').toLowerCase().trim();
        var cnt = document.getElementById('bc-agg-count');
        if (p === 'analytics') {
            var list = agg.branches.filter(function (b) { return (!bf || b.id === bf) && (!q || String(b.name || '').toLowerCase().indexOf(q) > -1); });
            var since = Date.now() - 90 * 86400000, T = { n: 0, ok: 0, mt: 0, dn: 0, s: 0, s90: 0 };
            var rows = list.map(function (b) {
                var a = agg.rows.filter(function (x) { return x.branch_id === b.id; }), sv = (agg.extra || []).filter(function (x) { return x.branch_id === b.id; });
                var r = { b: b, n: a.length, ok: a.filter(function (x) { return x.status === 'Operational'; }).length, mt: a.filter(function (x) { return x.status === 'Maintenance_Required'; }).length, dn: a.filter(function (x) { return x.status === 'Down'; }).length,
                    s: sv.length, s90: sv.filter(function (x) { return new Date(x.service_date).getTime() >= since; }).length,
                    last: sv.reduce(function (m, x) { return !m || x.service_date > m ? x.service_date : m; }, null) };
                ['n', 'ok', 'mt', 'dn', 's', 's90'].forEach(function (k) { T[k] += r[k]; });
                return r;
            });
            agg.view = list; cnt.textContent = list.length + ' ფილიალი';
            var k = '<div class="bc-agg-kpis"><div><b>' + T.n + '</b><span>აგრეგატი</span></div><div><b style="color:#166534">' + T.ok + '</b><span>მუშა (OK)</span></div><div><b style="color:#92400E">' + T.mt + '</b><span>მოვლა სჭირდება</span></div><div><b style="color:#991B1B">' + T.dn + '</b><span>გაჩერებული</span></div><div><b>' + T.s + '</b><span>სერვისი სულ</span></div><div><b>' + T.s90 + '</b><span>სერვისი · ბოლო 90 დღე</span></div></div>';
            if (!rows.length) { aggBody(k + '<div class="bc-agg-empty">ჩანაწერები არ არის</div>'); return; }
            aggBody(k + '<table><thead><tr><th>ფილიალი</th><th class="num">აგრეგატი</th><th class="num">OK</th><th class="num">Maint.</th><th class="num">Down</th><th class="num">სერვისი სულ</th><th class="num">ბოლო 90 დღე</th><th>ბოლო სერვისი</th></tr></thead><tbody>' +
                rows.map(function (r, i) { return '<tr onclick="bcAggOpen(' + i + ')"><td>' + esc(r.b.name) + '</td><td class="num">' + r.n + '</td><td class="num">' + r.ok + '</td><td class="num">' + r.mt + '</td><td class="num">' + r.dn + '</td><td class="num">' + r.s + '</td><td class="num">' + r.s90 + '</td><td>' + fmtDate(r.last) + '</td></tr>'; }).join('') +
                '</tbody><tfoot><tr><td>სულ</td><td class="num">' + T.n + '</td><td class="num">' + T.ok + '</td><td class="num">' + T.mt + '</td><td class="num">' + T.dn + '</td><td class="num">' + T.s + '</td><td class="num">' + T.s90 + '</td><td></td></tr></tfoot></table>');
            return;
        }
        var view = agg.rows.filter(function (a) {
            if (bf && a.branch_id !== bf) return false;
            if (!q) return true;
            var b = brOf(a.branch_id);
            return [a.name, a.asset_type, a.brand, a.model, a.tag_number, b && b.name].join(' ').toLowerCase().indexOf(q) > -1;
        }).sort(function (x, y) { var bx = (brOf(x.branch_id) || {}).name || '', by = (brOf(y.branch_id) || {}).name || ''; return bx.localeCompare(by, 'ka') || String(x.name || '').localeCompare(String(y.name || ''), 'ka'); });
        agg.view = view; cnt.textContent = view.length ? view.length + '' : '';
        if (!view.length) { aggBody('<div class="bc-agg-empty">' + esc(TITLES[p]) + ' — ჩანაწერები არ არის' + (agg.rows.length ? ' (ფილტრით)' : '') + '</div>'); return; }
        if (p === 'iot') {
            var m = agg.extra || {};
            aggBody('<table><thead><tr><th>გენერატორი</th><th>ფილიალი</th><th>მდგომარეობა</th><th class="num">საწვავი</th><th class="num">აკუმულატორი</th><th>რეჟიმი</th><th>განახლდა</th></tr></thead><tbody>' +
                view.map(function (a, i) { var x = m[a.id] || {}; return '<tr onclick="bcAggOpen(' + i + ')"><td>' + esc(a.name) + '</td><td>' + esc((brOf(a.branch_id) || {}).name || '—') + '</td><td>' + esc(x.op_status || '—') + '</td><td class="num">' + (x.fuel_pct != null ? esc(x.fuel_pct) + '%' : '—') + '</td><td class="num">' + (x.battery_v != null ? esc(x.battery_v) + ' V' : '—') + '</td><td>' + esc(x.unit_mode || '—') + '</td><td>' + (x.updated_at ? esc(new Date(x.updated_at).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })) : '—') + '</td></tr>'; }).join('') + '</tbody></table>');
            return;
        }
        aggBody('<table><thead><tr><th>სახელი</th><th>ტიპი</th><th>ფილიალი</th><th>ბრენდი / მოდელი</th><th>TAG</th><th>სტატუსი</th><th>ბოლო სერვისი</th></tr></thead><tbody>' +
            view.map(function (a, i) { return '<tr onclick="bcAggOpen(' + i + ')"><td>' + esc(a.name || '—') + '</td><td>' + esc(a.asset_type || '—') + '</td><td>' + esc((brOf(a.branch_id) || {}).name || '—') + '</td><td>' + esc([a.brand, a.model].filter(Boolean).join(' · ') || '—') + '</td><td>' + esc(a.tag_number || '—') + '</td><td>' + stBadge(a.status) + '</td><td>' + fmtDate(a.last_service_date) + '</td></tr>'; }).join('') + '</tbody></table>');
    };

    /* ---------- (4) ძებნა ყველგან: მომხმარებლები, ფილიალები, აგრეგატები, სერვისები ---------- */
    var srch = { t: null, seq: 0, items: [], on: -1 };
    function sClose() { var b = document.getElementById('bc-sres'); if (b) b.style.display = 'none'; srch.items = []; srch.on = -1; }
    function sClean(q) { return String(q || '').replace(/[%*,()"'\\:]/g, ' ').replace(/\s+/g, ' ').trim(); }
    window.bcSearchInput = function (v) { clearTimeout(srch.t); srch.t = setTimeout(function () { sRun(v); }, 250); };
    window.bcSearchKey = function (e) {
        var n = srch.items.length;
        if (e.key === 'Escape') { sClose(); return; }
        if (e.key === 'ArrowDown' && n) { e.preventDefault(); srch.on = (srch.on + 1) % n; sMark(); return; }
        if (e.key === 'ArrowUp' && n) { e.preventDefault(); srch.on = (srch.on - 1 + n) % n; sMark(); return; }
        if (e.key === 'Enter') { e.preventDefault(); if (n) sPick(srch.on > -1 ? srch.on : 0); else { clearTimeout(srch.t); sRun(e.target.value); } }
    };
    function sMark() { document.querySelectorAll('#bc-sres .bc-sres-i').forEach(function (el, i) { el.classList.toggle('on', i === srch.on); if (i === srch.on) el.scrollIntoView({ block: 'nearest' }); }); }
    function sPick(i) {
        var x = srch.items[i]; if (!x) return;
        sClose(); var inp = document.getElementById('bc-global-search'); if (inp) inp.blur();
        openPin(x);
    }
    window.bcSearchPick = sPick;
    function sRun(raw) {
        var q = sClean(raw), box = document.getElementById('bc-sres');
        if (!box) return;
        if (q.length < 2) { sClose(); return; }
        var my = ++srch.seq, like = '%' + q + '%', w = '*' + q + '*';
        box.innerHTML = '<div class="bc-sres-none">იძებნება…</div>'; box.style.display = 'block';
        var R = function (pr) { return pr.then(function (r) { return (r && r.data) || []; }, function () { return []; }); };
        Promise.all([
            R(_supabase.from('customers').select('*').ilike('name', like).limit(6)),
            R(_supabase.from('branches').select('*').or('name.ilike.' + w + ',address.ilike.' + w).limit(8)),
            R(_supabase.from('assets').select('*').or('name.ilike.' + w + ',tag_number.ilike.' + w + ',brand.ilike.' + w + ',model.ilike.' + w).limit(8)),
            R(_supabase.from('service_logs').select('id,service_date,service_type,technician_name,job_description,asset_id,branch_id').or('technician_name.ilike.' + w + ',job_description.ilike.' + w + ',service_type.ilike.' + w).order('service_date', { ascending: false }).limit(6))
        ]).then(function (res) {
            if (my !== srch.seq) return;
            var cs = res[0], bs = res[1], as = res[2], ss = res[3];
            var bIds = [], cIds = [], aIds = [];
            as.concat(ss).forEach(function (x) { if (x.branch_id && bIds.indexOf(x.branch_id) < 0) bIds.push(x.branch_id); });
            ss.forEach(function (x) { if (x.asset_id && aIds.indexOf(x.asset_id) < 0) aIds.push(x.asset_id); });
            return Promise.all([
                bIds.length ? R(_supabase.from('branches').select('id,name,customer_id').in('id', bIds)) : [],
                aIds.length ? R(_supabase.from('assets').select('id,name').in('id', aIds)) : []
            ]).then(function (r2) {
                var bm = {}, am = {};
                bs.concat(r2[0]).forEach(function (b) { bm[b.id] = b; if (b.customer_id && cIds.indexOf(b.customer_id) < 0) cIds.push(b.customer_id); });
                r2[1].forEach(function (a) { am[a.id] = a.name; });
                return (cIds.length ? R(_supabase.from('customers').select('id,name').in('id', cIds)) : Promise.resolve([])).then(function (cl) {
                    if (my !== srch.seq) return;
                    var cm = {}; cl.concat(cs).forEach(function (c) { cm[c.id] = c.name; });
                    var cur = cust() && cust().id;
                    var cOf = function (b) { return b && b.customer_id; };
                    var mine = function (list, f) { return list.slice().sort(function (x, y) { return (f(y) === cur ? 1 : 0) - (f(x) === cur ? 1 : 0); }); };
                    var groups = [
                        ['მომხმარებლები', 'customer', mine(cs, function (c) { return c.id; }).map(function (c) { return { type: 'customer', id: c.id, data: c, t: c.name, s: c.tax_id || '' }; })],
                        ['ფილიალები', 'branch', mine(bs, cOf).map(function (b) { return { type: 'branch', id: b.id, data: b, t: b.name, s: [cm[b.customer_id], b.address].filter(Boolean).join(' · ') }; })],
                        ['აგრეგატები', 'asset', mine(as, function (a) { return cOf(bm[a.branch_id]); }).map(function (a) { var b = bm[a.branch_id]; return { type: 'asset', id: a.id, data: a, t: a.name || '—', s: [a.asset_type, b && cm[b.customer_id], b && b.name].filter(Boolean).join(' · ') }; })],
                        ['სერვისები', 'service', mine(ss, function (x) { return cOf(bm[x.branch_id]); }).map(function (x) { var b = bm[x.branch_id]; x._assetName = am[x.asset_id] || ''; x._branchName = (b && b.name) || ''; return { type: 'service', id: x.id, data: x, t: (x.service_type || 'სერვისი') + ' · ' + (x.service_date ? new Date(x.service_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '') + (x._assetName ? ' · ' + x._assetName : ''), s: [b && cm[b.customer_id], b && b.name, x.technician_name].filter(Boolean).join(' · ') }; })]
                    ];
                    srch.items = []; srch.on = -1;
                    var html = '';
                    groups.forEach(function (g) {
                        if (!g[2].length) return;
                        html += '<div class="bc-sres-h">' + g[0] + '</div>';
                        g[2].forEach(function (it) {
                            var i = srch.items.push(it) - 1;
                            html += '<button type="button" class="bc-sres-i" onmousedown="event.preventDefault()" onclick="bcSearchPick(' + i + ')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + TYPE_ICON[g[1]] + '</svg><div style="min-width:0"><div class="bc-sres-t">' + esc(it.t) + '</div>' + (it.s ? '<div class="bc-sres-s">' + esc(it.s) + '</div>' : '') + '</div></button>';
                        });
                    });
                    box.innerHTML = html || '<div class="bc-sres-none">„' + esc(q) + '“ — ვერაფერი მოიძებნა</div>';
                    box.style.display = 'block';
                });
            });
        });
    }
    document.addEventListener('click', function (e) { if (!e.target.closest || !e.target.closest('.bc-search-wrap')) sClose(); });

    /* ---------- კალენდარი (ჯერ მხოლოდ თვის ბადე) ---------- */
    var calD = new Date(); calD.setDate(1);
    var MONTHS = ['იანვარი', 'თებერვალი', 'მარტი', 'აპრილი', 'მაისი', 'ივნისი', 'ივლისი', 'აგვისტო', 'სექტემბერი', 'ოქტომბერი', 'ნოემბერი', 'დეკემბერი'];
    window.bcCalMove = function (d) { if (d === 0) { calD = new Date(); calD.setDate(1); } else calD.setMonth(calD.getMonth() + d); bcCalRender(); };
    window.bcCalRender = function () {
        var g = document.getElementById('bc-cal-grid'); if (!g) return;
        document.getElementById('bc-cal-title').textContent = 'კალენდარი · ' + MONTHS[calD.getMonth()] + ' ' + calD.getFullYear();
        var y = calD.getFullYear(), m = calD.getMonth(), off = (new Date(y, m, 1).getDay() + 6) % 7, days = new Date(y, m + 1, 0).getDate();
        var t = new Date(), cells = Math.ceil((off + days) / 7) * 7; g.textContent = '';
        for (var i = 0; i < cells; i++) {
            var n = i - off + 1, d = document.createElement('div'), s = document.createElement('span');
            if (n < 1 || n > days) { d.className = 'out'; s.textContent = new Date(y, m, n).getDate(); }
            else { s.textContent = n; if (n === t.getDate() && m === t.getMonth() && y === t.getFullYear()) d.className = 'today'; }
            d.appendChild(s); g.appendChild(d);
        }
    };

    /* ---------- გაშვება ---------- */
    function init() {
        if (LS.get('bc_side_col', window.innerWidth < 900)) document.body.classList.add('bc-col');
        if (LS.get('bc_sys_closed', false)) document.getElementById('bc-sys').classList.add('bc-sys-closed');
        bcCustView(LS.get('bc_cust_view', 'cards'));
        bcBranchView(LS.get('bc_br_view', 'rows'));
        var cl = document.getElementById('customers-list'), bl = document.getElementById('branches-list');
        if (window.MutationObserver) {
            if (cl) { obsC = new MutationObserver(function () { bcApplyCustomers(); }); obsC.observe(cl, { childList: true }); }
            if (bl) { obsB = new MutationObserver(function () { applyBranchOrder(); }); obsB.observe(bl, { childList: true }); }
            var pend = false;
            new MutationObserver(function () { if (pend) return; pend = true; requestAnimationFrame(function () { pend = false; decorateAll(); }); }).observe(document.body, { childList: true, subtree: true });
        }
        if (cl && cl.children.length) bcApplyCustomers();
        if (bl && bl.children.length) applyBranchOrder();
        if (window.lucide && lucide.createIcons) lucide.createIcons();
        render();
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();