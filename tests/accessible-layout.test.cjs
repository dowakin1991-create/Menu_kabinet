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
    assert.match(html,/class="push-popover-content"/);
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
    assert(html.includes('aaa-interactions.css?v=20261211.2'));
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
  assert.match(css,/z-index:s*30001 !important/);
  assert.match(css,/max-height:s*min(72vh, 620px)/);
  assert.match(css,/flex:s*0 0 58px !important/);
});

test('duty symbols and banquet/cleaning labels receive compact optical alignment',()=>{
  const interaction=fs.readFileSync(path.join(root,'aaa-interactions.css'),'utf8');
  const labels=fs.readFileSync(path.join(root,'event-labels.css'),'utf8');
  assert.match(interaction,/schedule-duty-icon[sS]*?font-size:s*15px !important/);
  assert.match(labels,/schedule-event-slot[sS]*?translateY\(-3px\)/);
  assert.match(labels,/\.banquet-label,[\s\S]*?top:\s*-1px/);
});
