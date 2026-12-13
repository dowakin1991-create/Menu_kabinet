const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');

test('both pages allow system zoom and load final accessible layout overrides',()=>{
  for(const page of ['index.html','admin.html']){
    const html=fs.readFileSync(path.join(root,page),'utf8');
    assert.match(html,/name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"/);
    assert.doesNotMatch(html,/maximum-scale=1|user-scalable=no/);
    assert.match(html,/accessible-layout\.css\?v=20261211\.1/);
    assert(html.indexOf('accessible-layout.css')>html.indexOf('desktop-stability.css'));
    assert.match(html,/id="push-toggle"/);
  }
});

test('admin edit and tools controls share one responsive row',()=>{
  const html=fs.readFileSync(path.join(root,'admin.html'),'utf8');
  const start=html.indexOf('class="admin-schedule-actions"');
  const edit=html.indexOf('class="schedule-edit-toolbar"',start);
  const tools=html.indexOf('class="admin-tools-panel"',start);
  const end=html.indexOf('</div>\n\n    <div class="table-wrapper">',start);
  assert(start>=0 && edit>start && tools>edit && end>tools);
  const css=fs.readFileSync(path.join(root,'accessible-layout.css'),'utf8');
  assert.match(css,/\.admin-schedule-actions\s*\{\s*display:\s*grid/);
  assert.match(css,/grid-template-columns:\s*minmax\(0,\s*1fr\)\s+minmax\(0,\s*1fr\)/);
});

test('notification panel opens as an overlay without changing profile-row width',()=>{
  const css=fs.readFileSync(path.join(root,'accessible-layout.css'),'utf8');
  assert.match(css,/#push-panel\[open\][\s\S]*?flex:\s*0 0 clamp\(58px, 16vw, 72px\) !important/);
  assert.match(css,/\.push-popover-content\s*\{[\s\S]*?position:\s*absolute/);
  assert.match(css,/z-index:\s*20000/);
  assert.match(css,/align-items:\s*stretch !important/);
});

test('duty emoji are reduced and motion respects high-refresh displays and reduced-motion preference',()=>{
  const css=fs.readFileSync(path.join(root,'accessible-layout.css'),'utf8');
  assert.match(css,/schedule-duty-icon[\s\S]*?font-size:\s*clamp\(13px, 3\.8vw, 16px\) !important/);
  assert.match(css,/@media \(prefers-reduced-motion: no-preference\)/);
  assert.match(css,/transition: transform 120ms ease, opacity 120ms ease/);
  assert.match(css,/@media \(prefers-reduced-motion: reduce\)/);
});

test('AAA interaction layer standardizes shared controls on both pages',()=>{
  for(const page of ['index.html','admin.html']){
    const html=fs.readFileSync(path.join(root,page),'utf8');
    assert.match(html,/aaa-interactions\.css\?v=20261213\.account-actions1/);
    assert(html.indexOf('aaa-interactions.css')>html.indexOf('accessible-layout.css'));
  }
  const css=fs.readFileSync(path.join(root,'aaa-interactions.css'),'utf8');
  assert(css.includes('button:focus-visible'));
  assert(css.includes('button:disabled'));
  assert(css.includes('button[aria-busy="true"]'));
  assert(css.includes('@media (prefers-reduced-motion: reduce)'));
  assert(css.includes('background-color 150ms'));
});

test('admin schedule tools open as an anchored overlay instead of expanding the schedule row',()=>{
  const css=fs.readFileSync(path.join(root,'aaa-interactions.css'),'utf8');
  assert(css.includes('.admin-tools-panel[open] .admin-controls'));
  assert(css.includes('position: absolute !important'));
  assert(css.includes('z-index: 20000 !important'));
  assert(css.includes('grid-column: auto !important'));
});


test('account, notification and admin tool disclosures share floating overlay behavior',()=>{
  const css=fs.readFileSync(path.join(root,'aaa-interactions.css'),'utf8');
  for(const selector of ['details.account-panel:not(.auth-gate)','details.push-panel','details.admin-tools-panel']){
    assert(css.includes(selector));
  }
  assert(css.includes('z-index: 30001 !important'));
  assert(css.includes('max-height: min(72vh, 620px) !important'));
  assert(css.includes('flex: 0 0 58px !important'));
});

test('duty symbols and banquet/cleaning labels receive compact optical alignment',()=>{
  const interaction=fs.readFileSync(path.join(root,'aaa-interactions.css'),'utf8');
  const labels=fs.readFileSync(path.join(root,'event-labels.css'),'utf8');
  assert(interaction.includes('font-size: 15px !important'));
  assert(labels.includes('transform: translateY(-3px)'));
  assert(labels.includes('top: -1px'));
});


test('admin edit and tools triggers use the same card geometry and visual tokens',()=>{
  const css=fs.readFileSync(path.join(root,'aaa-interactions.css'),'utf8');
  const shared=css.slice(css.indexOf('/* Match the two schedule actions'),css.indexOf('/* The notification bell'));
  assert.match(shared,/\.schedule-edit-toolbar button,[\s\S]*?\.admin-tools-panel > summary/);
  assert.match(shared,/min-height: 58px !important/);
  assert.match(shared,/border-radius: 18px !important/);
  assert.match(shared,/background: var\(--bg-card\) !important/);
  assert.match(shared,/color: var\(--text-main\) !important/);
  assert.match(shared,/box-shadow:/);
});

test('viewer notification bell fills and centers within the account card height',()=>{
  const css=fs.readFileSync(path.join(root,'aaa-interactions.css'),'utf8');
  const aligned=css.slice(css.indexOf('/* The notification bell must occupy'));
  assert.match(aligned,/\.profile-push-row\s*\{\s*align-items: stretch !important/);
  assert.match(aligned,/#push-panel > summary\s*\{[\s\S]*?align-items: center !important/);
  assert.match(aligned,/#push-panel > summary\s*\{[\s\S]*?height: 100% !important/);
  assert.match(aligned,/#push-panel:not\(\[open\]\)\s*\{\s*min-height: 72px !important/);
});


test('viewer has no bell trigger; notification toggle is inside the signed-in account menu',()=>{
  const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
  assert.doesNotMatch(html,/id="push-bell"|id="push-bell-icon"|🔕|🔔/);
  const account=html.slice(html.indexOf('id="account-signed"'),html.indexOf('</details>',html.indexOf('id="account-signed"')));
  assert(account.includes('id="request-admin"'));
  assert(account.includes('id="push-panel"'));
  assert(account.includes('id="push-toggle"'));
  assert(account.includes('id="worker-logout"'));
  assert(html.includes('id="push-status-dot"'));
  const css=fs.readFileSync(path.join(root,'aaa-interactions.css'),'utf8');
  assert.match(css,/\.push-status-dot\[data-state="on"\]\s*\{\s*background:\s*#20ad68/);
  assert.match(css,/#worker-logout\s*\{[\s\S]*?color:\s*#d64545/);
});

test('admin tools use a compact centered dialog with a close control',()=>{
  const html=fs.readFileSync(path.join(root,'admin.html'),'utf8');
  assert(html.includes('id="admin-tools-panel"'));
  assert(html.includes('id="admin-tools-close"'));
  assert.match(html,/role="dialog" aria-modal="true" aria-label="Інструменти графіка"/);
  assert.match(html,/id="schedule-edit-save"[^>]*>💾/);
  assert.match(html,/id="schedule-edit-cancel"[^>]*>↩️/);
  const css=fs.readFileSync(path.join(root,'aaa-interactions.css'),'utf8');
  assert.match(css,/admin-tools-panel\[open\] \.admin-controls\s*\{[\s\S]*?position: fixed !important/);
  const compact=css.slice(css.lastIndexOf('/* Compact centered dialog:'));
  assert.match(compact,/height: auto !important/);
  assert(compact.includes('max-height: min(76dvh, 540px) !important'));
  assert(!compact.includes('height: min(52vh'));
  assert.match(css,/\.admin-tools-close\s*\{[\s\S]*?position: absolute/);
  assert.match(css,/#schedule-edit-save,[\s\S]*?#schedule-edit-cancel\s*\{[\s\S]*?flex: 0 0 46px !important/);
});


test('account menu actions match the 46px admin button and keep concise labels',()=>{
  const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
  assert(html.includes('<strong>Стати адміністратором</strong>'));
  assert(html.includes('<span id="push-toggle-title" class="push-toggle-label">Сповіщення</span>'));
  assert(!html.includes('id="push-toggle-help"'));
  const css=fs.readFileSync(path.join(root,'aaa-interactions.css'),'utf8');
  const block=css.slice(css.lastIndexOf('Compact account actions match'));
  assert.match(block,/min-height: 46px !important/);
  assert.match(block,/height: 46px !important/);
  assert.match(block,/flex: 0 0 46px !important/);
  assert(block.includes('.account-menu-action-copy small') && block.includes('display: none !important'));
  assert.match(block,/grid-auto-rows: auto !important/);
  assert(block.includes('#request-admin[hidden]') && block.includes('#push-panel[hidden]') && block.includes('display: none !important'));
});

test('owner and admin do not see the request-admin action',()=>{
  const js=fs.readFileSync(path.join(root,'js/account.js'),'utf8');
  assert.match(js,/isOwner\(user\) \|\| isAdmin\(user\)/);
});

test('notification toggle has a stable name and a separate enabled state',()=>{
  const js=fs.readFileSync(path.join(root,'js/push.js'),'utf8');
  assert.match(js,/title\.textContent='Сповіщення'/);
  assert.match(js,/state\.textContent=enabled\?'УВІМК\.'\:'ВИМК\.'/);
});



test('account menu actions share a compact width and horizontal alignment',()=>{
  const css=fs.readFileSync(path.join(root,'aaa-interactions.css'),'utf8');
  const block=css.slice(css.lastIndexOf('Account-menu actions use one compact width'));
  assert(block.includes('width: min(100%, 240px) !important'));
  assert(block.includes('#request-admin,') && block.includes('#push-panel,') && block.includes('#worker-logout,') && block.includes('#push-toggle'));
  assert(block.includes('min-width: 0 !important'));
  assert(block.includes('#push-panel[hidden]') && block.includes('display: none !important'));
  assert(block.includes('#admin-link,') && block.includes('#copy-access'));
  assert(block.includes('margin: 8px auto 0 !important'));
});


test('final account action cascade overrides legacy specificity without changing dimensions',()=>{
  const css=fs.readFileSync(path.join(root,'aaa-interactions.css'),'utf8');
  const final=css.slice(css.lastIndexOf('/* Final account-action cascade'));
  assert.match(final,/\.account-menu-actions > #push-panel > #push-toggle\s*\{[\s\S]*?background:\s*#e6b72f !important/);
  assert.match(final,/\.account-menu-actions > #push-panel > #push-toggle #push-toggle-state\s*\{[\s\S]*?opacity:\s*1 !important/);
  assert.match(final,/\.account-menu-actions > #worker-logout\s*\{[\s\S]*?background:\s*#c83f49 !important/);
  assert.match(final,/\.account-menu-actions > #worker-logout \.account-menu-action-copy\s*\{[\s\S]*?text-align:\s*center !important/);
  assert.match(final,/\.account-menu-actions > #push-panel\s*\{[\s\S]*?margin:\s*0 !important/);
  assert.match(final,/height:\s*46px !important/);
  assert.match(final,/gap:\s*8px !important/);
});
